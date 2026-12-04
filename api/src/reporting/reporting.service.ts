import { BadRequestException, ForbiddenException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Activity } from '../activities/schemas/activity.schema';
import { FormResponse } from '../forms/schemas/form-response.schema';
import { AuditService } from '../audit/audit.service';
import { calculateProgressPct } from '../common/utils/progress';
import { Indicator } from '../indicators/schemas/indicator.schema';
import { Project } from '../projects/schemas/project.schema';
import { User } from '../users/schemas/user.schema';
import { CreateReportingPeriodDto, UpdateReportingPeriodDto, UpsertIndicatorResultDto, UpsertIndicatorTargetDto } from './dto/reporting.dto';
import { IndicatorResult } from './schemas/indicator-result.schema';
import { IndicatorTarget } from './schemas/indicator-target.schema';
import { ReportingPeriod } from './schemas/reporting-period.schema';
import { WorkflowService } from '../workflows/workflows.service';
import { WebhooksService } from '../webhooks/webhooks.service';

@Injectable()
export class ReportingService implements OnModuleInit {
  constructor(
    @InjectModel(ReportingPeriod.name) private readonly periodModel: Model<ReportingPeriod>,
    @InjectModel(IndicatorResult.name) private readonly resultModel: Model<IndicatorResult>,
    @InjectModel(IndicatorTarget.name) private readonly targetModel: Model<IndicatorTarget>,
    @InjectModel(Project.name) private readonly projectModel: Model<Project>,
    @InjectModel(Indicator.name) private readonly indicatorModel: Model<Indicator>,
    @InjectModel(Activity.name) private readonly activityModel: Model<Activity>,
    @InjectModel(FormResponse.name) private readonly formResponseModel: Model<FormResponse>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    private readonly audit: AuditService,
    private readonly workflowService: WorkflowService,
    private readonly webhooks: WebhooksService,
  ) {}

  onModuleInit() {
    // Route workflow decisions through transitionPeriod so approvedBy/At and
    // result-status syncing behave exactly like a direct transition.
    this.workflowService.registerOutcomeHandler('report', async (ctx) => {
      await this.transitionPeriod(
        ctx.organizationId,
        ctx.entityId,
        ctx.outcome === 'approved' ? 'approved' : 'open',
        ctx.actorUserId,
        ctx.comment,
        { viaWorkflow: true },
      );
    });
  }

  /** Filterable activity explorer for non-technical portfolio reporting. */
  async exploreActivities(organizationId: string, query: {
    projectId?: string; region?: string; sector?: string; projectType?: string; activityType?: string;
    indicatorId?: string; from?: string; to?: string; dimension?: string;
    period?: string; metric?: string;
  }) {
    const demographicDimensions = ['sex', 'ageGroup', 'disabilityStatus', 'displacementStatus'];
    const allowedDimensions = new Set(['project', 'region', 'sector', 'projectType', 'activityType', 'indicator', ...demographicDimensions]);
    const dimension = allowedDimensions.has(query.dimension ?? '') ? query.dimension! : 'project';
    const period = ['month', 'quarter', 'year'].includes(query.period ?? '') ? query.period! : 'month';
    let metric = ['activities', 'quantity', 'participants', 'cost'].includes(query.metric ?? '') ? query.metric! : 'quantity';
    if (demographicDimensions.includes(dimension)) metric = 'participants';
    const orgId = new Types.ObjectId(organizationId);
    const match: Record<string, unknown> = { organizationId: orgId, status: 'approved' };
    if (query.projectId) {
      if (!Types.ObjectId.isValid(query.projectId)) throw new BadRequestException('Invalid projectId');
      match.projectId = new Types.ObjectId(query.projectId);
    }
    if (query.indicatorId) {
      if (!Types.ObjectId.isValid(query.indicatorId)) throw new BadRequestException('Invalid indicatorId');
      match.indicatorId = new Types.ObjectId(query.indicatorId);
    }
    if (query.activityType) match.activityType = query.activityType;
    if (query.from || query.to) {
      const range: Record<string, Date> = {};
      if (query.from) { const d = new Date(query.from); if (Number.isNaN(d.getTime())) throw new BadRequestException('Invalid from date'); range.$gte = d; }
      if (query.to) { const d = new Date(query.to); if (Number.isNaN(d.getTime())) throw new BadRequestException('Invalid to date'); d.setHours(23, 59, 59, 999); range.$lte = d; }
      if (range.$gte && range.$lte && range.$gte > range.$lte) throw new BadRequestException('from must be before to');
      match.activityDate = range;
    }
    const dimensionExpr: Record<string, unknown> = {
      project: { $ifNull: ['$project.name', 'Unknown project'] },
      region: { $ifNull: ['$region', { $ifNull: ['$project.region', 'Unspecified'] }] },
      sector: { $ifNull: ['$project.sector', 'Unspecified'] },
      projectType: { $ifNull: ['$project.type', 'Unspecified'] },
      activityType: { $ifNull: ['$activityType', 'Unspecified'] },
      indicator: { $ifNull: ['$indicator.title', 'Unlinked'] },
    };
    const periodExpr = period === 'quarter'
      ? { $concat: [{ $dateToString: { format: '%Y', date: '$activityDate' } }, '-Q', { $toString: { $ceil: { $divide: [{ $month: '$activityDate' }, 3] } } }] }
      : { $dateToString: { format: period === 'year' ? '%Y' : '%Y-%m', date: '$activityDate' } };
    const metricExpr: Record<string, unknown> = {
      activities: 1, quantity: { $ifNull: ['$quantity', 0] },
      participants: { $ifNull: ['$participants', 0] }, cost: { $ifNull: ['$cost', 0] },
    };
    const pipeline: any[] = [
      { $match: match },
      { $lookup: { from: this.projectModel.collection.name, localField: 'projectId', foreignField: '_id', as: 'project' } },
      { $unwind: { path: '$project', preserveNullAndEmptyArrays: true } },
      { $lookup: { from: this.indicatorModel.collection.name, localField: 'indicatorId', foreignField: '_id', as: 'indicator' } },
      { $unwind: { path: '$indicator', preserveNullAndEmptyArrays: true } },
    ];
    if (query.region) pipeline.push({ $match: { $or: [{ region: query.region }, { 'project.region': query.region }] } });
    if (query.sector) pipeline.push({ $match: { 'project.sector': query.sector } });
    if (query.projectType) pipeline.push({ $match: { 'project.type': query.projectType } });
    const scopedPipeline = [...pipeline];
    const demographicCategories: Record<string, Array<{ label: string; value: unknown }>> = {
      sex: [
        { label: 'Male', value: { $ifNull: ['$participantsMale', 0] } },
        { label: 'Female', value: { $ifNull: ['$participantsFemale', 0] } },
        { label: 'Other / unspecified', value: { $max: [0, { $subtract: [{ $ifNull: ['$participants', 0] }, { $add: [{ $ifNull: ['$participantsMale', 0] }, { $ifNull: ['$participantsFemale', 0] }] }] }] } },
      ],
      ageGroup: [
        { label: 'Under 18', value: { $ifNull: ['$participantsUnder18', 0] } },
        { label: 'Over 60', value: { $ifNull: ['$participantsOver60', 0] } },
        { label: '18–60 / unspecified', value: { $max: [0, { $subtract: [{ $ifNull: ['$participants', 0] }, { $add: [{ $ifNull: ['$participantsUnder18', 0] }, { $ifNull: ['$participantsOver60', 0] }] }] }] } },
      ],
      disabilityStatus: [
        { label: 'Persons with disabilities', value: { $ifNull: ['$participantsPwd', 0] } },
        { label: 'No recorded disability', value: { $max: [0, { $subtract: [{ $ifNull: ['$participants', 0] }, { $ifNull: ['$participantsPwd', 0] }] }] } },
      ],
      displacementStatus: [
        { label: 'Internally displaced', value: { $ifNull: ['$participantsIdp', 0] } },
        { label: 'Refugee', value: { $ifNull: ['$participantsRefugee', 0] } },
        { label: 'Other / unspecified', value: { $max: [0, { $subtract: [{ $ifNull: ['$participants', 0] }, { $add: [{ $ifNull: ['$participantsIdp', 0] }, { $ifNull: ['$participantsRefugee', 0] }] }] }] } },
      ],
    };
    if (demographicDimensions.includes(dimension)) {
      pipeline.push(
        { $addFields: { demographicItems: demographicCategories[dimension] } },
        { $unwind: '$demographicItems' },
        { $match: { 'demographicItems.value': { $gt: 0 } } },
      );
      dimensionExpr[dimension] = '$demographicItems.label';
      metricExpr.participants = '$demographicItems.value';
    }
    pipeline.push(
      { $addFields: { dimensionValue: dimensionExpr[dimension], periodValue: periodExpr, metricValue: metricExpr[metric] } },
      { $group: { _id: { dimension: '$dimensionValue', period: '$periodValue' }, value: { $sum: '$metricValue' }, activities: { $sum: 1 }, quantity: { $sum: { $ifNull: ['$quantity', 0] } }, participants: { $sum: { $ifNull: ['$participants', 0] } }, cost: { $sum: { $ifNull: ['$cost', 0] } } } },
      { $sort: { '_id.period': 1, '_id.dimension': 1 } },
      { $limit: 2001 },
      { $project: { _id: 0, group: '$_id.dimension', period: '$_id.period', value: 1, activities: 1, quantity: 1, participants: 1, cost: 1 } },
    );
    const totalsPipeline = [
      ...scopedPipeline,
      { $group: { _id: null, value: { $sum: metricExpr[metric] }, activities: { $sum: 1 }, quantity: { $sum: { $ifNull: ['$quantity', 0] } }, participants: { $sum: { $ifNull: ['$participants', 0] } }, cost: { $sum: { $ifNull: ['$cost', 0] } } } },
      { $project: { _id: 0, value: 1, activities: 1, quantity: 1, participants: 1, cost: 1 } },
    ];
    const [allRows, totalsRows] = await Promise.all([
      this.activityModel.aggregate(pipeline).allowDiskUse(true),
      this.activityModel.aggregate(totalsPipeline).allowDiskUse(true),
    ]);
    const truncated = allRows.length > 2000;
    const rows = allRows.slice(0, 2000);
    const totals = totalsRows[0] ?? { value: 0, activities: 0, quantity: 0, participants: 0, cost: 0 };
    return { filters: { ...query, dimension, period, metric }, totals, rows, truncated };
  }

  async createPeriod(organizationId: string, dto: CreateReportingPeriodDto) {
    await this.assertProject(organizationId, dto.projectId);
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);
    if (endDate < startDate) {
      throw new BadRequestException('Reporting period end date must be after start date');
    }
    const period = await this.periodModel.create({
      organizationId: new Types.ObjectId(organizationId),
      projectId: new Types.ObjectId(dto.projectId),
      name: dto.name,
      cadence: dto.cadence ?? 'quarterly',
      startDate,
      endDate,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
      notes: dto.notes,
    });
    await this.audit.record({
      organizationId,
      action: 'reporting_period.created',
      entityType: 'ReportingPeriod',
      entityId: period._id.toString(),
      metadata: { projectId: dto.projectId, name: dto.name },
    });
    return period;
  }

  async updatePeriod(organizationId: string, reportingPeriodId: string, dto: UpdateReportingPeriodDto) {
    const period = await this.getEditablePeriod(organizationId, reportingPeriodId);

    const update: Record<string, unknown> = {};
    if (dto.name !== undefined)     update.name = dto.name;
    if (dto.cadence !== undefined)  update.cadence = dto.cadence;
    if (dto.notes !== undefined)    update.notes = dto.notes;
    if (dto.dueDate !== undefined)  update.dueDate = dto.dueDate ? new Date(dto.dueDate) : undefined;

    const startDate = dto.startDate ? new Date(dto.startDate) : period.startDate;
    const endDate   = dto.endDate   ? new Date(dto.endDate)   : period.endDate;
    if (endDate < startDate) {
      throw new BadRequestException('Reporting period end date must be after start date');
    }
    if (dto.startDate !== undefined) update.startDate = startDate;
    if (dto.endDate !== undefined)   update.endDate = endDate;

    const updated = await this.periodModel
      .findByIdAndUpdate(reportingPeriodId, update, { new: true })
      .lean();
    await this.audit.record({
      organizationId,
      action: 'reporting_period.updated',
      entityType: 'ReportingPeriod',
      entityId: reportingPeriodId,
      metadata: { fields: Object.keys(update) },
    });
    return this.enrichPeriod(updated!);
  }

  async listPeriods(organizationId: string, projectId?: string, status?: string) {
    const orgId = new Types.ObjectId(organizationId);
    const filter: Record<string, unknown> = { organizationId: orgId };
    if (projectId) {
      filter.projectId = new Types.ObjectId(projectId);
    }
    if (status) {
      filter.status = status;
    }
    // One aggregation counts each period's activities, and two lookups resolve
    // every project and user name. Enriching period by period issued five
    // queries each — over 800 for a portfolio with 160 periods.
    const periods = await this.periodModel.aggregate<Record<string, any>>([
      { $match: filter },
      { $sort: { startDate: -1 } },
      {
        $lookup: {
          from: this.activityModel.collection.name,
          let: { projectId: '$projectId', start: '$startDate', end: '$endDate' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$organizationId', orgId] },
                    { $eq: ['$projectId', '$$projectId'] },
                    { $gte: ['$activityDate', '$$start'] },
                    { $lte: ['$activityDate', '$$end'] },
                  ],
                },
              },
            },
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                approved: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] } },
              },
            },
          ],
          as: 'activityStats',
        },
      },
    ]);

    const userIds = periods.flatMap((p) => [p.submittedByUserId, p.approvedByUserId]).filter((id) => !!id);
    const [projects, users] = await Promise.all([
      this.projectModel.find({ _id: { $in: periods.map((p) => p.projectId) }, organizationId: orgId }).select('name').lean(),
      userIds.length ? this.userModel.find({ _id: { $in: userIds } }).select('name email').lean() : [],
    ]);
    const projectName = new Map(projects.map((p) => [p._id.toString(), p.name]));
    const userById = new Map(users.map((u) => [u._id.toString(), { name: u.name, email: u.email }]));

    return periods.map(({ activityStats, ...period }) => ({
      ...period,
      projectName: projectName.get(period.projectId?.toString()),
      submittedBy: period.submittedByUserId ? userById.get(period.submittedByUserId.toString()) : undefined,
      approvedBy: period.approvedByUserId ? userById.get(period.approvedByUserId.toString()) : undefined,
      totalActivities: activityStats[0]?.total ?? 0,
      approvedActivities: activityStats[0]?.approved ?? 0,
    }));
  }

  async getPeriod(organizationId: string, id: string) {
    const period = await this.periodModel
      .findOne({ _id: id, organizationId: new Types.ObjectId(organizationId) })
      .lean();
    if (!period) {
      throw new NotFoundException('Reporting period not found');
    }
    return this.enrichPeriod(period);
  }

  /**
   * Attaches display-friendly fields the frontend needs that don't live
   * directly on the ReportingPeriod document: the project's name, resolved
   * submitter/approver names (only the ObjectId is stored on the period
   * itself), and how many activities fall inside this period's date range
   * (Activity has no direct reportingPeriodId — it's associated purely by
   * projectId + activityDate, the same association calculateResults() uses).
   */
  private async enrichPeriod<T extends Record<string, any>>(period: T) {
    const orgId = new Types.ObjectId(period.organizationId);
    const projectId = period.projectId;

    const [project, submittedByUser, approvedByUser, totalActivities, approvedActivities] = await Promise.all([
      this.projectModel.findOne({ _id: projectId, organizationId: orgId }).select('name').lean(),
      period.submittedByUserId
        ? this.userModel.findById(period.submittedByUserId).select('name email').lean()
        : null,
      period.approvedByUserId
        ? this.userModel.findById(period.approvedByUserId).select('name email').lean()
        : null,
      this.activityModel.countDocuments({
        organizationId: orgId,
        projectId,
        activityDate: { $gte: period.startDate, $lte: period.endDate },
      }),
      this.activityModel.countDocuments({
        organizationId: orgId,
        projectId,
        status: 'approved',
        activityDate: { $gte: period.startDate, $lte: period.endDate },
      }),
    ]);

    return {
      ...period,
      projectName: project?.name,
      submittedBy: submittedByUser ? { name: submittedByUser.name, email: submittedByUser.email } : undefined,
      approvedBy: approvedByUser ? { name: approvedByUser.name, email: approvedByUser.email } : undefined,
      totalActivities,
      approvedActivities,
    };
  }

  async calculateResults(organizationId: string, reportingPeriodId: string) {
    const period = await this.getEditablePeriod(organizationId, reportingPeriodId);
    const orgId = new Types.ObjectId(organizationId);
    const projectId = new Types.ObjectId(period.projectId);
    const indicators = await this.indicatorModel
      .find({ organizationId: orgId, projectId })
      .sort({ code: 1 })
      .lean();
    const activities = await this.activityModel
      .find({
        organizationId: orgId,
        projectId,
        status: 'approved',
        activityDate: { $gte: period.startDate, $lte: period.endDate },
      })
      .lean();

    // Form responses are the second source of evidence. Omitting them meant a
    // period calculated from field data collected via forms (including every
    // Kobo/ODK/CommCare sync) reported zero achievement.
    const formResponses = await this.formResponseModel
      .find({
        organizationId: orgId,
        projectId,
        approvalStatus: 'approved',
        collectedAt: { $gte: period.startDate, $lte: period.endDate },
      })
      .lean();

    /**
     * Both sources normalised to one shape so cumulative summing and
     * snapshot "most recent wins" behave identically regardless of origin.
     */
    const evidence = [
      ...activities.map((a: any) => ({
        _id: a._id,
        indicatorId: a.indicatorId,
        value: a.quantity ?? 0,
        date: a.activityDate,
        createdAt: a.createdAt,
        disaggregationData: a.disaggregationData as any[] | undefined,
        hasEvidence: !!a.evidenceUrl || !!a.evidenceNotes,
        source: 'activity' as 'activity' | 'form',
      })),
      ...formResponses.map((r: any) => ({
        _id: r._id,
        indicatorId: r.indicatorId,
        value: r.indicatorValue ?? 0,
        date: r.collectedAt,
        createdAt: r.createdAt,
        disaggregationData: undefined as any[] | undefined,
        // The submitted answers are themselves the evidence record.
        hasEvidence: true,
        source: 'form' as 'activity' | 'form',
      })),
    ];
    const targets = await this.targetModel
      .find({
        organizationId: orgId,
        reportingPeriodId: new Types.ObjectId(reportingPeriodId),
      })
      .lean();
    const targetMap = new Map(targets.map((target) => [target.indicatorId.toString(), target]));

    // Load existing results to check if any were manually entered
    const existingResults = await this.resultModel
      .find({ organizationId: orgId, reportingPeriodId: new Types.ObjectId(reportingPeriodId) })
      .select('indicatorId source')
      .lean();
    const manualIndicatorIds = new Set(
      existingResults
        .filter((r: any) => r.source === 'manual')
        .map((r: any) => r.indicatorId.toString()),
    );

    // Build all updates in memory first, then send as a single bulkWrite
    // Skip indicators that have a manual result — don't silently overwrite them
    const bulkOps = indicators
      .filter((indicator) => !manualIndicatorIds.has(indicator._id.toString()))
      .map((indicator) => {
      const linked = evidence.filter(
        (e) => e.indicatorId?.toString() === indicator._id.toString(),
      );

      // cumulative defaults to true (additive — most indicators are, e.g.
      // "number of trainings held"). For cumulative: false indicators
      // (snapshot/point-in-time, e.g. "current staff vacancy rate"),
      // summing activity quantities across the period is meaningless —
      // the correct reading is the most recent recorded value within the
      // period, not a total. This was previously ignored entirely; every
      // indicator was summed regardless of this flag.
      const isCumulative = (indicator as any).cumulative !== false;
      let achieved: number;
      if (isCumulative) {
        achieved = linked.reduce((sum, e) => sum + (e.value ?? 0), 0);
      } else if (linked.length > 0) {
        const mostRecent = [...linked].sort((a, b) => {
          const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
          if (dateDiff !== 0) return dateDiff;
          // Same-day tiebreaker: most recently created record wins.
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        })[0];
        achieved = mostRecent.value ?? 0;
      } else {
        achieved = 0;
      }

      const periodTarget = targetMap.get(indicator._id.toString());

      // Roll activity-level disaggregation (e.g. Sex/Female: 12) up to the
      // period result so donor reports can show disaggregated achievement.
      const disaggregations: Record<string, Record<string, number>> = {};
      for (const a of linked) {
        for (const d of (a as any).disaggregationData ?? []) {
          const cat = (disaggregations[d.category] ??= {});
          cat[d.value] = (cat[d.value] ?? 0) + (d.count ?? 0);
        }
      }

      const doc = {
        organizationId: orgId,
        projectId,
        reportingPeriodId: new Types.ObjectId(reportingPeriodId),
        indicatorId: indicator._id,
        achieved,
        source: 'calculated',
        qualityFlags: this.qualityFlags({
          achieved,
          target: periodTarget?.target ?? indicator.target,
          baseline: periodTarget?.baseline ?? indicator.baseline,
          direction: indicator.direction,
          activityCount: linked.length,
          evidenceMissing: linked.filter((e) => !e.hasEvidence).length,
        }),
        // Kept as ALL linked activities (not just the one snapshot reading
        // used for `achieved` on non-cumulative indicators) — this is the
        // full evidence trail of monitoring activity in the period, useful
        // for review even when only the latest reading counts toward the
        // result itself.
        activityCount: linked.length,
        sourceActivityIds: linked.filter((e) => e.source === 'activity').map((e) => e._id),
        sourceFormResponseIds: linked.filter((e) => e.source === 'form').map((e) => e._id),
        disaggregations,
        status: 'draft',
      };

      return {
        updateOne: {
          filter: {
            organizationId: orgId,
            reportingPeriodId: new Types.ObjectId(reportingPeriodId),
            indicatorId: indicator._id,
          },
          update: { $set: doc },
          upsert: true,
        },
      };
    });

    // Single round-trip to MongoDB instead of N sequential round-trips
    if (bulkOps.length > 0) {
      await this.resultModel.bulkWrite(bulkOps as any[], { ordered: false });
    }

    const results = await this.resultModel
      .find({
        organizationId: orgId,
        reportingPeriodId: new Types.ObjectId(reportingPeriodId),
      })
      .lean();

    await this.audit.record({
      organizationId,
      action: 'indicator_results.calculated',
      entityType: 'ReportingPeriod',
      entityId: reportingPeriodId,
      metadata: { resultCount: results.length },
    });
    return results;
  }

  async listResults(organizationId: string, reportingPeriodId: string) {
    const orgId = new Types.ObjectId(organizationId);
    const periodObjId = new Types.ObjectId(reportingPeriodId);

    const [results, targets] = await Promise.all([
      this.resultModel
        .find({ organizationId: orgId, reportingPeriodId: periodObjId })
        .populate('indicatorId')
        .sort({ createdAt: 1 })
        .lean(),
      this.targetModel
        .find({ organizationId: orgId, reportingPeriodId: periodObjId })
        .lean(),
    ]);

    const targetByIndicator = new Map(targets.map((t) => [t.indicatorId.toString(), t]));

    return results.map((r: any) => {
      const periodTarget = targetByIndicator.get(r.indicatorId?._id?.toString() ?? r.indicatorId?.toString());
      // Fall back to the indicator's own default target/baseline if no
      // period-specific target was set — same fallback calculateResults()
      // uses internally.
      const targetValue = periodTarget?.target ?? r.indicatorId?.target;
      const baseline     = periodTarget?.baseline ?? r.indicatorId?.baseline ?? null;
      const percentAchieved = targetValue
        ? calculateProgressPct({
            achieved: r.achieved,
            target: targetValue,
            baseline,
            direction: r.indicatorId?.direction,
          })
        : null;
      return {
        ...r,
        targetValue: targetValue ?? null,
        baseline: baseline ?? null,
        percentAchieved,
      };
    });
  }

  async resultSources(organizationId: string, resultId: string) {
    if (!Types.ObjectId.isValid(resultId)) throw new BadRequestException('Invalid result ID');
    const orgId = new Types.ObjectId(organizationId);
    const result = await this.resultModel.findOne({ _id: resultId, organizationId: orgId }).lean();
    if (!result) throw new NotFoundException('Indicator result not found');
    const [activities, responses, documents] = await Promise.all([
      this.activityModel.find({ _id: { $in: result.sourceActivityIds ?? [] }, organizationId: orgId })
        .select('title activityDate status quantity participants location region evidenceUrl evidenceNotes attachments')
        .lean(),
      this.formResponseModel.find({ _id: { $in: result.sourceFormResponseIds ?? [] }, organizationId: orgId })
        .select('collectedAt status answers importBatchId sourceRowNumber sourceRecordId qualityFlags')
        .populate({ path: 'importBatchId', select: 'datasetName sourceType sourceName sourceReference worksheet checksum version' })
        .lean(),
      this.resultModel.db.model('Document').find({ organizationId: orgId, projectId: result.projectId })
        .select('title description category tags fileUrl storageKey createdAt')
        .sort({ createdAt: -1 }).limit(100).lean(),
    ]);
    return { resultId, projectId: result.projectId, activities, responses, projectDocuments: documents };
  }

  async upsertResult(organizationId: string, dto: UpsertIndicatorResultDto) {
    const period = await this.getEditablePeriod(organizationId, dto.reportingPeriodId);
    const indicator = await this.indicatorModel.findOne({
      _id: dto.indicatorId,
      organizationId: new Types.ObjectId(organizationId),
      projectId: period.projectId,
    });
    if (!indicator) {
      throw new NotFoundException('Indicator not found for this reporting period project');
    }

    const result = await this.resultModel.findOneAndUpdate(
      {
        organizationId: new Types.ObjectId(organizationId),
        reportingPeriodId: new Types.ObjectId(dto.reportingPeriodId),
        indicatorId: new Types.ObjectId(dto.indicatorId),
      },
      {
        organizationId: new Types.ObjectId(organizationId),
        projectId: period.projectId,
        reportingPeriodId: new Types.ObjectId(dto.reportingPeriodId),
        indicatorId: new Types.ObjectId(dto.indicatorId),
        achieved: dto.achieved,
        narrative: dto.narrative,
        disaggregations: dto.disaggregations ?? {},
        status: 'draft',
        source: 'manual', // Marks this result as manually entered — calculateResults will not overwrite it
      },
      { new: true, upsert: true },
    );
    await this.audit.record({
      organizationId,
      action: 'indicator_result.upserted',
      entityType: 'IndicatorResult',
      entityId: result?._id.toString(),
      metadata: { reportingPeriodId: dto.reportingPeriodId, indicatorId: dto.indicatorId },
    });
    return result;
  }

  async upsertTarget(organizationId: string, dto: UpsertIndicatorTargetDto) {
    const period = await this.getEditablePeriod(organizationId, dto.reportingPeriodId);
    const indicator = await this.indicatorModel.findOne({
      _id: dto.indicatorId,
      organizationId: new Types.ObjectId(organizationId),
      projectId: period.projectId,
    });
    if (!indicator) {
      throw new NotFoundException('Indicator not found for this reporting period project');
    }
    const target = await this.targetModel.findOneAndUpdate(
      {
        organizationId: new Types.ObjectId(organizationId),
        reportingPeriodId: new Types.ObjectId(dto.reportingPeriodId),
        indicatorId: new Types.ObjectId(dto.indicatorId),
      },
      {
        organizationId: new Types.ObjectId(organizationId),
        projectId: period.projectId,
        reportingPeriodId: new Types.ObjectId(dto.reportingPeriodId),
        indicatorId: new Types.ObjectId(dto.indicatorId),
        baseline: dto.baseline ?? indicator.baseline ?? 0,
        target: dto.target,
        notes: dto.notes,
      },
      { new: true, upsert: true },
    );
    await this.audit.record({
      organizationId,
      action: 'indicator_target.upserted',
      entityType: 'IndicatorTarget',
      entityId: target?._id.toString(),
      metadata: { reportingPeriodId: dto.reportingPeriodId, indicatorId: dto.indicatorId },
    });
    return target;
  }

  listTargets(organizationId: string, reportingPeriodId: string) {
    return this.targetModel
      .find({
        organizationId: new Types.ObjectId(organizationId),
        reportingPeriodId: new Types.ObjectId(reportingPeriodId),
      })
      .populate('indicatorId')
      .sort({ createdAt: 1 })
      .lean();
  }

  targetsForPeriod(organizationId: string, reportingPeriodId: string) {
    return this.targetModel
      .find({
        organizationId: new Types.ObjectId(organizationId),
        reportingPeriodId: new Types.ObjectId(reportingPeriodId),
      })
      .lean();
  }

  async transitionPeriod(
    organizationId: string,
    reportingPeriodId: string,
    status: 'open' | 'submitted' | 'approved' | 'locked',
    userId: string,
    notes?: string,
    opts?: { viaWorkflow?: boolean },
  ) {
    // Approval must come through an active workflow when one governs this period.
    if (status === 'approved' && !opts?.viaWorkflow) {
      await this.workflowService.assertNoActiveWorkflow(organizationId, 'report', reportingPeriodId);
    }

    const period = await this.periodModel.findOne({
      _id: reportingPeriodId,
      organizationId: new Types.ObjectId(organizationId),
    });
    if (!period) {
      throw new NotFoundException('Reporting period not found');
    }

    if (period.status === 'locked') {
      throw new ForbiddenException('Reporting period is locked');
    }

    const legalTransitions: Record<string, string[]> = {
      open:      ['submitted'],
      submitted: ['open', 'approved'],
      approved:  ['open', 'locked'],
    };
    if (!legalTransitions[period.status]?.includes(status)) {
      throw new BadRequestException(
        `Cannot move a "${period.status}" period to "${status}". ` +
        `Valid next steps: ${legalTransitions[period.status]?.join(', ') ?? 'none'}.`,
      );
    }

    const update: Record<string, unknown> = { status };
    const resultUpdate: Record<string, unknown> = { status };
    if (notes !== undefined) {
      update.notes = notes;
    }
    if (status === 'submitted') {
      update.submittedByUserId = new Types.ObjectId(userId);
      update.submittedAt = new Date();
      resultUpdate.submittedByUserId = new Types.ObjectId(userId);
      resultUpdate.submittedAt = update.submittedAt;
    }
    if (status === 'approved' || status === 'locked') {
      update.approvedByUserId = new Types.ObjectId(userId);
      update.approvedAt = new Date();
      resultUpdate.approvedByUserId = new Types.ObjectId(userId);
      resultUpdate.approvedAt = update.approvedAt;
    }
    if (status === 'open') {
      // Sent back for revision — clear whichever step we're undoing so the
      // History tab doesn't show a stale "submitted by"/"approved by" from
      // a cycle that no longer applies.
      if (period.status === 'submitted') {
        update.submittedByUserId = null;
        update.submittedAt = null;
        resultUpdate.submittedByUserId = null;
        resultUpdate.submittedAt = null;
      }
      if (period.status === 'approved') {
        update.approvedByUserId = null;
        update.approvedAt = null;
        resultUpdate.approvedByUserId = null;
        resultUpdate.approvedAt = null;
      }
    }

    const updated = await this.periodModel
      .findByIdAndUpdate(reportingPeriodId, update, { new: true })
      .lean();

    // Submission kicks off the org's default report workflow, if configured.
    if (status === 'submitted') {
      this.workflowService.autoStartForEntity(
        organizationId, 'report', reportingPeriodId, period.name, userId,
      ).catch(() => {});
    }
    await this.resultModel.updateMany(
      {
        organizationId: new Types.ObjectId(organizationId),
        reportingPeriodId: new Types.ObjectId(reportingPeriodId),
      },
      resultUpdate,
    );
    await this.audit.record({
      organizationId,
      actorUserId: userId,
      action: `reporting_period.${status}`,
      entityType: 'ReportingPeriod',
      entityId: reportingPeriodId,
      reason: notes,
      before: { status: period.status },
      after: { status },
    });

    // `report.submitted` / `report.approved` were declared as webhook events
    // but nothing ever dispatched them.
    if (status === 'submitted' || status === 'approved') {
      this.webhooks.dispatch(
        organizationId,
        status === 'submitted' ? 'report.submitted' : 'report.approved',
        {
          reportingPeriodId,
          name: period.name,
          projectId: period.projectId?.toString(),
          status,
        },
        period.projectId?.toString(),
      ).catch(() => {});
    }

    // A period reaching approval is the point at which under-performance is
    // confirmed, so that is when a target-missed signal is meaningful.
    if (status === 'approved') {
      this.dispatchMissedTargets(organizationId, reportingPeriodId, period.projectId?.toString())
        .catch(() => {});
    }

    return this.enrichPeriod(updated!);
  }

  async updateNarrative(
    organizationId: string,
    reportingPeriodId: string,
    dto: { narrative?: string; challenges?: string; lessonsLearned?: string; nextPeriodPlans?: string },
  ) {
    const period = await this.periodModel.findOne({
      _id: reportingPeriodId,
      organizationId: new Types.ObjectId(organizationId),
    });
    if (!period) throw new NotFoundException('Reporting period not found');
    if (period.status === 'locked') throw new ForbiddenException('Reporting period is locked');

    const updated = await this.periodModel.findByIdAndUpdate(
      reportingPeriodId,
      { $set: dto },
      { new: true },
    ).lean();
    return updated;
  }

  /**
   * Fire `indicator.target_missed` for every approved result that fell short
   * of its target. Never throws — a webhook must not fail an approval.
   */
  private async dispatchMissedTargets(
    organizationId: string,
    reportingPeriodId: string,
    projectId?: string,
  ) {
    const results = await this.resultModel
      .find({
        organizationId: new Types.ObjectId(organizationId),
        reportingPeriodId: new Types.ObjectId(reportingPeriodId),
        status: { $in: ['approved', 'locked'] },
      })
      .lean();

    for (const r of results as any[]) {
      const target = r.target ?? 0;
      if (target <= 0) continue;
      // `direction` decides what "missed" means: for a decrease indicator,
      // overshooting the target is the failure.
      const missed = r.direction === 'decrease' ? r.achieved > target : r.achieved < target;
      if (!missed) continue;

      await this.webhooks.dispatch(
        organizationId,
        'indicator.target_missed',
        {
          reportingPeriodId,
          indicatorId: r.indicatorId?.toString(),
          achieved: r.achieved,
          target,
          direction: r.direction ?? 'increase',
        },
        projectId,
      ).catch(() => {});
    }
  }

  async approvedResultsForPeriod(organizationId: string, reportingPeriodId: string) {
    return this.resultModel
      .find({
        organizationId: new Types.ObjectId(organizationId),
        reportingPeriodId: new Types.ObjectId(reportingPeriodId),
        status: { $in: ['approved', 'locked'] },
      })
      .lean();
  }

  async dataQuality(
    organizationId: string,
    projectId?: string,
    dateRange?: { from: Date; to: Date },
  ) {
    const orgId = new Types.ObjectId(organizationId);
    const projectFilter: Record<string, unknown> = { organizationId: orgId };
    if (projectId) projectFilter['projectId'] = new Types.ObjectId(projectId);

    const now = new Date();
    const sixtyDaysAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

    // When scoped to a reporting period, only count activities that fall
    // inside that period's date range — otherwise this reports on the
    // project's entire history, which is correct for the standalone Data
    // Quality view but misleading when shown inside a specific period.
    const activityDateMatch: Record<string, unknown> = dateRange
      ? { activityDate: { $gte: dateRange.from, $lte: dateRange.to } }
      : {};

    // Single aggregation — join activities into indicators server-side (H2 fix)
    // No full collection loaded into Node.js heap
    const indicatorAlerts = await this.indicatorModel.aggregate([
      { $match: projectFilter },
      {
        $lookup: {
          from: 'activities',
          let: { indId: '$_id', orgId: '$organizationId', projId: '$projectId' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$indicatorId', '$$indId'] },
                    { $eq: ['$organizationId', '$$orgId'] },
                  ],
                },
                ...activityDateMatch,
              },
            },
            { $project: { activityDate: 1, evidenceUrl: 1, evidenceNotes: 1, status: 1 } },
          ],
          as: 'activities',
        },
      },
      {
        $project: {
          _id: 1,
          code: 1,
          target: 1,
          activityCount: { $size: '$activities' },
          hasNoTarget: { $not: ['$target'] },
          latestActivity: { $max: '$activities.activityDate' },
          staleData: {
            $lt: [{ $max: '$activities.activityDate' }, sixtyDaysAgo],
          },
        },
      },
    ]);

    const activityAlerts = await this.activityModel.aggregate([
      { $match: { ...projectFilter, status: 'approved', ...activityDateMatch } },
      {
        $project: {
          _id: 1,
          title: 1,
          quantity: 1,
          participants: 1,
          evidenceUrl: 1,
          evidenceNotes: 1,
          missingEvidence: {
            $and: [
              { $not: ['$evidenceUrl'] },
              { $not: ['$evidenceNotes'] },
            ],
          },
          hasNegativeValues: {
            $or: [{ $lt: ['$quantity', 0] }, { $lt: ['$participants', 0] }],
          },
        },
      },
    ]);

    const periodComparisons: Array<{ current: any; previous: any }> = [];
    if (dateRange) {
      const resultFilter: Record<string, unknown> = {
        organizationId: orgId, status: { $in: ['approved', 'locked'] },
      };
      if (projectId) resultFilter.projectId = new Types.ObjectId(projectId);
      const periodResults = await this.resultModel.find(resultFilter)
        .populate({ path: 'reportingPeriodId', select: 'name startDate endDate' })
        .populate({ path: 'indicatorId', select: 'code title' })
        .sort({ createdAt: 1 }).limit(10000).lean() as any[];
      periodResults.sort((a, b) => new Date(a.reportingPeriodId?.endDate ?? 0).getTime() - new Date(b.reportingPeriodId?.endDate ?? 0).getTime());
      const latestByIndicator = new Map<string, any>();
      for (const current of periodResults) {
        const currentPeriod = current.reportingPeriodId;
        if (!currentPeriod) continue;
        const indicatorKey = String(current.indicatorId?._id ?? current.indicatorId);
        const prior = latestByIndicator.get(indicatorKey);
        if (prior && new Date(prior.reportingPeriodId.endDate) < new Date(currentPeriod.startDate)
          && new Date(currentPeriod.startDate) >= dateRange.from && new Date(currentPeriod.startDate) <= dateRange.to) {
          periodComparisons.push({ current, previous: prior });
        }
        if (!prior || new Date(currentPeriod.endDate) > new Date(prior.reportingPeriodId.endDate)) latestByIndicator.set(indicatorKey, current);
      }
    }

    const alerts: Array<{
      severity: 'critical' | 'warning' | 'info';
      entityType: string;
      entityId?: string;
      message: string;
    }> = [];

    for (const ind of indicatorAlerts) {
      if (ind.hasNoTarget) {
        alerts.push({ severity: 'critical', entityType: 'Indicator', entityId: ind._id.toString(), message: `${ind.code} has no target.` });
      }
      if (ind.activityCount === 0) {
        alerts.push({ severity: 'warning', entityType: 'Indicator', entityId: ind._id.toString(), message: `${ind.code} has no approved activity evidence.` });
      }
      if (ind.latestActivity && ind.staleData) {
        alerts.push({ severity: 'warning', entityType: 'Indicator', entityId: ind._id.toString(), message: `${ind.code} has stale data older than 60 days.` });
      }
    }

    for (const act of activityAlerts) {
      if (act.missingEvidence) {
        alerts.push({ severity: 'info', entityType: 'Activity', entityId: act._id.toString(), message: `${act.title} is approved without evidence notes or link.` });
      }
      if (act.hasNegativeValues) {
        alerts.push({ severity: 'critical', entityType: 'Activity', entityId: act._id.toString(), message: `${act.title} has negative values.` });
      }
    }

    for (const { current, previous } of periodComparisons) {
      const baseline = Number(previous.achieved ?? 0);
      const achieved = Number(current.achieved ?? 0);
      if (baseline === 0) continue;
      const changePct = Math.abs((achieved - baseline) / Math.abs(baseline)) * 100;
      if (changePct >= 100) {
        alerts.push({
          severity: 'warning', entityType: 'IndicatorResult', entityId: String(current._id),
          message: `${current.indicatorId?.code ?? 'Indicator'} changed by ${Math.round(changePct)}% from ${previous.reportingPeriodId.name} to ${current.reportingPeriodId.name}; verify the source data and reporting-period calculation.`,
        });
      }
    }

    return {
      generatedAt: now.toISOString(),
      counts: {
        indicators: indicatorAlerts.length,
        activities: activityAlerts.length,
        critical: alerts.filter((a) => a.severity === 'critical').length,
        warning:  alerts.filter((a) => a.severity === 'warning').length,
        info:     alerts.filter((a) => a.severity === 'info').length,
      },
      alerts,
    };
  }

  // ─── One-time data repair ───────────────────────────────────────────────────
  //
  // Backfills `source` on IndicatorResult documents created before this field
  // was declared on the schema (Mongoose silently dropped it on every write,
  // so calculateResults()'s "don't overwrite manual entries" check was
  // always false). Safe to run repeatedly — only touches documents where
  // `source` is genuinely absent.
  //
  // Heuristic: upsertResult() (the manual-entry path) never populates
  // sourceActivityIds, while calculateResults() always does — even when an
  // indicator happens to have zero linked activities, the array is set
  // (to []) rather than left unset. So "sourceActivityIds doesn't exist at
  // all" reliably identifies manually-entered results.
  async backfillResultSource(organizationId: string) {
    const orgId = new Types.ObjectId(organizationId);
    const filter = { organizationId: orgId, source: { $exists: false } };

    const [manualCount, calculatedCount] = await Promise.all([
      this.resultModel.countDocuments({ ...filter, sourceActivityIds: { $exists: false } }),
      this.resultModel.countDocuments({ ...filter, sourceActivityIds: { $exists: true } }),
    ]);

    const [manualResult, calculatedResult] = await Promise.all([
      this.resultModel.updateMany(
        { ...filter, sourceActivityIds: { $exists: false } },
        { $set: { source: 'manual' } },
      ),
      this.resultModel.updateMany(
        { ...filter, sourceActivityIds: { $exists: true } },
        { $set: { source: 'calculated' } },
      ),
    ]);

    await this.audit.record({
      organizationId,
      action: 'reporting.backfill_result_source',
      entityType: 'IndicatorResult',
      metadata: {
        markedManual: manualResult.modifiedCount,
        markedCalculated: calculatedResult.modifiedCount,
      },
    });

    return {
      markedManual: manualResult.modifiedCount,
      markedCalculated: calculatedResult.modifiedCount,
      candidatesFound: { manual: manualCount, calculated: calculatedCount },
    };
  }

  private async assertProject(organizationId: string, projectId: string) {
    const project = await this.projectModel.exists({
      _id: projectId,
      organizationId: new Types.ObjectId(organizationId),
    });
    if (!project) {
      throw new NotFoundException('Project not found');
    }
  }

  private async getEditablePeriod(organizationId: string, reportingPeriodId: string) {
    const period = await this.periodModel.findOne({
      _id: reportingPeriodId,
      organizationId: new Types.ObjectId(organizationId),
    });
    if (!period) {
      throw new NotFoundException('Reporting period not found');
    }
    if (period.status === 'locked') {
      throw new ForbiddenException('Reporting period is locked');
    }
    return period;
  }

  private qualityFlags(input: {
    achieved: number;
    target: number;
    baseline?: number | null;
    direction?: string | null;
    activityCount: number;
    evidenceMissing: number;
  }) {
    const flags: string[] = [];
    if (input.activityCount === 0) flags.push('no_activity_evidence');
    if (input.evidenceMissing > 0) flags.push('missing_evidence');

    const pct = input.target > 0
      ? calculateProgressPct({
          achieved: input.achieved, target: input.target, baseline: input.baseline, direction: input.direction,
        })
      : null;
    if (pct !== null) {
      if (pct > 125) flags.push('over_target_outlier');
      if (pct < 25) flags.push('low_progress');
    }
    return flags;
  }
}
