import { randomBytes, timingSafeEqual } from 'crypto';
import { BadRequestException, Injectable, Logger, NotFoundException, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Model, Types } from 'mongoose';
import { ExternalIntegration, IntegrationPlatform } from './schemas/external-integration.schema';
import { FormResponse } from './schemas/form-response.schema';
import { FormTemplate } from './schemas/form-template.schema';
import { CreateIntegrationDto } from './dto/create-integration.dto';
import { UpdateIntegrationDto } from './dto/update-integration.dto';
import { ImportBatch } from './schemas/import-batch.schema';
import { CloudStorageService } from '../documents/cloud-storage/cloud-storage.service';
import ExcelJS from 'exceljs';
import { createHash } from 'crypto';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class IntegrationsService {
  private readonly logger = new Logger(IntegrationsService.name);

  constructor(
    @InjectModel(ExternalIntegration.name)
    private readonly integrationModel: Model<ExternalIntegration>,
    @InjectModel(FormResponse.name)
    private readonly responseModel: Model<FormResponse>,
    @InjectModel(FormTemplate.name)
    private readonly templateModel: Model<FormTemplate>,
    @InjectModel(ImportBatch.name)
    private readonly batchModel: Model<ImportBatch>,
    private readonly cloudStorage: CloudStorageService,
    private readonly audit: AuditService,
  ) {}

  // ── Scheduled auto-sync ─────────────────────────────────────────────────────
  // Integrations declare a `syncIntervalMinutes`; until now nothing honoured
  // it and every pull was manual. This cron sweeps due integrations and syncs
  // them with the same code path as a manual trigger.

  @Cron(CronExpression.EVERY_10_MINUTES)
  async autoSyncDueIntegrations() {
    const pullPlatforms = ['kobo', 'odk', 'ona', 'commcare', 'google_sheets'] as const;
    const due = await this.integrationModel.find({
      isActive: true,
      platform: { $in: pullPlatforms },
      syncIntervalMinutes: { $gt: 0 },
      syncStatus: { $ne: 'syncing' },
    }).lean();

    const now = Date.now();
    for (const integration of due) {
      const intervalMs = (integration.syncIntervalMinutes ?? 0) * 60_000;
      const last = integration.lastSyncAt ? new Date(integration.lastSyncAt).getTime() : 0;
      if (now - last < intervalMs) continue;
      try {
        const result = await this.triggerSync(
          integration.organizationId.toString(),
          integration._id.toString(),
          integration.createdBy?.toString() ?? integration.organizationId.toString(),
        );
        this.logger.log(
          `Auto-synced ${integration.platform} integration ${integration._id}: ${result.synced} records`,
        );
      } catch (err) {
        // triggerSync already records the failure on the integration
        this.logger.warn(`Auto-sync failed for ${integration._id}: ${err}`);
      }
    }
  }

  // ── Credentials ─────────────────────────────────────────────────────────────

  /**
   * An integration's config holds third-party credentials (API tokens, an ODK
   * password, the webhook secret). People who can only view data collection
   * get the integration without them.
   */
  static withoutSecrets<T extends { config?: Record<string, unknown> }>(integration: T): T {
    const config = { ...(integration.config ?? {}) };
    for (const key of Object.keys(config)) {
      if (/token|password|secret|apikey|api_key/i.test(key) && config[key]) config[key] = '••••••••';
    }
    return { ...integration, config };
  }

  /**
   * Receives a push from an external system. The caller has no user session,
   * so it proves itself with the integration's own secret; the organisation
   * comes from the integration, never from the request.
   */
  async ingestWebhookBySecret(id: string, secret: string | undefined, payload: Record<string, unknown>) {
    const invalid = new UnauthorizedException('Invalid webhook credentials');
    if (!secret || !Types.ObjectId.isValid(id)) throw invalid;
    const integration = await this.integrationModel.findOne({ _id: id, platform: 'webhook' }).lean();
    const expected = (integration?.config as { secret?: string } | undefined)?.secret;
    if (!integration || !expected) throw invalid;
    const a = Buffer.from(secret);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw invalid;
    if (!integration.isActive) throw new ForbiddenException('This webhook is switched off');
    return this.ingestWebhook(integration.organizationId.toString(), id, payload);
  }

  // ── CRUD ────────────────────────────────────────────────────────────────────

  findAll(organizationId: string, projectId?: string) {
    const query: Record<string, unknown> = {
      organizationId: new Types.ObjectId(organizationId),
    };
    if (projectId) query.projectId = new Types.ObjectId(projectId);
    return this.integrationModel.find(query).sort({ createdAt: -1 }).lean();
  }

  async findOne(organizationId: string, id: string) {
    const doc = await this.integrationModel
      .findOne({ _id: id, organizationId: new Types.ObjectId(organizationId) })
      .lean();
    if (!doc) throw new NotFoundException('Integration not found');
    return doc;
  }

  async create(
    organizationId: string,
    dto: CreateIntegrationDto,
    userId: string,
  ) {
    const config = dto.platform === 'webhook'
      ? { ...(dto.config ?? {}), secret: randomBytes(24).toString('hex') }
      : dto.config ?? {};
    const initialSnapshot = this.configurationSnapshot({ ...dto, config });
    const created = await this.integrationModel.create({
      organizationId: new Types.ObjectId(organizationId),
      projectId: dto.projectId ? new Types.ObjectId(dto.projectId) : undefined,
      templateId: dto.templateId ? new Types.ObjectId(dto.templateId) : undefined,
      name: dto.name,
      description: dto.description,
      dataOwner: dto.dataOwner,
      dataSteward: dto.dataSteward,
      platform: dto.platform as IntegrationPlatform,
      isActive: dto.isActive ?? true,
      // A webhook gets its own secret: it is what an external system presents
      // instead of a user session.
      config,
      fieldMapping: dto.fieldMapping ?? {},
      indicatorId: dto.indicatorId,
      activityId: dto.activityId,
      syncIntervalMinutes: dto.syncIntervalMinutes,
      createdBy: new Types.ObjectId(userId),
      syncStatus: 'idle' as const,
      configVersion: 1,
      configurationHistory: [{ version: 1, changedAt: new Date(), changedBy: userId, snapshot: initialSnapshot }],
    });
    await this.audit.record({ organizationId, actorUserId: userId, action: 'integration.created', entityType: 'ExternalIntegration', entityId: created._id.toString(), after: initialSnapshot });
    return created;
  }

  async update(organizationId: string, id: string, dto: UpdateIntegrationDto, userId?: string) {
    const existing = await this.findOne(organizationId, id);
    const previousSnapshot = this.configurationSnapshot(existing);
    if (dto.config) {
      // The edit form sends the whole config back; keep the secrets it did not
      // (and, for a redacted view, could not) include rather than wiping them.
      const previous = (existing.config ?? {}) as Record<string, unknown>;
      const next = { ...dto.config } as Record<string, unknown>;
      for (const [key, value] of Object.entries(previous)) {
        const isSecret = /token|password|secret|apikey|api_key/i.test(key);
        if (isSecret && (next[key] === undefined || next[key] === '' || next[key] === '••••••••')) next[key] = value;
      }
      if (existing.platform === 'webhook') next['secret'] = previous['secret'];
      dto = { ...dto, config: next };
    }
    const nextSnapshot = this.configurationSnapshot({ ...existing, ...dto });
    const configChanged = JSON.stringify(previousSnapshot) !== JSON.stringify(nextSnapshot);
    const set: Record<string, unknown> = { ...dto };
    const unset: Record<string, ''> = {};
    if (Object.prototype.hasOwnProperty.call(dto, 'projectId')) {
      if (dto.projectId) set.projectId = new Types.ObjectId(dto.projectId);
      else { delete set.projectId; unset.projectId = ''; }
    }
    if (Object.prototype.hasOwnProperty.call(dto, 'templateId')) {
      if (dto.templateId) set.templateId = new Types.ObjectId(dto.templateId);
      else { delete set.templateId; unset.templateId = ''; }
    }
    const update: Record<string, unknown> = { $set: set };
    if (Object.keys(unset).length) update['$unset'] = unset;
    if (configChanged) {
      update['$inc'] = { configVersion: 1 };
      update['$push'] = { configurationHistory: { $each: [{ version: (existing.configVersion ?? 1) + 1, changedAt: new Date(), changedBy: userId, snapshot: nextSnapshot }], $slice: -100 } };
    }
    const updated = await this.integrationModel
      .findOneAndUpdate(
        { _id: id, organizationId: new Types.ObjectId(organizationId) },
        update,
        { new: true },
      )
      .lean();
    if (!updated) throw new NotFoundException('Integration not found');
    if (configChanged) await this.audit.record({ organizationId, actorUserId: userId, action: 'integration.configuration_updated', entityType: 'ExternalIntegration', entityId: id, before: previousSnapshot, after: nextSnapshot });
    return updated;
  }

  async remove(organizationId: string, id: string, userId?: string) {
    const existing = await this.findOne(organizationId, id);
    const res = await this.integrationModel.deleteOne({
      _id: id,
      organizationId: new Types.ObjectId(organizationId),
    });
    if (res.deletedCount === 0) throw new NotFoundException('Integration not found');
    await this.audit.record({ organizationId, actorUserId: userId, action: 'integration.deleted', entityType: 'ExternalIntegration', entityId: id, before: this.configurationSnapshot(existing) });
    return { deleted: true };
  }

  private configurationSnapshot(value: any): Record<string, unknown> {
    const config = { ...(value.config ?? {}) };
    for (const key of Object.keys(config)) if (/token|password|secret|apikey|api_key/i.test(key)) config[key] = '[redacted]';
    const objectId = (key: string) => value[key]?.toString?.() ?? value[key];
    return {
      name: value.name, platform: value.platform, dataOwner: value.dataOwner, dataSteward: value.dataSteward,
      projectId: objectId('projectId'), templateId: objectId('templateId'),
      indicatorId: value.indicatorId, activityId: value.activityId, syncIntervalMinutes: value.syncIntervalMinutes,
      fieldMapping: { ...(value.fieldMapping ?? {}) }, config,
    };
  }

  // ── Sync entry point ────────────────────────────────────────────────────────

  async triggerSync(
    organizationId: string,
    id: string,
    submittedByUserId: string,
  ): Promise<{ synced: number; skipped: number; errors: string[] }> {
    const integration = await this.findOne(organizationId, id);

    if (!integration.isActive) {
      throw new BadRequestException('Integration is disabled');
    }

    // Mark as syncing
    await this.integrationModel.findByIdAndUpdate(id, {
      syncStatus: 'syncing',
      lastSyncError: undefined,
    });

    try {
      let result: { synced: number; skipped: number; errors: string[] };

      switch (integration.platform) {
        case 'kobo':
          result = await this.syncKoboToolbox(integration, organizationId, submittedByUserId);
          break;
        case 'odk':
          result = await this.syncODKCentral(integration, organizationId, submittedByUserId);
          break;
        case 'ona':
          result = await this.syncOna(integration, organizationId, submittedByUserId);
          break;
        case 'commcare':
          result = await this.syncCommCare(integration, organizationId, submittedByUserId);
          break;
        case 'google_sheets':
          result = await this.syncGoogleSheets(integration, organizationId, submittedByUserId);
          break;
        case 'webhook':
          result = { synced: 0, skipped: 0, errors: ['Webhook integrations are push-only — data arrives via POST /forms/integrations/:id/webhook'] };
          break;
        case 'csv':
          result = { synced: 0, skipped: 0, errors: ['Use POST /forms/integrations/:id/upload to import a CSV'] };
          break;
        default:
          result = { synced: 0, skipped: 0, errors: [`Unknown platform: ${integration.platform}`] };
      }

      await this.integrationModel.findByIdAndUpdate(id, {
        syncStatus: result.errors.length === 0 ? 'success' : 'error',
        lastSyncAt: new Date(),
        lastBatchCount: result.synced,
        $inc: { totalSynced: result.synced },
        lastSyncError: result.errors.length > 0 ? result.errors.join('; ') : undefined,
      });

      return result;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown sync error';
      this.logger.error(`Sync failed for integration ${id}: ${message}`);
      await this.integrationModel.findByIdAndUpdate(id, {
        syncStatus: 'error',
        lastSyncAt: new Date(),
        lastSyncError: message,
      });
      throw new BadRequestException(`Sync failed: ${message}`);
    }
  }

  // ── KoboToolbox sync ────────────────────────────────────────────────────────

  private async syncKoboToolbox(
    integration: ExternalIntegration & { _id: Types.ObjectId },
    organizationId: string,
    submittedByUserId: string,
  ) {
    const { serverUrl, apiToken, assetUid } = integration.config as {
      serverUrl?: string;
      apiToken?: string;
      assetUid?: string;
    };

    if (!serverUrl || !apiToken || !assetUid) {
      throw new BadRequestException('KoboToolbox config requires serverUrl, apiToken, and assetUid');
    }

    const baseUrl = serverUrl.replace(/\/$/, '');
    const url = `${baseUrl}/api/v2/assets/${assetUid}/data/?format=json&limit=5000`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Token ${apiToken}`,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`KoboToolbox API error: ${response.status} ${response.statusText}`);
    }

    const data = (await response.json()) as { results?: Record<string, unknown>[] };
    const submissions: Record<string, unknown>[] = data.results ?? [];

    return this.upsertSubmissions(
      submissions,
      integration,
      organizationId,
      submittedByUserId,
      '_id',        // KoboToolbox unique key
    );
  }

  // ── ODK Central sync ────────────────────────────────────────────────────────

  private async syncODKCentral(
    integration: ExternalIntegration & { _id: Types.ObjectId },
    organizationId: string,
    submittedByUserId: string,
  ) {
    const { serverUrl, projectId, formId, email, password } = integration.config as {
      serverUrl?: string;
      projectId?: string | number;
      formId?: string;
      email?: string;
      password?: string;
    };

    if (!serverUrl || !projectId || !formId || !email || !password) {
      throw new BadRequestException('ODK Central config requires serverUrl, projectId, formId, email, and password');
    }

    const base = serverUrl.replace(/\/$/, '');

    // Session token auth
    const session = await fetch(`${base}/v1/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!session.ok) {
      throw new Error(`ODK auth failed: ${session.status}`);
    }

    const { token } = (await session.json()) as { token: string };
    const submissionsUrl =
      `${base}/v1/projects/${projectId}/forms/${formId}/submissions.json`;

    const res = await fetch(submissionsUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      throw new Error(`ODK submissions fetch failed: ${res.status}`);
    }

    const submissions: Record<string, unknown>[] = (await res.json()) as Record<string, unknown>[];

    return this.upsertSubmissions(
      submissions,
      integration,
      organizationId,
      submittedByUserId,
      '__id',       // ODK unique key
    );
  }

  // ── Ona sync ────────────────────────────────────────────────────────────────

  private async syncOna(
    integration: ExternalIntegration & { _id: Types.ObjectId },
    organizationId: string,
    submittedByUserId: string,
  ) {
    const { serverUrl, apiToken, formId } = integration.config as {
      serverUrl?: string;
      apiToken?: string;
      formId?: string | number;
    };

    if (!serverUrl || !apiToken || !formId) {
      throw new BadRequestException('Ona config requires serverUrl, apiToken, and formId');
    }

    const base = serverUrl.replace(/\/$/, '');
    const url = `${base}/api/v1/data/${formId}?format=json`;

    const res = await fetch(url, {
      headers: { Authorization: `Token ${apiToken}` },
    });

    if (!res.ok) throw new Error(`Ona API error: ${res.status}`);

    const submissions: Record<string, unknown>[] = (await res.json()) as Record<string, unknown>[];

    return this.upsertSubmissions(
      submissions,
      integration,
      organizationId,
      submittedByUserId,
      '_id',
    );
  }

  // ── CommCare sync ───────────────────────────────────────────────────────────

  private async syncCommCare(
    integration: ExternalIntegration & { _id: Types.ObjectId },
    organizationId: string,
    submittedByUserId: string,
  ) {
    const { projectSpace, apiKey, formId } = integration.config as {
      projectSpace?: string;
      apiKey?: string;
      formId?: string;
    };

    if (!projectSpace || !apiKey) {
      throw new BadRequestException('CommCare config requires projectSpace and apiKey');
    }

    let url = `https://www.commcarehq.org/a/${projectSpace}/api/v0.5/form/?format=json&limit=5000`;
    if (formId) url += `&xmlns=${formId}`;

    const res = await fetch(url, {
      headers: { Authorization: `ApiKey ${apiKey}` },
    });

    if (!res.ok) throw new Error(`CommCare API error: ${res.status}`);

    const data = (await res.json()) as { objects?: Record<string, unknown>[] };
    const submissions: Record<string, unknown>[] = data.objects ?? [];

    return this.upsertSubmissions(
      submissions,
      integration,
      organizationId,
      submittedByUserId,
      'id',
    );
  }

  private async syncGoogleSheets(
    integration: ExternalIntegration & { _id: Types.ObjectId }, organizationId: string, submittedByUserId: string,
  ) {
    const { connectionId, spreadsheetId, worksheetName } = integration.config as {
      connectionId?: string; spreadsheetId?: string; worksheetName?: string;
    };
    if (!connectionId || !spreadsheetId) throw new BadRequestException('Google Sheets config requires a Drive connection and spreadsheet ID');
    const buffer = await this.cloudStorage.exportGoogleSheet(organizationId, connectionId, spreadsheetId);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as never);
    const sheet = worksheetName ? workbook.getWorksheet(worksheetName) : workbook.worksheets[0];
    if (!sheet) throw new BadRequestException(`Worksheet not found: ${worksheetName}`);
    const headers: string[] = [];
    sheet.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => { headers[col - 1] = String(cell.text ?? '').trim(); });
    const rows: Record<string, unknown>[] = [];
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const record: Record<string, unknown> = { __csv_row_index: String(rowNumber - 2), __sourceRowNumber: rowNumber };
      row.eachCell({ includeEmpty: true }, (cell, col) => {
        const key = headers[col - 1];
        if (key) record[key] = cell.value instanceof Date ? cell.value.toISOString() : cell.text;
      });
      if (Object.keys(record).some(key => !key.startsWith('__'))) rows.push(record);
    });
    return this.upsertSubmissions(rows, integration, organizationId, submittedByUserId, '__csv_row_index', {
      sourceType: 'google_sheets', sourceName: sheet.name, sourceReference: spreadsheetId,
      checksum: createHash('sha256').update(buffer).digest('hex'), worksheet: sheet.name,
    });
  }

  // ── CSV import ──────────────────────────────────────────────────────────────

  async importCsv(
    organizationId: string,
    id: string,
    rows: Record<string, unknown>[],
    submittedByUserId: string,
    source: { sourceName?: string; checksum?: string; worksheet?: string } = {},
  ) {
    const integration = await this.findOne(organizationId, id) as ExternalIntegration & { _id: Types.ObjectId };
    const result = await this.upsertSubmissions(
      rows,
      integration,
      organizationId,
      submittedByUserId,
      '__csv_row_index',
      { sourceType: source.worksheet ? 'excel' : 'csv', sourceName: source.sourceName ?? integration.name, checksum: source.checksum, worksheet: source.worksheet },
    );
    await this.integrationModel.findByIdAndUpdate(id, {
      syncStatus: result.errors.length === 0 ? 'success' : 'error',
      lastSyncAt: new Date(),
      lastBatchCount: result.synced,
      $inc: { totalSynced: result.synced },
      lastSyncError: result.errors.length > 0 ? result.errors.join('; ') : undefined,
    });
    return result;
  }

  // ── Webhook ingest ──────────────────────────────────────────────────────────

  async ingestWebhook(
    organizationId: string,
    id: string,
    payload: Record<string, unknown>,
  ) {
    const integration = await this.findOne(organizationId, id) as ExternalIntegration & { _id: Types.ObjectId };
    const result = await this.upsertSubmissions(
      [payload],
      integration,
      organizationId,
      'webhook',
      '_webhook_id',
    );
    await this.integrationModel.findByIdAndUpdate(id, {
      lastSyncAt: new Date(),
      lastBatchCount: result.synced,
      $inc: { totalSynced: result.synced },
    });
    return result;
  }

  // ── Core upsert logic ───────────────────────────────────────────────────────

  private async upsertSubmissions(
    submissions: Record<string, unknown>[],
    integration: ExternalIntegration & { _id: Types.ObjectId },
    organizationId: string,
    submittedByUserId: string,
    externalIdKey: string,
    source: { sourceType?: string; sourceName?: string; sourceReference?: string; checksum?: string; worksheet?: string } = {},
  ) {
    const errors: string[] = [];
    let synced = 0;
    let skipped = 0;
    const datasetKey = `${integration._id}:${source.worksheet ?? 'default'}`;
    const version = (await this.batchModel.findOne({ organizationId: new Types.ObjectId(organizationId), datasetKey }).sort({ version: -1 }).select('version').lean())?.version ?? 0;
    const batch = await this.batchModel.create({
      organizationId: new Types.ObjectId(organizationId), integrationId: integration._id, datasetKey,
      datasetName: integration.name, sourceType: source.sourceType ?? integration.platform,
      sourceName: source.sourceName ?? integration.name, sourceReference: source.sourceReference,
      dataOwner: integration.dataOwner, dataSteward: integration.dataSteward,
      worksheet: source.worksheet, checksum: source.checksum, version: version + 1,
      fieldMappingSnapshot: integration.fieldMapping ?? {}, rowsReceived: submissions.length,
      integrationConfigSnapshot: this.configurationSnapshot(integration),
      createdBy: Types.ObjectId.isValid(submittedByUserId) ? new Types.ObjectId(submittedByUserId) : undefined,
    });
    let rowsWithQualityFlags = 0;
    const template = integration.templateId ? await this.templateModel.findById(integration.templateId).lean() : null;
    const questions = (template?.sections ?? []).flatMap((section: any) => section.questions ?? []);
    const numericQuestionKeys = questions.filter((question: any) => question.type === 'number').map((question: any) => question.key as string);
    const numericDistributions = new Map<string, number[]>();
    for (const key of numericQuestionKeys) numericDistributions.set(key, []);
    const mapping = integration.fieldMapping as Record<string, string>;
    if (numericQuestionKeys.length) {
      for (const raw of submissions) {
        for (const [sourceKey, localKey] of Object.entries(mapping)) {
          const value = raw[sourceKey];
          if (!numericDistributions.has(localKey) || value === '' || value === null || value === undefined) continue;
          const numeric = Number(value);
          if (Number.isFinite(numeric)) numericDistributions.get(localKey)!.push(numeric);
        }
        if (!Object.keys(mapping).length) {
          for (const key of numericQuestionKeys) {
            const value = raw[key];
            if (value === '' || value === null || value === undefined) continue;
            const numeric = Number(value);
            if (Number.isFinite(numeric)) numericDistributions.get(key)!.push(numeric);
          }
        }
      }
    }
    const outlierBounds = new Map<string, [number, number]>();
    for (const [key, values] of numericDistributions) {
      if (values.length < 4) continue;
      values.sort((a, b) => a - b);
      const quantile = (fraction: number) => values[Math.floor((values.length - 1) * fraction)];
      const q1 = quantile(0.25), q3 = quantile(0.75), spread = q3 - q1;
      if (spread > 0) outlierBounds.set(key, [q1 - 1.5 * spread, q3 + 1.5 * spread]);
    }

    for (const [index, raw] of submissions.entries()) {
      try {
        const externalId = String(raw[externalIdKey] ?? `row_${index}`);

        // Check for duplicate via externalSubmissionId stored in answers
        const exists = await this.responseModel.findOne({
          'answers.__externalId': externalId,
          'answers.__integrationId': String(integration._id),
        });

        if (exists) { skipped++; continue; }

        // Apply field mapping
        const answers: Record<string, unknown> = {
          __externalId: externalId,
          __integrationId: String(integration._id),
          __platform: integration.platform,
        };

        const mapping = integration.fieldMapping as Record<string, string>;
        if (Object.keys(mapping).length > 0) {
          for (const [extKey, localKey] of Object.entries(mapping)) {
            if (raw[extKey] !== undefined) {
              answers[localKey] = raw[extKey];
            }
          }
        } else {
          // No mapping configured — import all fields as-is
          Object.assign(answers, raw);
        }

        const extractedDate = this.extractDate(raw);
        const dateCandidates = ['_submission_time', 'end', 'submissionDate', 'created_at', 'date'];
        const hasSourceDate = dateCandidates.some(key => raw[key] !== undefined && raw[key] !== null && raw[key] !== '');
        const collectedAt = extractedDate ?? new Date();

        const qualityFlags: string[] = [];
        if (!hasSourceDate) qualityFlags.push('missing_collection_date');
        else if (!extractedDate) qualityFlags.push('invalid_collection_date');
        if (collectedAt.getTime() > Date.now() + 86_400_000) qualityFlags.push('future_collection_date');
        for (const question of questions) {
          const value = answers[question.key];
          if (question.required && (value === undefined || value === null || value === '')) qualityFlags.push(`missing_required:${question.key}`);
          if (value !== undefined && value !== null && value !== '' && question.type === 'number') {
            const numeric = Number(value);
            if (!Number.isFinite(numeric)) qualityFlags.push(`not_numeric:${question.key}`);
            else {
              if (question.validation?.min != null && numeric < question.validation.min) qualityFlags.push(`below_min:${question.key}`);
              if (question.validation?.max != null && numeric > question.validation.max) qualityFlags.push(`above_max:${question.key}`);
              const bounds = outlierBounds.get(question.key);
              if (bounds && (numeric < bounds[0] || numeric > bounds[1])) qualityFlags.push(`statistical_outlier:${question.key}`);
            }
          }
          if (value !== undefined && value !== null && value !== '' && question.options?.length && !question.options.includes(String(value))) qualityFlags.push(`unrecognized_option:${question.key}`);
          if (value !== undefined && value !== null && value !== '' && question.validation?.pattern) {
            try { if (!new RegExp(question.validation.pattern).test(String(value))) qualityFlags.push(`pattern_mismatch:${question.key}`); }
            catch { qualityFlags.push(`invalid_template_pattern:${question.key}`); }
          }
        }
        if (qualityFlags.length) rowsWithQualityFlags++;

        await this.responseModel.create({
          organizationId: new Types.ObjectId(organizationId),
          projectId: integration.projectId,
          templateId: integration.templateId,
          indicatorId: integration.indicatorId
            ? new Types.ObjectId(integration.indicatorId)
            : undefined,
          activityId: integration.activityId
            ? new Types.ObjectId(integration.activityId)
            : undefined,
          submittedByUserId: submittedByUserId !== 'webhook'
            ? new Types.ObjectId(submittedByUserId)
            : undefined,
          collectedAt,
          answers,
          status: 'submitted',
          importBatchId: batch._id,
          sourceRowNumber: Number(raw.__sourceRowNumber ?? index + 2),
          sourceRecordId: externalId,
          qualityFlags,
        });

        synced++;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`Row ${index + 1}: ${msg}`);
      }
    }

    await this.batchModel.findByIdAndUpdate(batch._id, {
      rowsImported: synced, rowsSkipped: skipped, rowsWithQualityFlags,
      errors: errors.slice(0, 100), status: errors.length ? 'completed_with_errors' : 'completed',
    });
    return { synced, skipped, errors, batchId: batch._id.toString(), rowsWithQualityFlags };
  }

  listImportBatches(organizationId: string) {
    return this.batchModel.find({ organizationId: new Types.ObjectId(organizationId) }).sort({ createdAt: -1 }).limit(100).lean();
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────

  private extractDate(row: Record<string, unknown>): Date | null {
    const candidates = ['_submission_time', 'end', 'submissionDate', 'created_at', 'date'];
    for (const key of candidates) {
      if (row[key] !== undefined && row[key] !== null && row[key] !== '') {
        const d = row[key] instanceof Date ? row[key] : new Date(row[key] as string | number);
        if (!isNaN(d.getTime())) return d;
      }
    }
    return null;
  }

  // ── Stats ────────────────────────────────────────────────────────────────────

  async getStats(organizationId: string) {
    const integrations = await this.integrationModel
      .find({ organizationId: new Types.ObjectId(organizationId) })
      .lean();

    const total = integrations.length;
    const active = integrations.filter(i => i.isActive).length;
    const totalSynced = integrations.reduce((s, i) => s + (i.totalSynced ?? 0), 0);
    const errors = integrations.filter(i => i.syncStatus === 'error').length;

    return { total, active, totalSynced, errors };
  }

  /**
   * Project cascade cleanup. Disables (does not delete) integrations
   * scoped to the deleted project — this stops any scheduled KoboToolbox/
   * ODK/CommCare/Ona sync from continuing to pull data against a project
   * that no longer exists, while preserving the integration's connection
   * config and field mappings in case it's ever repointed at a new project.
   */
  async disableForProject(organizationId: string, projectId: string) {
    const result = await this.integrationModel.updateMany(
      {
        organizationId: new Types.ObjectId(organizationId),
        projectId: new Types.ObjectId(projectId),
        isActive: true,
      },
      { isActive: false, syncStatus: 'disabled' },
    );
    return { disabled: result.modifiedCount };
  }
}
