import { type BilingualLabel } from '@/features/identity-access/api/types.ts';

// The WF-01 representations (TASK-041, project-registration.md §4) as the API serialises them: enums in
// SNAKE_CASE_UPPER, ids as strings, dates as ISO 8601, money as R-16 decimal strings.

/** TASK-041 owns DRAFT to ACTIVE; SUSPENDED, COMPLETED and CLOSED are TASK-062's and TASK-063's. */
export type ProjectStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'RETURNED'
  | 'APPROVED_PLANNED'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'COMPLETED'
  | 'CLOSED';

/** ADR-013: who delivers the project. */
export type ParticipationMode = 'ENTITY_MANAGED' | 'AHDA_MANAGED';

/** Free text with its entry language. The API writes the language as `EN`/`AR` and reads it as `en`/`ar`. */
export interface NarrativeText {
  text: string;
  language: string;
}

export interface NarrativeTextRequest {
  text: string;
  language: 'ar' | 'en';
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

/** A row of SCR-025 / SCR-026. */
export interface ProjectSummary {
  /** On a CLOSED project: it ended by being canceled. */
  isCanceled?: boolean;
  id: string;
  /** Null until AHDA approves the registration (ADR-013). */
  formalProjectId: string | null;
  title: NarrativeText;
  /** The English title (4 Dec 2026): a screen in English shows it, else `title`. Each `…En` field works the same way. */
  titleEn?: string | null;
  classificationItemId: string;
  departmentId: string;
  externalEntityId: string | null;
  projectManagerUserId: string | null;
  status: ProjectStatus;
  participationMode: ParticipationMode;
  /** Set only on a project that entered by the legacy intake path (ADR-014, TASK-104). */
  legacyIntakeDate: string | null;
  updatedAt: string;
  /** RPMO's register number before the platform (the 2 Nov 2026 review, R3-3). */
  legacyReference?: string | null;
  strategicPortfolioItemId?: string | null;
  strategicInitiativeItemId?: string | null;
  priorityItemId?: string | null;
  regionItemId?: string | null;
  cityItemId?: string | null;
  /** The import batch that created the project (R3-4). No screen labels the project for it (13 Dec 2026). */
  projectImportBatchId?: string | null;
  declaredPlannedPercent?: number | null;
  declaredActualPercent?: number | null;
  currentObstacle?: NarrativeText | null;
  currentObstacleEn?: string | null;
  /** RPMO's calculated columns, from the declared values and the on-plan thresholds in force. */
  indicators?: ProjectIndicators;
  /** Who answers the project's monthly update for its entity (the 5 Nov 2026 review §2.2). */
  entityContactUserId?: string | null;
}

/** RPMO's on-plan indicator (مؤشر الالتزام بالخطة). */
export type OnPlanStatus = 'ON_TRACK' | 'LATE' | 'STALLED';

/** Why a project is on the Follow-up list, most urgent first. */
export type FollowUpReason = 'STALLED' | 'SUSPENDED' | 'LATE' | 'ACTION_OVERDUE' | 'OPEN_OBSTACLE';

export const FOLLOW_UP_REASONS: FollowUpReason[] = [
  'STALLED',
  'SUSPENDED',
  'LATE',
  'ACTION_OVERDUE',
  'OPEN_OBSTACLE',
];

export interface ProjectIndicators {
  /** Actual minus planned progress, in points; null when it cannot be calculated. */
  gapPoints: number | null;
  onPlan: OnPlanStatus | null;
  daysRemaining: number | null;
  actionDue: 'SCHEDULED' | 'OVERDUE' | null;
  followUpReasons: FollowUpReason[];
  /** Whether the entity keeps to its updates: calculated from on-time answers, overridden by what RPMO recorded. */
  entityUpdates?: EntityUpdateCompliance | null;
  /** The project's one overall figure, by its method (review round 8, point 02); the gap is calculated from it. */
  progress?: ProjectOverallProgress | null;
}

/** Where a project's declared progress came from (R3-3). */
export type DeclaredSource = 'IMPORT' | 'MANUAL' | 'ENTITY_UPDATE' | 'PROGRESS_UPDATE';

/** How a project's overall progress is calculated (review round 8, point 02). */
export type ProgressMethod = 'SCHEDULE' | 'STAGES';

export const PROGRESS_METHODS: readonly ProgressMethod[] = ['STAGES', 'SCHEDULE'];

/** Where the overall figure comes from: the method, or the declared figure while there is none. */
export type ProgressFigureSource = 'SCHEDULE' | 'STAGES' | 'DECLARED';

/** One stage of a stage-method figure: weight, whether it applies, planned % today and % complete. */
export interface ProjectStageFigure {
  stageCode: string;
  name: BilingualLabel;
  weightPercent: number;
  applies: boolean;
  plannedPercent: number | null;
  percentComplete: number | null;
}

/**
 * The project's one overall progress figure, the same on the Overview, the register, the dashboards and the cards. `needsSetup` while there is no method
 * or the stage method has no plan; `methodChangeNeedsReason` once a progress update was approved.
 */
export interface ProjectOverallProgress {
  method: ProgressMethod | null;
  source: ProgressFigureSource | null;
  actualPercent: number | null;
  plannedPercent: number | null;
  asOf: string | null;
  currentStageCode: string | null;
  /** The current stage's name from the stage list in force, whatever the method. */
  currentStageName?: BilingualLabel | null;
  stages: ProjectStageFigure[];
  needsSetup: boolean;
  methodChangeNeedsReason: boolean;
}

export interface EntityUpdateCompliance {
  counted: number;
  onTime: number;
  onTimePercent: number | null;
  calculated: boolean | null;
  effective: boolean | null;
  overridden: boolean;
}

export type FundingSource =
  'STRATEGY_BUDGET_FULL' | 'STRATEGY_BUDGET_PARTIAL' | 'NOT_STRATEGY_BUDGET';

export const FUNDING_SOURCES: FundingSource[] = [
  'STRATEGY_BUDGET_FULL',
  'STRATEGY_BUDGET_PARTIAL',
  'NOT_STRATEGY_BUDGET',
];

/** A project's follow-up as RPMO keeps it (R3-3). Every value is optional: a blank is "not available", never zero. */
export interface ProjectFollowUp {
  currentObstacle: NarrativeText | null;
  currentObstacleEn?: string | null;
  nextAction: NarrativeText | null;
  nextActionEn?: string | null;
  nextActionOwner: string | null;
  nextActionDueDate: string | null;
  declaredPlannedPercent: number | null;
  declaredActualPercent: number | null;
  declaredPlannedSpendPercent: number | null;
  declaredActualSpendPercent: number | null;
  declaredAsOf: string | null;
  declaredSource: DeclaredSource | null;
  entityUpdateCompliant: boolean | null;
}

/** The whole follow-up, as the follow-up command replaces it, with an optional dated note. */
export interface ProjectFollowUpRequest {
  currentObstacle: NarrativeTextRequest | null;
  nextAction: NarrativeTextRequest | null;
  nextActionOwner: string | null;
  nextActionDueDate: string | null;
  declaredPlannedPercent: number | null;
  declaredActualPercent: number | null;
  declaredPlannedSpendPercent: number | null;
  declaredActualSpendPercent: number | null;
  declaredAsOf: string | null;
  entityUpdateCompliant: boolean | null;
  note: NarrativeTextRequest | null;
  /** The English versions (4 Dec 2026), optional. */
  currentObstacleEn: string | null;
  nextActionEn: string | null;
}

export interface ProjectFollowUpNote {
  id: string;
  projectId: string;
  note: NarrativeText;
  recordedAt: string;
  recordedBy: string;
}

/** A row of the Follow-up list (قائمة المتابعة). */
export interface ProjectFollowUpItem {
  projectId: string;
  formalProjectId: string | null;
  legacyReference: string | null;
  title: NarrativeText;
  status: ProjectStatus;
  departmentId: string;
  externalEntityId: string | null;
  followUpOwnerUserId: string | null;
  currentObstacle: NarrativeText | null;
  nextAction: NarrativeText | null;
  nextActionOwner: string | null;
  nextActionDueDate: string | null;
  indicators: ProjectIndicators;
  titleEn?: string | null;
  currentObstacleEn?: string | null;
  nextActionEn?: string | null;
}

/** The project the workspace (SCR-040–043) shows, with the ETag every change sends back. */
export interface ProjectDetail extends ProjectSummary {
  description: NarrativeText | null;
  descriptionEn?: string | null;
  /** The strategic flag of an imported project (the 5 Nov 2026 review §5); null when not recorded. */
  isStrategic?: boolean | null;
  revisionNo: number;
  governanceProfileItemId: string;
  /** Omitted, and named in `maskedFields`, for a caller without FINANCIAL_VIEW_SENSITIVE on the project (D-4); null when none is stated. */
  registrationBudgetSar?: string | null;
  /** The fields withheld from the caller (ADR-010, R-20): omitted from the JSON, shown as restricted. */
  maskedFields: string[];
  plannedStartDate: string | null;
  plannedEndDate: string | null;
  regionItemId: string | null;
  cityItemId: string | null;
  latitude: number | null;
  longitude: number | null;
  activatedAt: string | null;
  /** Set when WF-10 closes the project (TASK-063 D-6); a CLOSED project is terminal and read-only. */
  closedAt: string | null;
  createdAt: string;
  createdBy: string;
  updatedBy: string;
  fundingSource?: FundingSource | null;
  followUpOwnerUserId?: string | null;
  /** Review round 7, item 2: the Project Manager the registration form names; the submission proposes them. */
  proposedProjectManagerUserId?: string | null;
  followUp?: ProjectFollowUp;
}

/** The whole registration (R-5): what SCR-033 creates and SCR-034 / SCR-035 replace. No Formal Project ID. */
export interface ProjectRequest {
  title: NarrativeTextRequest;
  description: NarrativeTextRequest | null;
  classificationItemId: string;
  departmentId: string;
  externalEntityId: string | null;
  participationMode: ParticipationMode;
  governanceProfileItemId: string;
  registrationBudgetSar: string | null;
  plannedStartDate: string | null;
  plannedEndDate: string | null;
  regionItemId: string | null;
  cityItemId: string | null;
  latitude: number | null;
  longitude: number | null;
  strategicPortfolioItemId: string | null;
  strategicInitiativeItemId: string | null;
  priorityItemId: string | null;
  fundingSource: FundingSource | null;
  legacyReference: string | null;
  followUpOwnerUserId: string | null;
  proposedProjectManagerUserId: string | null;
  /** The English title and description (4 Dec 2026), optional. */
  titleEn: string | null;
  descriptionEn: string | null;
}

export interface ProjectQuery {
  sort?: string | undefined;
  /** A set, comma-separated (R-31). */
  status?: string | undefined;
  departmentId?: string | undefined;
  externalEntityId?: string | undefined;
  /** SCR-026 My Projects. */
  projectManagerUserId?: string | undefined;
  q?: string | undefined;
  /** The filter bar's dimensions on the register (R3-1). */
  classificationItemId?: string | undefined;
  strategicPortfolioItemId?: string | undefined;
  strategicInitiativeItemId?: string | undefined;
  priorityItemId?: string | undefined;
  regionItemId?: string | undefined;
  cityItemId?: string | undefined;
  /** A year the planned period touches. */
  period?: string | undefined;
  /** Review round 8, point 01: what the portfolio dashboard counts by. `true` keeps projects past registration only. */
  registered?: string | undefined;
  /** A current stage's code, or NONE for the projects with no current stage. */
  stage?: string | undefined;
  /** ON_TRACK, LATE, STALLED or NOT_MEASURED. */
  onPlan?: string | undefined;
  /** `true` keeps the projects with both a planned and an actual percentage. */
  measured?: string | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
}

/** ADR-015 as published in GOVERNANCE_PROFILE (TASK-034): what a profile asks of a project. */
export interface GovernanceProfileSettings {
  governanceProfileItemId: string;
  assignmentMinBudgetSar: number | null;
  assignmentMinDurationDays: number | null;
  mandatoryFieldCodes: string[];
}

export interface GovernanceProfileResolution {
  versionId: string;
  content: { governanceProfiles: GovernanceProfileSettings[] };
}
