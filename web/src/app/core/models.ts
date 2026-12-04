import { OrgRole } from './roles';
import type { GeoJsonObject } from 'geojson';

// ─── Auth ─────────────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  organizationId: string;
  role: OrgRole;
}

export interface Organization {
  id: string;
  name: string;
  country?: string;
  sector?: string;
  planId?: string;
  planName?: string;
  /** Currency the organisation reports and totals in. */
  baseCurrency?: string;
  subscriptionStatus?: string;
  trialEndsAt?: string;
  limits?: {
    maxProjects: number | null;
    maxUsers: number | null;
    maxIndicatorsPerProject: number | null;
  };
}

// ─── Navigation ───────────────────────────────────────────────────────────────

export interface NavItem {
  id: string;
  label: string;
  icon: string;
  route: string;
  /** If set, renders as a section divider before this item */
  section?: string;
  /** Badge text shown next to the label */
  badge?: string;
}

// ─── Project sub-types ────────────────────────────────────────────────────────

export interface ProjectRisk {
  _id: string;
  title: string;
  description?: string;
  likelihood: 'low' | 'medium' | 'high' | 'critical';
  impact: 'low' | 'medium' | 'high' | 'critical';
  mitigationPlan?: string;
  contingencyPlan?: string;
  status: 'open' | 'mitigated' | 'accepted' | 'closed';
  ownerId?: string;
  ownerName?: string;
  reviewDate?: string;
  closedDate?: string;
  closureNotes?: string;
}

export interface ProjectMilestone {
  _id: string;
  title: string;
  description?: string;
  dueDate: string;
  status: 'not_started' | 'in_progress' | 'completed' | 'overdue' | 'cancelled';
  completedDate?: string;
  ownerId?: string;
  ownerName?: string;
  linkedIndicatorIds?: string[];
  progressPct: number;
  completionNotes?: string;
}

export interface WorkplanItem {
  _id: string;
  title: string;
  description?: string;
  startDate: string;
  endDate: string;
  linkedIndicatorIds?: string[];
  responsibleUserId?: string;
  responsibleName?: string;
  status: 'planned' | 'in_progress' | 'completed' | 'delayed' | 'cancelled';
  progressPct: number;
  quarter?: string;
  estimatedCost?: number;
  actualCost?: number;
  outputDescription?: string;
}

export interface ProjectStakeholder {
  _id: string;
  name: string;
  organisation?: string;
  role?: string;
  email?: string;
  phone?: string;
  type: 'internal' | 'external' | 'donor' | 'government' | 'community' | 'private_sector' | 'un_agency' | 'ngo';
  influence: 'low' | 'medium' | 'high';
  interest: 'low' | 'medium' | 'high';
  engagementStrategy: 'manage_closely' | 'keep_satisfied' | 'keep_informed' | 'monitor';
  notes?: string;
  isActive: boolean;
}

// ─── Project ──────────────────────────────────────────────────────────────────

export interface Project {
  _id: string;
  organizationId?: string;
  orgUnitId?: string;
  reportingDimensions?: Record<string, string>;

  // Identity
  name: string;
  projectCode?: string;
  description?: string;
  objectives?: string[];
  tags?: string[];
  sector?: string;
  subSectors?: string[];

  // Phase & lifecycle
  status: string;
  projectPhase?: 'inception' | 'implementation' | 'scale_up' | 'closeout' | 'completed';
  evaluationStatus?: 'not_started' | 'in_progress' | 'completed' | 'under_review';
  evaluationSummary?: string;
  lessonsLearned?: string;
  archiveNotes?: string;
  isArchived?: boolean;
  isTemplate?: boolean;

  // Theory of change
  theoreticalApproach?: string;
  problemStatement?: string;
  changeHypothesis?: string;
  keyAssumptions?: string[];

  // Funding
  donor?: string;
  donorId?: string;
  grantIds?: string[];
  grantReference?: string;
  totalBudget?: number;
  currency?: string;

  // Timeline
  startDate?: string;
  endDate?: string;
  closureDate?: string;
  nextReviewDate?: string;
  extensionMonths?: number;

  // Geography
  country?: string;
  region?: string;
  district?: string;
  geoPoint?: { latitude: number; longitude: number };
  implementationAreas?: string[];
  coverageArea?: string;

  // Beneficiaries
  targetBeneficiaryCount?: number;
  targetDirectBeneficiaries?: number;
  targetIndirectBeneficiaries?: number;
  targetGroups?: string[];
  populationServed?: string;

  // Partnerships
  implementationPartners?: string[];
  partnerIds?: string[];

  // Team
  projectManagerId?: string;
  projectManagerName?: string;
  meOfficerId?: string;
  meOfficerName?: string;

  // Planning artifacts
  milestones?: ProjectMilestone[];
  workplan?: WorkplanItem[];
  risks?: ProjectRisk[];
  stakeholders?: ProjectStakeholder[];

  // SDG & frameworks
  sdgGoals?: number[];
  frameworks?: string[];

  // Reporting settings
  reportingFrequency?: string;
  reportingNotes?: string;
  requiresEvidencePerActivity?: boolean;
  requiresDisaggregation?: boolean;

  // Quality
  dataQualityScore?: number;
  dataQualityLastChecked?: string;

  createdAt?: string;
  updatedAt?: string;
}

// ─── Project summary (from /projects/:id/summary) ─────────────────────────────

export interface ProjectIndicatorSummary {
  _id: string;
  code: string;
  title: string;
  unit?: string;
  level: string;
  baseline: number;
  target: number;
  achieved: number;
  remaining: number;
  pct: number;
  trend: 'up' | 'down' | 'stable' | 'n/a';
  status: 'on_track' | 'at_risk' | 'behind';
  direction?: string;
  cumulative?: boolean;
  frequency?: string;
  dataSource?: string;
  responsiblePerson?: string;
  isCore?: boolean;
  sdgGoals?: number[];
  activityCount: number;
}

export interface ProjectSummary {
  project: Project;
  indicators: ProjectIndicatorSummary[];
  activityCounts: {
    total: number;
    approved: number;
    submitted: number;
    rejected: number;
    draft: number;
  };
  periods: Array<{
    _id: string;
    name: string;
    cadence: string;
    status: string;
    startDate: string;
    endDate: string;
  }>;
  summary: {
    avgProgress: number;
    totalParticipants: number;
    totalCost: number;
    budgetUtilisationPct: number | null;
    indicatorCount: number;
    coreIndicatorCount: number;
    onTrack: number;
    atRisk: number;
    behind: number;
    timelinePct: number | null;
    daysRemaining: number | null;
    freshnessDays: number | null;
    openRisks: number;
    highRisks: number;
    riskScore: number;
    overdueMilestones: number;
    completedMilestones: number;
    milestoneProgress: number | null;
    lockedPeriods: number;
    reportingPeriodCount: number;
    dataQualityScore: number;
  };
}

// ─── Portfolio stats (from /projects/portfolio-stats) ─────────────────────────

export interface PortfolioStats {
  generatedAt: string;
  counts: {
    projects: number;
    indicators: number;
    activities: number;
    pendingApprovals: number;
    overdueMilestones: number;
    openRisks: number;
  };
  financials: {
    totalBudget: number;
    totalCost: number;
    budgetUtilisationPct: number | null;
    totalParticipants: number;
  };
  breakdowns: {
    status: Record<string, number>;
    sector: Record<string, number>;
  };
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export interface DashboardHealthSummary {
  onTrack: number;
  atRisk: number;
  behind: number;
  noBaseline: number;
}

export interface QualityAlert {
  projectId?: string;
  title: string;
  message: string;
  severity: 'critical' | 'warning' | 'info';
}

export interface DashboardOverview {
  counts: {
    projects: number;
    indicators: number;
    activities: number;
    members: number;
    pendingApprovals: number;
    beneficiaries: number;
    grants: number;
    impactStories: number;
  };
  activeProjects: Array<{ _id: string; name: string; donor?: string; status: string; startDate?: string; endDate?: string }>;
  projectStatusCounts: Record<string, number>;
  recentActivities: Array<{ id: string; title: string; activityDate: string; status: string; projectId: string }>;
  health: DashboardHealthSummary;
  qualityAlerts: QualityAlert[];
  indicatorAchievement: {
    onTarget: number;
    atRisk: number;
    critical: number;
    noData: number;
  };
  beneficiaries: {
    total: number;
    active: number;
    female: number;
    femalePct: number;
    vulnerable: number;
    noConsent: number;
    totalHHMembers: number;
  };
  grants: {
    totalAmount: number;
    totalSpent: number;
    burnRate: number;
    count: number;
    endingSoon: number;
  };
  reporting: {
    overdue: number;
    open: number;
    submitted: number;
    overdueList: Array<{ id: string; name: string; endDate: string; dueDate?: string }>;
  };
  impactStories: {
    total: number;
    thisMonth: number;
  };
}

// ─── Disaggregation ───────────────────────────────────────────────────────────

export interface DisaggregationCategory {
  label: string;
  values: string[];
}

export interface AnnualTarget {
  year: number;
  target: number;
  achieved?: number;
  notes?: string;
}

// ─── Indicator ────────────────────────────────────────────────────────────────

/** One indicator's server-computed achievement — see ApiService.indicatorAchievement. */
export interface IndicatorAchievement {
  indicatorId: string;
  achieved: number;
  target: number | null;
  baseline: number;
  percentComplete: number;
  remaining: number | null;
  /** True when the number comes from a locked/approved reporting-period result. */
  isLocked: boolean;
  activityCount: number;
  lastActivityDate: string | null;
}

export interface IndicatorAchievementResponse {
  projectId: string;
  indicators: IndicatorAchievement[];
}

export interface Indicator {
  _id: string;
  projectId: string;
  parentId?: string;

  // Logframe position
  level: string;
  code: string;
  title: string;
  definition?: string;
  rationale?: string;

  // Measurement
  unit?: string;
  indicatorType?: 'number' | 'percentage' | 'ratio' | 'yes_no' | 'text' | 'currency' | 'score';
  direction?: 'increasing' | 'decreasing' | 'maintain';
  cumulative?: boolean;

  // Targets
  baseline: number;
  baselineDate?: string;
  baselineSource?: string;
  target: number;
  annualTargets?: AnnualTarget[];
  frequency: string;

  // Disaggregation
  disaggregation?: string[];
  disaggregationCategories?: DisaggregationCategory[];

  // Gender markers
  genderMarker?: string;
  isGenderDisaggregated?: boolean;
  isAgeDisaggregated?: boolean;

  // Data collection
  dataSource?: string;
  dataCollectionMethod?: string;
  meansOfVerification?: string;
  dataCollectionTool?: string;
  reportingResponsibility?: string;
  verificationFrequency?: string;

  // Responsibility
  responsiblePerson?: string;
  responsibleUserId?: string;

  // Quality
  assumptions?: string;
  limitations?: string;
  precautionsForDataQuality?: string;
  isCore?: boolean;
  isStandardIndicator?: boolean;
  standardIndicatorCode?: string;
  standardFramework?: string;

  // SDG
  sdgGoals?: number[];
  sdgTargets?: string[];

  // Status
  isActive?: boolean;
  sortOrder?: number;
  lastAchievedValue?: number;
  lastAchievedDate?: string;
}

// ─── Indicator performance (from /indicators/:id/performance) ─────────────────

export interface IndicatorPerformance {
  indicator: Indicator;
  achieved: number;
  pct: number;
  remaining: number;
  status: 'on_track' | 'at_risk' | 'behind';
  activityCount: number;
  trend: Array<{ month: string; value: number }>;
  periodTrend: 'up' | 'down' | 'stable' | 'n/a';
  disaggSummary: Record<string, Record<string, number>>;
  annualProgress: Array<{ year: number; target: number; achieved: number; pct: number }>;
  lastActivity: Activity | null;
}

// ─── Activity ─────────────────────────────────────────────────────────────────

export interface DisaggregationEntry {
  category: string;
  value: string;
  count: number;
}

export interface ActivityAttachment {
  filename: string;
  url: string;
  mimeType?: string;
  sizeBytes?: number;
  uploadedAt: string;
}

export interface Activity {
  _id: string;
  projectId: string;
  indicatorId?: string;
  partnerId?: string;
  beneficiaryIds?: string[];
  templateId?: string;
  grantId?: string;

  // Core
  title: string;
  description?: string;
  activityDate: string;
  activityType?: string;

  // Location
  location?: string;
  country?: string;
  region?: string;
  district?: string;
  village?: string;
  site?: string;
  geoPoint?: { latitude: number; longitude: number };

  // Outputs
  participants: number;
  quantity: number;

  // Participant breakdown
  participantsMale?: number;
  participantsFemale?: number;
  participantsOther?: number;
  participantsUnder18?: number;
  participantsOver60?: number;
  participantsPwd?: number;
  participantsIdp?: number;
  participantsRefugee?: number;

  // Disaggregated data
  disaggregationData?: DisaggregationEntry[];

  // Financial
  cost?: number;
  costCurrency?: string;
  budgetLine?: string;

  // Evidence
  evidenceUrl?: string;
  evidenceNotes?: string;
  attachments?: ActivityAttachment[];
  hasPhotoEvidence?: boolean;
  hasSignatureSheet?: boolean;

  // Narrative
  notes?: string;
  challenges?: string;
  recommendations?: string;
  followUpActions?: string;

  // Workflow
  status?: 'draft' | 'submitted' | 'approved' | 'rejected';
  rejectionReason?: string;
  submittedByUserId?: string;
  submittedAt?: string;
  reviewedByUserId?: string;
  reviewedAt?: string;

  // Quality
  qualityFlags?: string[];

  createdAt?: string;
  updatedAt?: string;
}

// ─── Activity statistics (from /activities/statistics) ───────────────────────

export interface ActivityStatistics {
  generatedAt: string;
  totals: {
    activities: number;
    participants: number;
    quantity: number;
    cost: number;
    breakdown: {
      male: number;
      female: number;
      under18: number;
      pwd: number;
      idp: number;
      refugee: number;
    };
  };
  byType: Array<{ type: string; count: number; participants: number; quantity: number }>;
  byMonth: Array<{ year: number; month: number; count: number; participants: number; quantity: number }>;
  byLocation: Array<{ district: string; count: number; participants: number }>;
}

// ─── Activity template ────────────────────────────────────────────────────────

export interface ActivityTemplate {
  _id: string;
  projectId: string;
  name: string;
  description?: string;
  indicatorId?: string;
  defaultLocation?: string;
  defaultActivityType?: string;
  defaultEvidenceUrl?: string;
  defaultParticipants: number;
  defaultQuantity: number;
  defaultNotes?: string;
}

// ─── Reporting period ─────────────────────────────────────────────────────────

export interface ReportingPeriod {
  _id: string;
  organizationId?: string;
  projectId: string;
  projectName?: string;
  name: string;
  cadence: 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'custom';
  startDate: string;
  endDate: string;
  dueDate?: string;
  notes?: string;
  donorRequirements?: string;
  reportTemplate?: string;
  narrative?: string;
  challenges?: string;
  lessonsLearned?: string;
  nextPeriodPlans?: string;
  status: 'open' | 'submitted' | 'approved' | 'locked';
  completionPct?: number;
  narrativeComplete?: boolean;
  financialsComplete?: boolean;
  // Computed server-side in reporting.service.ts#enrichPeriod from Activity
  // records whose activityDate falls in [startDate, endDate] — Activity has
  // no direct reportingPeriodId field, so this is the only way to get these.
  approvedActivities?: number;
  totalActivities?: number;
  // Indicator results are NEVER embedded here — always fetch separately via
  // ApiService.indicatorResults(periodId).
  submittedBy?: { name: string; email: string };
  submittedByUserId?: string;
  submittedAt?: string;
  approvedBy?: { name: string; email: string };
  approvedByUserId?: string;
  approvedAt?: string;
  lockedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

// ─── Indicator result ─────────────────────────────────────────────────────────

export interface DisaggregatedResult {
  category: string;
  value: string;
  count: number;
}

export interface IndicatorResult {
  _id: string;
  organizationId?: string;
  projectId: string;
  reportingPeriodId: string;
  indicatorId: string | Indicator;
  achieved: number;
  activityCount: number;
  sourceActivityIds: string[];
  disaggregations: Record<string, unknown>;
  narrative?: string;
  qualityFlags?: string[];
  status: 'draft' | 'submitted' | 'approved' | 'locked';
  submittedByUserId?: string;
  submittedAt?: string;
  approvedByUserId?: string;
  approvedAt?: string;
  // Enrichment added by GET /reporting/results (reporting.service.ts#listResults)
  // — joined against IndicatorTarget server-side. null (not undefined) when
  // no target exists at all, so the UI can distinguish "not loaded" from
  // "genuinely has no target".
  targetValue?: number | null;
  baseline?: number | null;
  percentAchieved?: number | null;
}

// ─── Indicator target ─────────────────────────────────────────────────────────

export interface IndicatorTarget {
  _id: string;
  projectId: string;
  reportingPeriodId: string;
  indicatorId: string | Indicator;
  baseline: number;
  target: number;
  notes?: string;
}

// ─── Partner ──────────────────────────────────────────────────────────────────

export interface Partner {
  _id: string;
  name: string;
  contactEmail?: string;
  contactPhone?: string;
  country?: string;
  region?: string;
  district?: string;
  geoPoint?: { latitude: number; longitude: number };
  notes?: string;
}

// ─── Forms ────────────────────────────────────────────────────────────────────

export interface FormQuestion {
  key: string;
  label: string;
  description?: string;
  type: 'text' | 'textarea' | 'number' | 'select' | 'radio' | 'checkbox' | 'date' | 'boolean';
  required?: boolean;
  options?: string[];
  validation?: { min?: number; max?: number; pattern?: string; patternMessage?: string };
  conditional?: { dependsOn?: string; operator?: 'equals' | 'not_equals' | 'in' | 'not_in'; value?: unknown };
  repeatGroup?: boolean;
}

export interface FormSection {
  title: string;
  description?: string;
  questions: FormQuestion[];
  repeatGroup?: boolean;
}

export interface FormTemplate {
  _id: string;
  projectId?: string;
  indicatorId?: string;
  name: string;
  description?: string;
  status: 'draft' | 'active';
  sections: FormSection[];
  createdAt: string;
  updatedAt: string;
}

export interface FormResponse {
  _id: string;
  projectId: string;
  templateId: string;
  indicatorId?: string;
  activityId?: string;
  submittedByUserId?: string;
  collectedAt: string;
  answers: Record<string, unknown>;
  status: 'draft' | 'submitted';
  importBatchId?: string;
  sourceRowNumber?: number;
  sourceRecordId?: string;
  qualityFlags?: string[];
}

// ─── Donor report ─────────────────────────────────────────────────────────────

export interface DonorReport {
  generatedAt: string;
  organization: Organization | null;
  project: {
    id: string;
    name: string;
    donor?: string;
    status: string;
    startDate?: string;
    endDate?: string;
  };
  reportingPeriod?: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    status: string;
  } | null;
  summary: {
    indicatorCount: number;
    activityCount: number;
    totalParticipants: number;
    averageProgress: number;
  };
  indicators: Array<{
    id: string;
    code: string;
    title: string;
    unit?: string;
    baseline: number;
    target: number;
    achieved: number;
    percentComplete: number;
    activityCount: number;
    status?: string;
    narrative?: string;
    disaggregations?: Record<string, unknown>;
    meansOfVerification?: string;
  }>;
  recentActivities: Array<{
    id: string;
    title: string;
    activityDate: string;
    location?: string;
    participants: number;
    quantity: number;
    indicatorId?: string;
  }>;
}

// ─── Budget ───────────────────────────────────────────────────────────────────

export interface BudgetAllocation {
  _id: string;
  name: string;
  description?: string;
  projectId?: string;
  grantId?: string;
  donorId?: string;
  allocatedAmount: number;
  spentAmount: number;
  committedAmount: number;
  uncommittedAmount: number;
  currency: string;
  allocatedAmountUSD: number;
  category: 'operational' | 'project' | 'emergency' | 'strategic' | 'personnel' | 'travel' | 'equipment' | 'indirect';
  status: 'draft' | 'submitted' | 'approved' | 'active' | 'under_review' | 'closed' | 'archived';
  fiscalYear: number;
  startDate: string;
  endDate: string;
  isRestricted: boolean;
}

export interface BudgetLineItem {
  _id: string;
  budgetAllocationId: string;
  description: string;
  costCategory: string;
  unitDescription: string;
  quantity: number;
  unitCost: number;
  amount: number;
  spent: number;
  committed: number;
  status: 'planned' | 'committed' | 'spent' | 'cancelled';
  notes?: string;
  linkedActivityId?: string;
  linkedIndicatorId?: string;
  linkedGrantId?: string;
  reportingPeriodId?: string;
  invoiceReference?: string;
  paymentDate?: string;
  donorCostCategory?: string;
}

export interface BudgetVariance {
  _id: string;
  budgetAllocationId: string;
  period: string;
  budgetedAmount: number;
  actualAmount: number;
  variance: number;
  variancePercentage: number;
  trend: 'favorable' | 'unfavorable' | 'on_track';
  burnRate: number;
  projectedYearEnd: number;
  notes?: string;
  alertLevel: 'info' | 'warning' | 'critical';
}

export interface BudgetSummary {
  totalAllocated: number;
  totalAllocatedUSD: number;
  totalSpent: number;
  totalCommitted: number;
  totalUncommitted: number;
  overallBurnRate: number;
  projectedYearEnd: number;
  alertedBudgets: number;
  allocations: Array<{
    _id: string;
    name: string;
    category: string;
    currency: string;
    allocated: number;
    spent: number;
    committed: number;
    uncommitted: number;
    burnRate: number;
    status: string;
    alertLevel: string;
  }>;
  byCategory: Record<string, { allocated: number; spent: number }>;
}

// ─── Grants ───────────────────────────────────────────────────────────────────

export type GrantStatus = 'prospect' | 'applied' | 'awarded' | 'active' | 'closed' | 'rejected' | 'completed' | 'pending';

export type DisbursementStatus = 'scheduled' | 'received' | 'delayed' | 'cancelled';
export type ReportObligationType = 'narrative' | 'financial' | 'interim' | 'final' | 'audit';
export type ReportObligationStatus = 'pending' | 'submitted' | 'accepted' | 'overdue' | 'waived';
export type AmendmentType = 'no_cost_extension' | 'budget_revision' | 'scope_change' | 'termination';

export interface GrantDisbursement {
  _id?: string;
  plannedDate: string;
  receivedDate?: string;
  amount: number;
  currency?: string;
  status: DisbursementStatus;
  reference?: string;
  notes?: string;
}

export interface GrantReportingObligation {
  _id?: string;
  dueDate: string;
  type: ReportObligationType;
  status: ReportObligationStatus;
  submittedDate?: string;
  reportingPeriodId?: string;
  notes?: string;
}

export interface GrantAmendment {
  _id?: string;
  effectiveDate: string;
  type: AmendmentType;
  previousAmount?: number;
  newAmount?: number;
  previousEndDate?: string;
  newEndDate?: string;
  reason: string;
  donorReference?: string;
  recordedAt?: string;
}

export interface GrantMatchFunding {
  required: boolean;
  requiredAmount: number;
  securedAmount: number;
  source?: string;
  notes?: string;
}

export interface Grant {
  _id: string;
  organizationId: string;
  name: string;
  description?: string;
  donorId?: any;
  status?: GrantStatus;

  // ─── Money ───
  currency: string;
  amount: number;
  amountSpent: number;
  exchangeRate?: number | null;
  isOverspent?: boolean;
  overspendAmount?: number;
  indirectCostRate?: number;
  fundClassification?: 'restricted' | 'unrestricted';
  matchFunding?: GrantMatchFunding;

  // ─── Award hierarchy ───
  parentGrantId?: string | null;
  subRecipientName?: string;
  subRecipientPartnerId?: string;

  // ─── Lifecycle ───
  startDate: string;
  endDate: string;
  amendments?: GrantAmendment[];

  // ─── Delivery & obligations ───
  linkedProjects?: any[];
  disbursements?: GrantDisbursement[];
  reportingSchedule?: GrantReportingObligation[];
  nextReportDue?: string | null;
  requiresMonthlyReporting?: boolean;
  requiresFinalReport?: boolean;
  termsAndConditions?: string;

  createdAt?: string;
  updatedAt?: string;

  // ─── Server-derived (present on GET /grants/:id) ───
  disbursedAmount?: number;
  undisbursedAmount?: number;
  remainingAmount?: number;
  burnRatePct?: number;
  indirectCostAmount?: number;
  matchFundingGapAmount?: number;
  baseCurrency?: string;
  amountInBaseCurrency?: number | null;
  exchangeRateUsed?: number | null;
  exchangeRateSource?: 'identity' | 'explicit' | 'cache' | 'unavailable';
}

export interface CreateGrantDto {
  name: string;
  donorId?: string;
  status?: GrantStatus;
  currency?: string;
  amount: number;
  exchangeRate?: number;
  startDate: string;
  endDate: string;
  description?: string;
  parentGrantId?: string;
  subRecipientName?: string;
  fundClassification?: 'restricted' | 'unrestricted';
  indirectCostRate?: number;
  matchFunding?: Partial<GrantMatchFunding>;
  requiresMonthlyReporting?: boolean;
  requiresFinalReport?: boolean;
  linkedProjects?: string[];
}

export interface GrantSummary {
  baseCurrency: string;
  totalGrantAmount: number;
  totalSpent: number;
  totalDisbursed: number;
  remainingBudget: number;
  undisbursedBalance: number;
  activeGrants: number;
  overspentGrants: number;
  /** Currencies with no known rate — excluded from the totals above. */
  unconvertible: Array<{ currency: string; amount: number }>;
}

export interface GrantFinancialRollup {
  grantId: string;
  currency: string;
  award: {
    amount: number; amountSpent: number; remaining: number;
    isOverspent: boolean; overspendAmount: number; indirectCostRate: number;
  };
  budget: {
    allocationCount: number; allocated: number; spent: number;
    committed: number; uncommitted: number; unallocated: number; overAllocated: boolean;
  };
  byCategory: Array<{ category: string; allocated: number; spent: number; committed: number; utilisationPct: number }>;
  burnRate: { spendPct: number; elapsedPct: number; variancePct: number; status: 'ahead' | 'behind' | 'on_track' };
  breachedThresholds: Array<{ allocation: string; category: string; threshold: number }>;
}

export interface GrantAwardTree {
  prime: Grant;
  subAwards: Grant[];
  baseCurrency: string;
  subAwardCount: number;
  committedToSubAwards: number;
  retainedByPrime: number | null;
  overCommitted: boolean;
  unconvertible: Array<{ currency: string; amount: number }>;
}

export interface GrantReportDue {
  grantId: string;
  grantName: string;
  donor?: string;
  nextReportDue: string;
  daysUntilDue: number | null;
  isOverdue: boolean;
  obligations: GrantReportingObligation[];
}

// ─── Donors ───────────────────────────────────────────────────────────────────

export type DonorType = 'bilateral' | 'multilateral' | 'foundation' | 'corporate' | 'individual' | 'government' | 'other';
export type DonorStatus = 'active' | 'prospect' | 'inactive' | 'former';

export interface Donor {
  _id: string;
  organizationId: string;
  name: string;
  shortName?: string;
  type: DonorType;
  status?: DonorStatus;
  country?: string;
  website?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  description?: string;
  preferredReportingFormat?: string;
  reportingCadence?: string;
  requiresDisaggregation?: boolean;
  activeGrants?: number;
  totalFunded?: number;
  complianceConditions?: Array<{ _id?: string; description: string; status?: 'pending' | 'met' | 'waived' | 'overdue'; dueDate?: string; notes?: string }>;
  engagements?: Array<{ _id?: string; type: string; date: string; summary: string; outcome?: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDonorDto {
  name: string;
  shortName?: string;
  type: DonorType;
  status?: DonorStatus;
  country?: string;
  website?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  description?: string;
  reportingCadence?: string;
  requiresDisaggregation?: boolean;
}

export interface DonorProfile {
  donor: Donor;
  grants: Grant[];
  projects: Array<{ _id: string; name: string; status?: string; startDate?: string; endDate?: string; donor?: string; donorId?: string }>;
  budgets: Array<Record<string, any>>;
  summary: {
    totalGrants: number;
    activeGrants: number;
    totalAwarded: number;
    totalSpent: number;
    remaining: number;
  };
}

export interface DonorFinancialsByCurrency {
  currency: string;
  grantCount: number;
  totalAwarded: number;
  totalSpent: number;
  remaining: number;
}

export interface DonorPortfolioSummary {
  totalDonors: number;
  totalGrants: number;
  activeGrants: number;
  isSingleCurrency: boolean;
  // currency/totalAwarded/totalSpent/remaining are only meaningful when
  // isSingleCurrency is true. When the portfolio spans more than one
  // currency, these are 0/null and financialsByCurrency must be used
  // instead — see donors.service.ts#getPortfolioSummary.
  currency: string | null;
  totalAwarded: number;
  totalSpent: number;
  remaining: number;
  financialsByCurrency: DonorFinancialsByCurrency[];
  countByType: Record<string, number>;
  countByStatus: Record<string, number>;
  expiringIn30Days: number;
  overdueReports: number;
  overdueCompliance: number;
}

export interface AddEngagementDto {
  type: string;
  date: string;
  summary: string;
  outcome?: string;
  relatedGrantId?: string;
}

export interface AddComplianceConditionDto {
  description: string;
  status?: 'pending' | 'met' | 'waived' | 'overdue' | string;
  dueDate?: string;
  metDate?: string;
  notes?: string;
}

// ─── Balanced Scorecard ───────────────────────────────────────────────────────

export interface BalancedScorecardObjective {
  _id?: string;
  title: string;
  description?: string;
  weight: number;
  target: number;
  current: number;
  status: 'on_track' | 'at_risk' | 'off_track';
  /** OKRs that deliver this objective; when present, `current` is derived from their progress. */
  linkedOkrIds?: string[];
}

export interface BalancedScorecardPerspective {
  _id?: string;
  perspective: 'financial' | 'customer' | 'internal' | 'learning';
  strategicTheme?: string;
  objectives: BalancedScorecardObjective[];
}

export interface BalancedScorecard {
  _id: string;
  name: string;
  fiscalYear: number;
  description?: string;
  status: 'draft' | 'active' | 'archived';
  perspectives: BalancedScorecardPerspective[];
  createdBy?: { _id: string; name?: string; email?: string } | null;
  lastReviewedBy?: { _id: string; name?: string; email?: string } | null;
  lastReviewDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BSCPerformanceSummary {
  overall: number;
  byPerspective: {
    financial: number;
    customer: number;
    internal: number;
    learning: number;
  };
}

// ─── OKR ──────────────────────────────────────────────────────────────────────

export interface OKRKeyResult {
  _id?: string;
  /** When set, `currentValue` follows this indicator's achieved figure. */
  indicatorId?: string | null;
  title: string;
  description?: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  confidence: number;
  status: 'not_started' | 'in_progress' | 'at_risk' | 'completed';
  notes?: string;
}

export interface OKR {
  _id: string;
  title: string;
  description?: string;
  quarter: 1 | 2 | 3 | 4;
  year: number;
  status: 'draft' | 'active' | 'completed' | 'archived';
  keyResults: OKRKeyResult[];
  ownerUserId?: { _id: string; name?: string; email?: string } | null;
  /** Populated by the API with just enough to label and link each project. */
  linkedProjects?: Array<{ _id: string; name: string; status?: string }>;
  progressPercentage: number;
  reviewedBy?: { _id: string; name?: string; email?: string } | null;
  reviewDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OKRProgress {
  overallProgress: number;
  keyResults: Array<{
    index: number;
    title: string;
    progress: number;
    confidence: number;
    status: string;
  }>;
}

// ─── Framework config ─────────────────────────────────────────────────────────

export interface FrameworkConfig {
  availableFrameworks: Array<'logframe' | 'bsc' | 'okr'>;
  primaryFramework: 'logframe' | 'bsc' | 'okr';
}

export interface StrategicPillar {
  pillar: string;
  description: string;
  initiatives: string[];
  lead?: string;
}

export interface StrategicOverview {
  vision: string;
  mission: string;
  strategicPillars: StrategicPillar[];
  goals?: string[];
  timeframe?: string;
}

// ─── Audit ────────────────────────────────────────────────────────────────────

export type AuditAction =
  | 'CREATE' | 'UPDATE' | 'DELETE'
  | 'APPROVE' | 'REJECT' | 'SUBMIT'
  | 'LOCK' | 'CLOSE' | 'ARCHIVE'
  | 'LOGIN' | 'EXPORT' | 'REVISE'
  | 'project.created' | 'project.updated' | 'project.deleted' | 'project.archived' | 'project.closed' | 'project.duplicated'
  | 'project.milestone.added' | 'project.milestone.updated' | 'project.milestone.removed'
  | 'project.risk.added' | 'project.risk.updated' | 'project.risk.removed'
  | 'project.workplan.added' | 'project.workplan.updated' | 'project.workplan.removed'
  | 'indicator.created' | 'indicator.updated' | 'indicator.deleted' | 'indicator.reordered'
  | 'activity.created' | 'activity.updated' | 'activity.deleted' | 'activity.approved' | 'activity.rejected'
  | 'reporting_period.created' | 'reporting_period.submitted' | 'reporting_period.approved' | 'reporting_period.locked'
  | string;

export interface AuditEvent {
  _id: string;
  organizationId: string;
  userId?: string;
  actorUserId?: string;
  userEmail?: string;
  action: AuditAction;
  entity?: string;
  entityType?: string;
  entityId?: string;
  before?: Record<string, any>;
  after?: Record<string, any>;
  metadata?: Record<string, any>;
  ipAddress?: string;
  reason?: string;
  createdAt: string;
}

// ─── Notifications ────────────────────────────────────────────────────────────

export type NotificationType =
  | 'activity.submitted' | 'activity.approved' | 'activity.rejected'
  | 'project.created' | 'project.updated'
  | 'grant_expiring_soon' | 'grant_report_due'
  | 'budget_threshold_warning' | 'budget_threshold_critical'
  | 'period_due_soon' | 'period_submitted' | 'period_approved'
  | 'team_invite_accepted' | 'indicator_target_missed'
  | string;

export interface AppNotification {
  _id: string;
  userId: string;
  organizationId: string;
  type: NotificationType;
  title: string;
  message: string;
  entityId?: string;
  entityType?: string;
  link?: string;
  isRead: boolean;
  createdAt: string;
}

// ─── Data quality ─────────────────────────────────────────────────────────────

export interface DataQualityIssue {
  severity: 'critical' | 'warning' | 'info';
  entityType: string;
  entityId?: string;
  message: string;
}

export interface DataQualityReport {
  generatedAt: string;
  counts: {
    indicators: number;
    activities: number;
    critical: number;
    warning: number;
    info: number;
  };
  alerts: DataQualityIssue[];
}

// ─── Period targets ───────────────────────────────────────────────────────────

export interface PeriodTarget {
  period: string;
  targetValue: number;
  disaggregation?: Record<string, number>;
  notes?: string;
}

// ─── AI Copilot ───────────────────────────────────────────────────────────────

export type ReportingPeriodStatus = 'open' | 'submitted' | 'approved' | 'locked';

// ─── AI / Copilot ─────────────────────────────────────────────────────────────

export interface CopilotChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface CopilotIndicatorSummary {
  code: string;
  title: string;
  unit: string;
  achieved: number;
  target: number;
  progressPct: number | null;
  hasTarget: boolean;
}

export interface CopilotResponse {
  answer: string;
  context: {
    projects: Array<{ id: string; name: string; status: string; donor?: string; endDate?: string }>;
    beneficiaries: { total: number; active: number; vulnerable: number };
    grants: { count: number; totalAmount: number; totalSpent: number; burnRatePct: number; currency: string };
    indicators: CopilotIndicatorSummary[];
    recentActivities: Array<{ id: string; title: string; status?: string; activityDate: string }>;
    reportingPeriods: Array<{ id: string; name: string; status: ReportingPeriodStatus; startDate: string; endDate: string }>;
  };
}

export interface DraftReportSection {
  title: string;
  executiveSummary: string;
  indicatorPerformance: string;
  activitiesNarrative: string;
  challengesAndLessons: string;
  financialSummary: string | null;
  stakeholderVoice: string | null;
  nextPeriodPlans: string;
  qualityFlags: string[];
}

export interface DraftReportResponse {
  reportingPeriodId: string;
  generatedAt: string;
  style: 'narrative' | 'bullet' | 'executive';
  report: DraftReportSection;
  rawData: {
    activityCount: number;
    resultCount: number;
    totalParticipants: number;
    totalQuantity: number;
    grantCount: number;
    feedbackCount: number;
  };
}

export interface ToCResponse {
  projectId: string;
  generatedAt: string;
  theoryOfChange: string;
}

export interface IndicatorDefinitionResponse {
  generatedAt: string;
  definition: {
    refinedTitle: string;
    definition: string;
    unit: string;
    numerator: string;
    denominator: string;
    dataSources: string;
    frequency: string;
    disaggregation: string;
    baselineMethod: string;
    pitfalls: string;
    [key: string]: string;
  };
}

export interface SuggestedAction {
  priority: 'critical' | 'high' | 'medium' | 'low';
  area: string;
  action: string;
  rationale: string;
}

export interface SuggestActionsResponse {
  generatedAt: string;
  actions: SuggestedAction[];
}

// ─── Create DTOs ──────────────────────────────────────────────────────────────

export interface CreateReportingPeriodDto {
  projectId: string;
  name: string;
  cadence?: string;
  startDate: string;
  endDate: string;
  notes?: string;
  donorRequirements?: string;
  frequency?: 'monthly' | 'quarterly' | 'annual' | string;
  dueDate?: string;

}

export interface CreateProjectDto {
  name: string;
  projectCode?: string;
  description?: string;
  objectives?: string[];
  tags?: string[];
  sector?: string;
  subSectors?: string[];
  status?: string;
  projectPhase?: string;
  donor?: string;
  donorId?: string;
  grantReference?: string;
  totalBudget?: number;
  currency?: string;
  startDate?: string;
  endDate?: string;
  country?: string;
  region?: string;
  district?: string;
  latitude?: number;
  longitude?: number;
  implementationAreas?: string[];
  targetBeneficiaryCount?: number;
  targetDirectBeneficiaries?: number;
  targetIndirectBeneficiaries?: number;
  targetGroups?: string[];
  implementationPartners?: string[];
  projectManagerId?: string;
  projectManagerName?: string;
  meOfficerId?: string;
  meOfficerName?: string;
  sdgGoals?: number[];
  frameworks?: string[];
  reportingFrequency?: string;
  requiresEvidencePerActivity?: boolean;
  requiresDisaggregation?: boolean;
}

export interface CreateIndicatorDto {
  projectId: string;
  parentId?: string;
  level?: string;
  code: string;
  title: string;
  definition?: string;
  rationale?: string;
  unit?: string;
  indicatorType?: string;
  direction?: string;
  cumulative?: boolean;
  baseline?: number;
  baselineSource?: string;
  target: number;
  annualTargets?: AnnualTarget[];
  frequency?: string;
  disaggregation?: string[];
  disaggregationCategories?: DisaggregationCategory[];
  genderMarker?: string;
  isGenderDisaggregated?: boolean;
  isAgeDisaggregated?: boolean;
  dataSource?: string;
  dataCollectionMethod?: string;
  meansOfVerification?: string;
  dataCollectionTool?: string;
  reportingResponsibility?: string;
  verificationFrequency?: string;
  responsiblePerson?: string;
  responsibleUserId?: string;
  assumptions?: string;
  limitations?: string;
  precautionsForDataQuality?: string;
  isCore?: boolean;
  isStandardIndicator?: boolean;
  standardIndicatorCode?: string;
  standardFramework?: string;
  sdgGoals?: number[];
  sdgTargets?: string[];
  sortOrder?: number;
}

export interface CreateActivityDto {
  projectId: string;
  indicatorId?: string;
  title: string;
  description?: string;
  activityDate: string;
  activityType?: string;
  location?: string;
  country?: string;
  region?: string;
  district?: string;
  village?: string;
  site?: string;
  latitude?: number;
  longitude?: number;
  participants?: number;
  quantity?: number;
  participantsMale?: number;
  participantsFemale?: number;
  participantsOther?: number;
  participantsUnder18?: number;
  participantsOver60?: number;
  participantsPwd?: number;
  participantsIdp?: number;
  participantsRefugee?: number;
  disaggregationData?: DisaggregationEntry[];
  cost?: number;
  costCurrency?: string;
  grantId?: string;
  budgetLine?: string;
  evidenceUrl?: string;
  evidenceNotes?: string;
  hasPhotoEvidence?: boolean;
  hasSignatureSheet?: boolean;
  notes?: string;
  challenges?: string;
  recommendations?: string;
  followUpActions?: string;
  partnerId?: string;
  beneficiaryIds?: string[];
  templateId?: string;
  status?: 'draft' | 'submitted';
}

// ─── Documents ────────────────────────────────────────────────────────────────

export interface OrgDocument {
  _id: string;
  organizationId: string;
  projectId?: string;
  createdByUserId?: string;
  title: string;
  description?: string;
  category?: string;
  tags?: string[];
  storageKey?: string;
  fileUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DocumentVersion {
  _id: string;
  organizationId: string;
  documentId: string;
  versionNumber: number;
  releaseNotes?: string;
  storageKey?: string;
  fileUrl?: string;
  createdByUserId?: string;
  createdAt?: string;
}

export interface CreateDocumentDto {
  title: string;
  description?: string;
  projectId?: string;
  category?: string;
  tags?: string[];
  fileUrl?: string;
  storageKey?: string;
}


export interface CreateDocumentVersionDto {
  releaseNotes?: string;
  fileUrl?: string;
  storageKey?: string;
}

// ─── Cloud Storage Integrations ───────────────────────────────────────────────

export type CloudProvider = 'google_drive' | 'dropbox' | 'sharepoint';

export interface CloudStorageConnection {
  _id: string;
  organizationId: string;
  connectedByUserId: string;
  provider: CloudProvider;
  label: string;
  accountMeta: {
    email?: string;
    name?: string;
    accountId?: string;
    [key: string]: unknown;
  };
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CloudFile {
  id: string;
  name: string;
  mimeType?: string;
  size?: number;
  modifiedAt?: string;
  webViewLink?: string;
  iconUrl?: string;
  isFolder: boolean;
  parentId?: string | null;
}

export interface ConnectCloudStorageDto {
  provider: CloudProvider;
  code: string;
  codeVerifier?: string;
  redirectUri: string;
  label?: string;
}

export interface ImportCloudFileDto {
  connectionId: string;
  fileId: string;
  fileName: string;
  fileUrl?: string;
  mimeType?: string;
  projectId?: string;
  category?: string;
}

export interface CloudAuthUrlResult {
  authUrl: string;
  state: string;
}

export type CloudProvidersConfig = Record<CloudProvider, { configured: boolean; label: string }>;

// ─── Beneficiary ──────────────────────────────────────────────────────────────

export interface HouseholdMember {
  name: string;
  relationship?: string;
  sex?: 'male' | 'female' | 'other';
  age?: number;
  hasDisability?: boolean;
  disabilityType?: string;
}

export interface ServiceRecord {
  _id?: string;
  projectId?: string;
  activityId?: string;
  serviceType: string;
  serviceDate: string;
  description?: string;
  quantity?: number;
  unit?: string;
  isExited?: boolean;
}

export interface ServiceRecordDto {
  projectId?: string;
  activityId?: string;
  serviceType: string;
  serviceDate: string;
  description?: string;
  quantity?: number;
  unit?: string;
}

export interface ProgramEnrollment {
  _id?: string;
  projectId: string | { _id: string; name: string };
  enrolledAt: string;
  exitedAt?: string;
  status: 'active' | 'completed' | 'transferred' | 'dropped_out' | 'deceased';
  exitReason?: string;
  notes?: string;
}

export type BeneficiaryRegistrationType = 'individual' | 'household' | 'group' | 'community';
export type BeneficiaryStatus = 'active' | 'inactive' | 'closed' | 'transferred' | 'deceased';
export type BeneficiaryAgeGroup = 'child_under5' | 'child_5_17' | 'youth_18_24' | 'adult_25_59' | 'elderly_60plus';

export interface Beneficiary {
  _id: string;
  organizationId?: string;
  registrationType: BeneficiaryRegistrationType;
  name: string;
  caseId?: string;
  nationalId?: string;
  phoneNumber?: string;
  email?: string;
  // Demographics
  sex?: 'male' | 'female' | 'other' | 'prefer_not_to_say';
  dateOfBirth?: string;
  age?: number;
  ageGroup?: BeneficiaryAgeGroup;
  nationality?: string;
  ethnicity?: string;
  primaryLanguage?: string;
  education?: string;
  // Household
  householdSize: number;
  householdMembers?: HouseholdMember[];
  childrenUnder5?: number;
  childrenUnder18?: number;
  // Vulnerability
  hasDisability: boolean;
  disabilityType?: string;
  isIdp: boolean;
  isRefugee: boolean;
  isFemaleHeadedHousehold: boolean;
  isOrphan: boolean;
  isChronicallyIll: boolean;
  isElderly: boolean;
  vulnerabilityCategories?: string[];
  vulnerabilityScore?: number;
  // Location
  country?: string;
  region?: string;
  district?: string;
  village?: string;
  location?: string;
  geoPoint?: { latitude: number; longitude: number };
  settlementType?: string;
  // Program
  programEnrollments?: ProgramEnrollment[];
  serviceHistory?: ServiceRecord[];
  // Status
  status: BeneficiaryStatus;
  groupType?: string;
  groupSize?: number;
  caseWorker?: string;
  assignedUserId?: string;
  registrationDate?: string;
  lastContactDate?: string;
  // Consent
  consentGiven: boolean;
  consentDate?: string;
  consentMethod?: string;
  // Misc
  notes?: string;
  customFields?: Record<string, unknown>;
  tags?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface BeneficiaryStatistics {
  total: number;
  bySex: Record<string, number>;
  byType: Record<string, number>;
  byStatus: Record<string, number>;
  byAgeGroup: Record<string, number>;
  vulnerable: {
    disabled: number;
    idp: number;
    refugee: number;
    femaleHeaded: number;
    orphan: number;
    chronicallyIll: number;
    elderly: number;
    consentGiven: number;
    totalHouseholdSize: number;
  };
}

export interface CreateBeneficiaryDto {
  registrationType?: string;
  name: string;
  caseId?: string;
  nationalId?: string;
  phoneNumber?: string;
  email?: string;
  sex?: string;
  dateOfBirth?: string;
  age?: number;
  ageGroup?: string;
  nationality?: string;
  ethnicity?: string;
  primaryLanguage?: string;
  education?: string;
  householdSize?: number;
  householdMembers?: HouseholdMember[];
  childrenUnder5?: number;
  childrenUnder18?: number;
  hasDisability?: boolean;
  disabilityType?: string;
  isIdp?: boolean;
  isRefugee?: boolean;
  isFemaleHeadedHousehold?: boolean;
  isOrphan?: boolean;
  isChronicallyIll?: boolean;
  isElderly?: boolean;
  vulnerabilityCategories?: string[];
  vulnerabilityScore?: number;
  country?: string;
  region?: string;
  district?: string;
  village?: string;
  location?: string;
  latitude?: number;
  longitude?: number;
  settlementType?: string;
  programEnrollments?: Array<{ projectId: string; enrolledAt?: string; status?: string; notes?: string }>;
  status?: string;
  groupType?: string;
  groupSize?: number;
  caseWorker?: string;
  registrationDate?: string;
  consentGiven?: boolean;
  consentDate?: string;
  consentMethod?: string;
  notes?: string;
  tags?: string[];
}
// ─── Workflows ────────────────────────────────────────────────────────────────

// Driven by the server registry (GET /workflows/entity-types) — kept as a
// string so new server-side entity types need no frontend model change.
export type WorkflowEntityType = string;

export interface WorkflowEntityTypeInfo {
  key: string;
  label: string;
  hasOutcome: boolean;
}

export type ApprovalAction = 'approve' | 'reject' | 'escalate' | 'recall' | 'comment';

export type WorkflowStatus =
  | 'pending'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'escalated'
  | 'cancelled'
  | 'recalled';

export interface WorkflowStepDefinition {
  order: number;
  name: string;
  description?: string;
  approverRole: string;
  approverUserId?: string;
  escalateAfterHours: number;
  escalateTo?: string;
  requiresComment: boolean;
  isOptional: boolean;
}

export interface ApprovalEvent {
  stepOrder: number;
  stepName: string;
  action: ApprovalAction;
  actorUserId: string;
  actorName: string;
  actorRole: string;
  comment?: string;
  createdAt: string;
  delegatedFrom?: string;
}

export interface WorkflowDefinition {
  _id: string;
  organizationId: string;
  name: string;
  description?: string;
  entityType: WorkflowEntityType;
  steps: WorkflowStepDefinition[];
  isActive: boolean;
  isDefault: boolean;
  createdBy: string;
  lastModifiedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkflowInstance {
  _id: string;
  organizationId: string;
  definitionId: string;
  entityType: WorkflowEntityType;
  entityId: string;
  entityTitle: string;
  initiatedBy: string;
  initiatedByName?: string;
  status: WorkflowStatus;
  currentStep: number;
  totalSteps: number;
  steps: WorkflowStepDefinition[];
  history: ApprovalEvent[];
  escalatedAt?: string;
  escalatedTo?: string;
  escalationReason?: string;
  stepDeadline?: string;
  completedAt?: string;
  rejectionReason?: string;
  approvalNotes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkflowSummary {
  pending: number;
  inReview: number;
  escalated: number;
  approved: number;
  rejected: number;
  overdue: number;
}

// ─── Data Collection / External Integrations ─────────────────────────────────

export type IntegrationPlatform = 'kobo' | 'odk' | 'commcare' | 'ona' | 'webhook' | 'csv' | 'google_sheets';
export type SyncStatus = 'idle' | 'syncing' | 'success' | 'error' | 'disabled';

export interface ExternalIntegration {
  _id: string;
  organizationId: string;
  projectId?: string;
  templateId?: string;
  name: string;
  description?: string;
  dataOwner?: string;
  dataSteward?: string;
  platform: IntegrationPlatform;
  isActive: boolean;
  config: Record<string, unknown>;
  fieldMapping: Record<string, string>;
  indicatorId?: string;
  activityId?: string;
  syncStatus: SyncStatus;
  lastSyncAt?: string;
  lastSyncError?: string;
  totalSynced: number;
  lastBatchCount: number;
  syncIntervalMinutes?: number;
  configVersion?: number;
  configurationHistory?: Array<{ version: number; changedAt: string; changedBy?: string; snapshot: Record<string, unknown> }>;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IntegrationStats {
  total: number;
  active: number;
  totalSynced: number;
  errors: number;
}

export interface SyncResult {
  synced: number;
  skipped: number;
  errors: string[];
}

export interface DataCollectionQuestion {
  key: string;
  label: string;
  description?: string;
  type: 'text' | 'textarea' | 'number' | 'select' | 'radio' | 'checkbox' | 'date' | 'boolean';
  required?: boolean;
  options?: string[];
  validation?: { min?: number; max?: number; pattern?: string; patternMessage?: string };
  conditional?: { dependsOn?: string; operator?: 'equals' | 'not_equals' | 'in' | 'not_in'; value?: unknown };
}

export interface DataCollectionSection {
  title: string;
  description?: string;
  questions: DataCollectionQuestion[];
}
// ─── Enterprise / Scale Features ──────────────────────────────────────────────

export interface ApiKey {
  _id: string;
  organizationId: string;
  name: string;
  keyPrefix: string;
  allowedIps: string[];
  scopes: string[];
  isActive: boolean;
  expiresAt?: string;
  lastUsedAt?: string;
  useCount: number;
  createdAt: string;
}

export interface CreateApiKeyDto {
  name: string;
  allowedIps?: string[];
  scopes?: string[];
  expiresAt?: string;
}

export interface ApiKeyCreatedResponse {
  key: string;  // raw key shown ONCE
  record: ApiKey;
}

export type SsoProtocol = 'saml' | 'oidc';

export interface SsoConfig {
  _id: string;
  organizationId: string;
  protocol: SsoProtocol;
  isEnabled: boolean;
  enforced: boolean;
  samlMetadataUrl?: string;
  samlEntryPoint?: string;
  samlIssuer?: string;
  oidcIssuer?: string;
  oidcClientId?: string;
  oidcDiscoveryUrl?: string;
  attributeMapping: { email: string; firstName?: string; lastName?: string; role?: string };
  allowedDomains: string[];
  defaultRole: string;
  lastTestedAt?: string;
  lastTestResult?: 'success' | 'failed';
}

export interface UpsertSsoConfigDto {
  protocol: SsoProtocol;
  isEnabled?: boolean;
  enforced?: boolean;
  samlMetadataUrl?: string;
  samlMetadataXml?: string;
  samlEntryPoint?: string;
  samlIssuer?: string;
  samlCert?: string;
  oidcIssuer?: string;
  oidcClientId?: string;
  oidcClientSecret?: string;
  oidcDiscoveryUrl?: string;
  attributeMapping?: { email: string; firstName?: string; lastName?: string };
  allowedDomains?: string[];
  defaultRole?: string;
}

export interface BrandingConfig {
  _id: string;
  organizationId: string;
  appName?: string;
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  customDomain?: string;
  customDomainVerified: boolean;
  domainVerificationToken?: string;
  reportFooterText?: string;
  hidePoweredBy: boolean;
  defaultTheme: 'light' | 'dark' | 'system';
  supportEmail?: string;
  supportUrl?: string;
}

export interface UpdateBrandingDto {
  appName?: string;
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  customDomain?: string;
  reportFooterText?: string;
  hidePoweredBy?: boolean;
  defaultTheme?: 'light' | 'dark' | 'system';
  supportEmail?: string;
  supportUrl?: string;
}

export type NetworkMemberRole = 'lead' | 'implementing' | 'observer';
export type InviteStatus = 'pending' | 'accepted' | 'declined' | 'revoked';

export interface NetworkMember {
  organizationId: string;
  organizationName?: string;
  organizationSlug?: string;
  role: NetworkMemberRole;
  status: InviteStatus;
  invitedAt?: string;
  acceptedAt?: string;
  label?: string;
  sharedIndicatorCodes: string[];
}

export interface OrgNetwork {
  _id: string;
  hubOrganizationId: string;
  name: string;
  description?: string;
  members: NetworkMember[];
  isActive: boolean;
  createdAt: string;
}

export interface NetworkRollupIndicator {
  code: string;
  title: string;
  unit?: string;
  totalTarget: number;
  totalAchieved: number;
  progressPct: number;
  byOrg: Array<{
    orgId: string; orgName: string; target: number; achieved: number;
    direction: string; baseline: number | null;
  }>;
}

export interface NetworkGrantSpendByCurrency {
  currency: string;
  grantCount: number;
  totalAwarded: number;
  totalSpent: number;
}

export interface NetworkRollupResult {
  networkId: string;
  networkName: string;
  generatedAt: string;
  memberCount: number;
  indicators: NetworkRollupIndicator[];
  activities: {
    total: number;
    approved: number;
    pending: number;
    totalParticipants: number;
    byOrg: Array<{ orgId: string; orgName: string; count: number; participants: number }>;
  };
  // Expenditure lives on Grant, not Project — see grantSpendByCurrency.
  // isSingleCurrency tells you whether totalAwarded/totalSpent on a single
  // grantSpendByCurrency entry can be read as "the" total; when false,
  // the network's grants span multiple currencies and must be shown
  // separately (there's no FX-rate source in this system to blend them).
  projects: {
    total: number;
    active: number;
    completed: number;
    totalBudget: number;
    isSingleCurrency: boolean;
    grantSpendByCurrency: NetworkGrantSpendByCurrency[];
  };
}

export interface PlanFeatures {
  hasApiAccess: boolean;
  hasSso: boolean;
  hasWhiteLabel: boolean;
  hasMultiOrgAggregation: boolean;
  hasDedicatedSupport: boolean;
  hasAuditLog: boolean;
}
// ─── Scheduled Reports ────────────────────────────────────────────────────────

export type ReportCadence = 'daily' | 'weekly' | 'monthly' | 'quarterly';

export interface ScheduledReport {
  _id: string;
  organizationId: string;
  projectId: string;
  reportingPeriodId?: string;
  name: string;
  recipients: string[];
  cadence: ReportCadence;
  dayOfMonth: number;
  includeCsv: boolean;
  isActive: boolean;
  lastSentAt?: string;
  nextRunAt?: string;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

// ─── Bulk Import ─────────────────────────────────────────────────────────────

export interface ImportResult {
  kind: 'activities' | 'beneficiaries';
  total: number;
  imported: number;
  skipped: number;
  errors: Array<{ row: number; field?: string; message: string }>;
}
// ─── Pagination ──────────────────────────────────────────────────────────────
// Matches api/src/common/types/paginated-results.ts exactly — list endpoints
// that return this envelope (not a bare array) must type their api.service.ts
// method against this, not T[], or callers get a false sense of array safety.
export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
  hasMore: boolean;
}

// ─── Adaptive Management Insights ────────────────────────────────────────────
// Matches api/src/dashboard/dashboard.service.ts `insights()` exactly.
export type InsightSeverity = 'critical' | 'warning' | 'opportunity' | 'info';

export interface Insight {
  type: InsightSeverity;
  category: string;
  title: string;
  message: string;
  action: string;
  metric?: Record<string, number | string>;
  entityId?: string;
  entityType?: string;
}

export interface InsightsReport {
  generatedAt: string;
  totalInsights: number;
  critical: number;
  warning: number;
  opportunity: number;
  info: number;
  insights: Insight[];
}

// ─── ROI / Cost-per-Impact ───────────────────────────────────────────────────
// Matches api/src/dashboard/dashboard.service.ts `roi()` exactly.
export interface IndicatorROI {
  indicatorId: string;
  code: string;
  title: string;
  unit: string;
  level: string;
  target: number;
  achieved: number;
  progressPct: number | null;
  activityCount: number;
  totalCost: number;
  costPerUnit: number | null;
  remainingGap: number | null;
  projectedCostToTarget: number | null;
  efficiency: 'high' | 'medium' | 'low' | 'no_data';
}

export interface GrantFinancialsByCurrency {
  currency: string;
  grantCount: number;
  totalGrantAmount: number;
  totalGrantSpent: number;
  burnRatePct: number;
}

export interface ROIReport {
  generatedAt: string;
  portfolio: {
    grantCount: number;
    isSingleCurrency: boolean;
    // totalGrantAmount/totalGrantSpent/burnRatePct/currency/portfolioCostPerUnit
    // are only meaningful when isSingleCurrency is true — see byCurrency
    // for correct per-currency figures otherwise. See
    // dashboard.service.ts#roi for why: there's no FX-rate source in this
    // system, so grants in different currencies are never blindly summed.
    totalGrantAmount: number;
    totalGrantSpent: number;
    burnRatePct: number;
    currency: string | null;
    byCurrency: GrantFinancialsByCurrency[];
    totalAchievedUnits: number;
    portfolioCostPerUnit: number | null;
  };
  efficiency: { high: number; medium: number; low: number; noData: number };
  indicators: IndicatorROI[];
}

// ─── Unique beneficiary reach ─────────────────────────────────────────────────
// Matches api/src/dashboard/dashboard.service.ts#beneficiaryReach exactly.
export interface BeneficiaryReachReport {
  generatedAt: string;
  cumulativeAttendance: number;
  uniqueBeneficiariesReached: number;
  activityCount: number;
  activitiesWithBeneficiaryLinks: number;
  // % of activities (not people) that have at least one real Beneficiary
  // link — an honest confidence signal, since beneficiaryIds isn't
  // populated by every activity-creation flow. Low coverage means
  // uniqueBeneficiariesReached is an undercount, not a wrong number.
  coveragePct: number;
  bySex: Record<string, number>;
  byAgeGroup: Record<string, number>;
  withDisability: number;
}

// ─── Geo data (maps) ───────────────────────────────────────────────────────────
// Matches api/src/dashboard/dashboard.service.ts#geoData. Beneficiary
// points are deliberately anonymized server-side — never a name, always
// clustered by rounded coordinate — see the backend docstring for why.
export interface GeoDataPoint {
  id: string;
  type: 'activity' | 'beneficiary' | 'partner' | 'project' | 'site' | 'field_event';
  latitude: number;
  longitude: number;
  title: string;
  subtitle?: string;
}

export interface GeoDataReport {
  generatedAt: string;
  points: GeoDataPoint[];
  counts: { activity: number; beneficiary: number; partner: number; project: number };
}

export interface ProjectSiteSummary {
  _id: string;
  name: string;
  siteType?: string;
  status?: string;
  projectId?: string;
  point?: { type: string; coordinates: [number, number] };
}

export interface FieldGeoEventSummary {
  _id: string;
  projectId?: string;
  capturedAt: string;
  point?: { type: string; coordinates: [number, number] };
  accuracyMeters?: number;
  notes?: string;
}

export interface GisOverview {
  organizationId: string;
  totalGeographies: number;
  totalProjectSites: number;
  totalSpatialLayers: number;
  totalFieldGeoEvents: number;
  geographies: Array<{ _id: string; name: string; type?: string; status?: string }>;
  recentSites: ProjectSiteSummary[];
  sites?: ProjectSiteSummary[];
}

export interface SpatialMapLayer {
  _id: string;
  name: string;
  type: string;
  source?: string;
  isActive: boolean;
  geojson?: GeoJsonObject | null;
  raster?: { imageDataUrl: string; bounds: [number, number, number, number] } | null;
  url?: string;
  metadata?: Record<string, unknown>;
}

export interface GisAnalysis {
  layerId: string;
  layerName: string;
  totalSites: number;
  sitesInside: number;
  sitesWithinBuffer: number;
  bufferMeters: number;
  coveragePercent: number;
  byProject: Array<{ projectId: string; count: number }>;
  byArea: Array<{ area: string; count: number }>;
  hotspots: Array<{ cell: string; count: number }>;
  activityTotals?: { geotagged: number; inside: number; outside: number; quantityInside: number; participantsInside: number };
  byIndicator?: Array<{ code?: string; title: string; unit?: string; activities: number; quantity: number; participants: number }>;
  activityHotspots?: Array<{ latitude: number; longitude: number; count: number; quantity: number }>;
  calculatedOffline?: boolean;
}

// ─── Stakeholder Feedback ────────────────────────────────────────────────────
// Matches api/src/stakeholder-feedback/schemas/stakeholder-feedback.schema.ts
export type FeedbackChannel =
  | 'survey' | 'interview' | 'focus_group_discussion' | 'complaint'
  | 'suggestion' | 'sms' | 'social_media' | 'other';

export type FeedbackSentiment = 'very_positive' | 'positive' | 'neutral' | 'negative' | 'very_negative';

export type FeedbackStatus = 'received' | 'reviewed' | 'actioned' | 'closed';

export interface FeedbackMedia {
  url: string;
  type: 'image' | 'video' | 'audio' | 'document';
  caption?: string;
}

export interface FeedbackAction {
  action: string;
  takenAt: string;
  byUserId?: string;
  notes?: string;
}

export interface StakeholderFeedback {
  _id: string;
  organizationId: string;
  projectId?: string;
  indicatorId?: string;
  activityId?: string;
  beneficiaryId?: string;
  collectedByUserId?: string;
  respondentName?: string;
  respondentContact?: string;
  respondentSex?: 'male' | 'female' | 'other' | 'prefer_not_to_say';
  respondentAge?: number;
  respondentLocation?: string;
  isAnonymous: boolean;
  title: string;
  content: string;
  channel: FeedbackChannel;
  sentiment?: FeedbackSentiment;
  sentimentScore?: number;
  thematicTags: string[];
  media: FeedbackMedia[];
  status: FeedbackStatus;
  actionsLog: FeedbackAction[];
  responseNotes?: string;
  consentToPublish: boolean;
  collectedAt?: string;
  aiSummary?: string;
  aiConfidence?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateFeedbackDto {
  projectId?: string;
  indicatorId?: string;
  activityId?: string;
  beneficiaryId?: string;
  title: string;
  content: string;
  channel?: FeedbackChannel;
  sentiment?: FeedbackSentiment;
  sentimentScore?: number;
  thematicTags?: string[];
  respondentName?: string;
  respondentContact?: string;
  respondentSex?: string;
  respondentAge?: number;
  respondentLocation?: string;
  isAnonymous?: boolean;
  consentToPublish?: boolean;
  collectedAt?: string;
  media?: FeedbackMedia[];
}

export interface FeedbackListQuery {
  projectId?: string;
  indicatorId?: string;
  status?: string;
  channel?: string;
  sentiment?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface FeedbackAnalytics {
  totals: {
    total: number;
    avgScore: number | null;
    withEvidence: number;
    withConsent: number;
    actionedPct: number;
  };
  bySentiment: Record<string, { count: number; avgScore: number | null }>;
  byChannel: Array<{ channel: string; count: number }>;
  byStatus: Record<string, number>;
  topThemes: Array<{ theme: string; count: number }>;
  sentimentTrend: Array<{ year: number; month: number; avgScore: number | null; count: number }>;
}
// ─── Exchange rates ───────────────────────────────────────────────────────────

export interface ExchangeRates {
  baseCurrency: string;
  /** Shared market rates: units of each currency per 1 of the base. Null until first fetched. */
  market: { rates: Record<string, number>; fetchedAt: string; source: string; providerName?: string } | null;
  /** This organisation's own rates, which win over the market for it alone. */
  overrides: { rates: Record<string, number>; updatedAt: string } | null;
}

// ─── Outgoing webhooks ────────────────────────────────────────────────────────

export interface OutgoingWebhook {
  _id: string;
  name: string;
  url: string;
  events: string[];
  isActive: boolean;
  projectId?: string;
  lastDeliveryStatus?: 'pending' | 'success' | 'failed';
  lastDeliveredAt?: string;
  failureCount?: number;
  createdAt?: string;
}
