/**
 * Work Schedule and Draft & Publish types (api-spec/02-scheduling-autoroster-publish.md).
 * Auto-roster (§9) and phase 2 Human OS push (§10.4–10.5) are added by plan step 7.
 */
import type { CheckItem, CheckOutcome, CheckResult, OverrideReason, Reason, RosterEnvelope, StationDate, UtcDateTime } from "../common/types";

export type ShiftType = "DAY" | "NIGHT" | "OFF" | "LEAVE" | "TRAINING" | "SPLIT";
export interface ShiftCode {
  code: string;
  name?: string;
  type: ShiftType;
  segments: { start: string; end: string }[];
  dutyMinutes: number;
  netMinutes: number;
}

export type PeriodStatus = "DRAFT" | "IN_REVIEW" | "APPROVED" | "PUBLISHED" | "SUPERSEDED" | "CLOSED";
export type EditMode = "DIRECT" | "REASON_REQUIRED" | "APPROVAL_REQUIRED" | "REQUEST_ONLY" | "NONE";
export type IntegrationPhase = "HUMAN_OS_MASTER" | "PLATFORM_MASTER";
export type GroupBy = "PERSON" | "TEAM" | "SHIFT_PATTERN" | "POSITION";
export type VersionSelector = "WORKING" | "PUBLISHED" | number;
export type Position = "CS" | "MECH";

export interface PersonRef {
  staffId: number;
  shortName: string;
  role?: string;
}

export interface GridFilters {
  positions?: Position[];
  licenseCategories?: ("B1" | "B2")[];
  aircraftTypeCodes?: string[];
  teamIds?: number[];
  workingOnDate?: StationDate;
  text?: string;
  onlyWithIssues?: boolean;
}

// ── Grid (#1) ──────────────────────────────────────────────

export interface GridRequest {
  stationCode: string;
  from: StationDate;
  to: StationDate;
  versionSelector?: VersionSelector;
  groupBy: GroupBy;
  filters: GridFilters;
  include: { checkItems: boolean; coverage: boolean; hours: boolean; actualHours?: boolean };
}

export interface HoursTotals {
  dutyMinutes: number;
  netMinutes: number;
  trainingMinutes: number;
  otMinutes: number;
  maxRolling7d: { dutyMinutes: number; from: StationDate; to: StationDate; limitMinutes: number };
}

export interface TrainingMark {
  kind: "BOOKING" | "IN_STATION";
  bookingId?: number;
  blockId?: number;
  courseCode?: string;
  topic?: string;
  /** null = whole day */
  start: string | null;
  end: string | null;
  status: "PENDING" | "CONFIRMED" | "CANCELLED";
}

export interface GridCell {
  staffId?: number;
  date: StationDate;
  entryId: number | null;
  rowVersion: number;
  shiftCode: string | null;
  patternShiftCode: string | null;
  deviation: "NONE" | "SWAPPED_FROM_PATTERN" | "PERSONAL_EXCEPTION";
  origin: "HUMAN_OS" | "PLATFORM" | "PROPOSED";
  locked: boolean;
  leave: { type?: string; status: "APPROVED" | "PENDING"; source: "HUMAN_OS" } | null;
  trainingBlocks: TrainingMark[];
  rotation: { rotationId: number; toStationCode: string } | null;
  openShiftRequestId: number | null;
  checkSeverity: CheckOutcome;
  checkItems?: CheckItem[];
  changedSincePublished: boolean;
  editable: boolean;
}

export interface GridStaff {
  staffId: number;
  employeeNo: string;
  nameEn?: string;
  shortName: string;
  position: Position;
  licenseCategories: string[];
  typeRatings: string[];
  homeStationCode: string;
  teamId: number | null;
  teamRole: "MENTOR" | "OJT" | "MEMBER";
  mentorStaffId: number | null;
  personalExceptions?: string[];
  qualificationAlerts?: { kind: string; trainingCode: string; validTo: StationDate; status: string }[];
}

export interface PersonRow {
  staff: GridStaff;
  /** Set for people rotated in from another station */
  rotation: { rotationId: number; homeStationCode: string; endDate: StationDate } | null;
  hours: HoursTotals;
  counts: { dayShifts: number; nightShifts: number; splitShifts: number; offDays: number; leaveDays: number; trainingDays: number };
  cells: GridCell[];
}

export interface GridGroup {
  groupKey: string;
  label: string;
  kind: "TEAM" | "SHIFT_PATTERN" | "POSITION" | "ROTATE_IN" | "NO_TEAM" | "ALL";
  pattern?: { rotationPatternId: number; display: string[] };
  memberCount: number;
  countsInHeadcount: boolean;
  rows: PersonRow[];
}

export interface CoverageDayShift {
  date: StationDate;
  shiftCode: string;
  headcount: number;
  minimum: number;
  requirements: { key: string; label: string; required: number; actual: number; status: "OK" | "SHORT" }[];
  status: "OK" | "BELOW_MINIMUM" | "SHORT";
}

export interface GridDay {
  date: StationDate;
  dow: number;
  periodId: number | null;
  versionNo: number | null;
  periodStatus: PeriodStatus | null;
  isFrozen: boolean;
  holiday: { code: string; nameTh: string; nameEn: string } | null;
  leaveBlackout: boolean;
}

export interface GridPeriod {
  periodId: number;
  status: PeriodStatus;
  currentVersion: number;
  publishedVersion: number | null;
  workingVersionUpdatedAt: UtcDateTime;
  workingVersionUpdatedBy: PersonRef;
}

export interface OpenShift {
  requestId: number;
  date: StationDate;
  shiftCode: string;
  requirement: string;
  status: string;
}

export interface RosterGridView {
  stationCode: string;
  timezone: string;
  from: StationDate;
  to: StationDate;
  integrationPhase: IntegrationPhase;
  days: GridDay[];
  periods: GridPeriod[];
  shiftCodes: ShiftCode[];
  groups: GridGroup[];
  openShifts: OpenShift[];
  coverage: CoverageDayShift[];
  kpis: { assignedShiftCount: number; staffCount: number; belowMinimumCount: number; holidays: StationDate[]; qualificationIssueStaffCount: number };
  sync: {
    humanOsLeaveSyncedAt: UtcDateTime | null;
    humanOsShiftCodesSyncedAt: UtcDateTime | null;
    humanOsScheduleSyncedAt: UtcDateTime | null;
    qualificationsSyncedAt: UtcDateTime | null;
    attendanceSyncedAt: UtcDateTime | null;
  };
  ruleSetVersion: string;
  generatedAt: UtcDateTime;
}

// ── Day detail (#2) ────────────────────────────────────────

export interface Suggestion {
  suggestionId: string;
  summary: { code: string; params: { fromStaffId?: number; toStaffId?: number; date?: string; shiftCode?: string } };
  changes: CellChange[];
  checkResult: CheckResult;
}

export interface DayDetail {
  date: StationDate;
  periodId: number | null;
  versionNo: number | null;
  shifts: {
    shiftCode: string;
    segments: { start: string; end: string }[];
    teamIds: number[];
    members: { staffId: number; shortName: string; position: Position; licenseCategories: string[]; typeRatings: string[]; countsInHeadcount: boolean; teamRole: string }[];
    coverage: CoverageDayShift;
  }[];
  absent: {
    staffId?: number;
    shortName?: string;
    reason: "TRAINING" | "LEAVE" | "ROTATE_OUT" | "PATTERN_OFF";
    from?: StationDate;
    to?: StationDate;
    toStationCode?: string;
    teamId?: number;
    staffCount?: number;
  }[];
  flightsLink: { stationCode: string; date: StationDate };
  suggestions: Suggestion[];
}

// ── Cell menu (#3, #4) ─────────────────────────────────────

export interface CellOptions {
  cell: GridCell;
  canEdit: boolean;
  editMode: EditMode;
  shiftOptions: { shiftCode: string; isCurrent: boolean; outcome: CheckOutcome | null; topItems: CheckItem[] }[];
  candidateCount: number;
  historyCount: number;
  ruleSetVersion: string;
}

export interface CellCandidates {
  target: { staffId: number; date: StationDate; shiftCode: string };
  candidates: {
    staffId: number;
    shortName: string;
    currentShiftCode: string;
    fairness: { nightShiftsInPeriod: number; otMinutesInPeriod: number; restBeforeMinutes: number };
    changes: CellChange[];
    checkResult: CheckResult;
  }[];
}

export interface ScheduleViewState {
  stationCode: string;
  groupBy: GroupBy;
  filters: GridFilters;
  range: "WEEK" | "MONTH" | "SUMMARY";
}
export interface ScheduleSavedView {
  viewId: number;
  screen: "ROSTER_GRID" | "ROSTER_SUMMARY";
  name: string;
  isDefault: boolean;
  state: ScheduleViewState;
  rowVersion?: number;
}
export type ScheduleSavedViewInput = Omit<ScheduleSavedView, "viewId">;

// ── Writes (#9–#13) ────────────────────────────────────────

export interface CellChange {
  staffId: number;
  date: StationDate;
  shiftCode: string;
  rowVersion?: number;
}

interface WriteOptions {
  dryRun: boolean;
  expectedVersionNo: number;
  reason?: Reason | null;
  overrideReasons?: OverrideReason[];
  requestApproval?: boolean;
}
export interface CellChangesRequest extends WriteOptions {
  changes: CellChange[];
}
export interface CellChangesResponse {
  dryRun: boolean;
  applied: boolean;
  outcome: CheckOutcome;
  checkResult: CheckResult;
  cells: GridCell[];
  hoursByStaff: { staffId: number; before: HoursTotals; after: HoursTotals }[];
  coverageDelta: { before: CoverageDayShift; after: CoverageDayShift }[];
  affectedStaffIds: number[];
  versionNo: number;
  newVersionCreated: boolean;
  requestId: number | null;
}

export interface CellRef {
  staffId: number;
  date: StationDate;
  rowVersion?: number;
}
export interface SwapRequest extends WriteOptions {
  a: CellRef;
  b: CellRef;
  context?: { daysBefore: number; daysAfter: number };
  applySuggestionId?: string | null;
}
export interface SwapResponse {
  dryRun: boolean;
  applied: boolean;
  preview: { staffId: number; shortName: string; dates: StationDate[]; before: string[]; after: string[] }[];
  checkResult: CheckResult;
  improvements: { ruleCode: string; staffId: number; params: Record<string, number> }[];
  suggestions: Suggestion[];
  canSwapOnly: boolean;
  affectedStaffIds: number[];
  requestId: number | null;
}

export interface CellLocksRequest {
  lock: boolean;
  cells: CellRef[];
  note?: string;
}

export interface ImportOptions {
  dryRun: boolean;
  expectedVersionNo: number;
  warnOverride?: { reasonCode: string; text?: string };
}
export type ImportRowStatus = "OK" | "WARN" | "FORMAT_ERROR" | "UNKNOWN_STAFF" | "OUT_OF_PERIOD" | "LEAVE_MISMATCH" | "RULE_BLOCKED" | "SKIPPED_STAFF_FAILED";
export interface ImportResult {
  importId: number;
  dryRun: boolean;
  totals: { rows: number; saved: number; passed: number; warned: number; failed: number; staffPassed: number; staffFailed: number };
  byStaff: { staffId: number; employeeNo: string; status: "PASSED" | "WARNED" | "FAILED"; checkResult: CheckResult }[];
  rows: { line: number; employeeNo: string; date: string; code: string; status: ImportRowStatus; ruleCodes: string[] }[];
  versionNo: number;
}

export interface ChangeLogRequest {
  staffId?: number;
  date?: StationDate;
  afterPublishOnly?: boolean;
  page?: number;
  perPage?: number;
}
export interface ChangeLogItem {
  changeId: number;
  at: UtcDateTime;
  actor: PersonRef;
  versionNo: number;
  staffId: number;
  shortName?: string;
  date: StationDate;
  before: string;
  after: string;
  channel: "CELL_EDIT" | "SWAP" | "IMPORT" | "AUTO_ROSTER" | "REQUEST_APPROVED" | "HUMAN_OS_PULL" | "DE_ONSITE";
  reason: Reason | null;
  ack?: { status: AckStatus; at: UtcDateTime | null } | null;
}

// ── Training and rotation (#14–#23) ────────────────────────

export interface TrainingBooking {
  bookingId: number;
  staffId: number;
  stationCode: string;
  courseCode: string;
  dates: StationDate[];
  start: string | null;
  end: string | null;
  status: "PENDING" | "CONFIRMED" | "CANCELLED";
  rowVersion: number;
}
export interface TrainingBookingRequest {
  dryRun: boolean;
  staffId: number;
  stationCode: string;
  courseCode: string;
  dates: StationDate[];
  start: string | null;
  end: string | null;
  reason?: Reason | null;
  overrideReasons?: OverrideReason[];
}
export interface TrainingBlock {
  blockId: number;
  staffIds: number[];
  stationCode: string;
  topic: string;
  date: StationDate;
  start: string;
  end: string;
  rowVersion: number;
}
export interface TrainingBlockRequest extends Omit<TrainingBlock, "blockId" | "rowVersion"> {
  dryRun: boolean;
  reason?: Reason | null;
  overrideReasons?: OverrideReason[];
}
export interface TrainingWriteResponse {
  checkResult: CheckResult;
  cells: GridCell[];
}

export interface Rotation {
  rotationId: number;
  staffId: number;
  shortName?: string;
  homeStationCode: string;
  toStationCode: string;
  startDate: StationDate;
  endDate: StationDate;
  status: "PLANNED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  rowVersion: number;
}
export interface RotationSearch {
  stationCode: string;
  direction: "IN" | "OUT" | "BOTH";
  activeOn?: StationDate;
}
export interface RotationRequest {
  dryRun: boolean;
  staffId: number;
  toStationCode: string;
  startDate: StationDate;
  endDate: StationDate;
  reason?: Reason | null;
  overrideReasons?: OverrideReason[];
}
export interface RotationResponse {
  rotation: Rotation;
  home: { stationCode: string; cellsToClear: { date: StationDate; shiftCode: string }[]; coverageDelta: CoverageDayShift[] };
  target: { stationCode: string; qualificationCheck: CheckResult };
  checkResult: CheckResult;
}

// ── Summary, export (#24–#28) ──────────────────────────────

export interface SummaryRequest {
  stationCode: string;
  range: { mode: "MONTH" | "ROLLING_7D" | "CUSTOM"; from: StationDate; to: StationDate };
  versionSelector?: VersionSelector;
  groupBy: GroupBy;
  filters: GridFilters;
  hours: "PLAN" | "ACTUAL" | "PLAN_AND_ACTUAL";
}
export interface SummaryRow {
  staff?: { staffId: number; shortName: string; position: Position; teamId: number | null; teamRole: string };
  workDays: number;
  offDays: number;
  publicHolidayWorkDays: number;
  shiftCounts: Record<string, number>;
  nightShifts: number;
  leaveDays: number;
  trainingDays: number;
  maxConsecutiveNights: number;
  minRestMinutes: number | null;
  plannedDutyMinutes: number;
  actualDutyMinutes: number | null;
  netMinutes: number;
  otMinutes: number;
  maxRolling7d: { dutyMinutes: number; from: StationDate; to: StationDate } | null;
  nightVsTeamAvg: number | null;
  ruleViolationCount: number;
  notes: { code: string; params?: Record<string, string> }[];
  highlight: boolean;
}
export interface RosterSummary {
  range: { from: StationDate; to: StationDate };
  periodClosed: boolean;
  actualsUntil: StationDate | null;
  attendanceSyncedAt: UtcDateTime | null;
  kpis: {
    plannedDutyMinutes: number;
    actualDutyMinutes: number | null;
    netMinutes: number;
    staffCount: number;
    otMinutes: number;
    otTop: { staffId: number; otMinutes: number } | null;
    nightShiftsPerPerson: { avg: number; max: number; min: number };
    publicHolidayWork: { personDays: number; dates: StationDate[] };
    ruleViolations: { staffCount: number; ruleCodes: string[] };
  };
  groups: { groupKey: string; label: string; memberCount: number; subtotal: SummaryRow; rows: SummaryRow[] }[];
  definitions: { otBasis: string; rolling7dLimitMinutes: number; minRestLimitMinutes: number };
  ruleSetVersion: string;
}

export type ExportType = "ROSTER" | "PERSON_SUMMARY" | "HR_DATA";
export interface ExportRequest {
  type: ExportType;
  format: "XLSX" | "PDF" | "CSV";
  pdf?: { paper: "A4" | "A3"; orientation: "LANDSCAPE" };
  stationCode: string;
  from: StationDate;
  to: StationDate;
  teamIds: number[];
  positions: Position[];
  hours: "PLAN" | "ACTUAL" | "PLAN_AND_ACTUAL";
  groupBy: GroupBy;
  versionSelector: VersionSelector;
  language: "th" | "en";
}
export interface ExportJob {
  exportId: number;
  status: "QUEUED" | "RUNNING" | "READY" | "FAILED" | "EXPIRED";
  fileName?: string;
  downloadUrl?: string;
  warnings?: string[];
}
export interface CalendarFeed {
  feedUrl: string;
  createdAt?: UtcDateTime;
  lastFetchedAt?: UtcDateTime | null;
}

// ── Draft & Publish (#40–#58) ──────────────────────────────

export interface RosterPeriod {
  periodId: number;
  stationCode: string;
  startDate: StationDate;
  endDate: StationDate;
  status: PeriodStatus;
  currentVersion: number;
  publishedVersion: number | null;
  freezeFrom?: StationDate;
}
export interface VersionMetrics {
  crsCoveragePct: number;
  crsShortMinutes: number;
  otMinutesTotal: number;
  nightSpread: { max: number; min: number; diff: number };
  hardRuleViolations: number;
  warnCount: number;
  ruleSetVersion: string;
}
export interface RosterVersion {
  periodId: number;
  versionNo: number;
  origin: "TEAM_PATTERN" | "HUMAN_OS_PULL" | "AUTO_ROSTER" | "MANUAL" | "IMPORT" | "RESTORE" | "POST_PUBLISH_EDIT" | "COPY";
  restoredFromVersion?: number;
  status: "WORKING" | "FROZEN";
  manualEditCount: number;
  note?: string;
  metrics: VersionMetrics;
  isPublished: boolean;
  publishedAt?: UtcDateTime;
  createdAt: UtcDateTime;
  createdBy: PersonRef | null;
}
export interface PeriodSearchRequest {
  stationCodes: string[];
  month?: string;
  statuses?: string[];
  includeNotStarted: boolean;
}
export interface PeriodListItem {
  periodId: number | null;
  stationCode: string;
  startDate: StationDate;
  endDate: StationDate;
  status: PeriodStatus | "NOT_STARTED";
  currentVersion?: number;
  publishedVersion?: number | null;
  plannedPublishDate?: StationDate;
  hardRuleViolations?: number;
  submittedAt?: UtcDateTime | null;
  postPublishEditCount?: number;
  ack?: { acknowledged: number; total: number } | null;
}
export interface PeriodSearchResult {
  counts: Record<string, number>;
  items: PeriodListItem[];
  humanOsSyncedAt: UtcDateTime | null;
}
export interface CreatePeriodRequest {
  stationCode: string;
  startDate: StationDate;
  endDate: StationDate;
  initialSource: "TEAM_PATTERN" | "HUMAN_OS_PULL" | "COPY_PREVIOUS";
}
export interface PeriodPermissions {
  canEdit: boolean;
  editMode: EditMode;
  canSubmit: boolean;
  canApprove: boolean;
  canPublish: boolean;
  canExportHr: boolean;
  canRemind: boolean;
}
export interface PeriodDetail {
  period: RosterPeriod;
  milestones: { draftFrom: StationDate; draftTo: StationDate; submitBy: StationDate; publishBy: StationDate; ackBy: StationDate; freezeFrom: StationDate; freezeTo: StationDate };
  integrationPhase: IntegrationPhase;
  workingVersion: RosterVersion;
  submittedBy: PersonRef | null;
  approvedBy: PersonRef | null;
  rejectedReason: Reason | null;
  myPermissions: PeriodPermissions;
  pendingChangeRequestCount: number;
}
export interface VersionCompare {
  base: number;
  target: number;
  changedCellCount: number;
  affectedStaffCount: number;
  bySource: Record<string, number>;
  metrics: { base: VersionMetrics; target: VersionMetrics };
  manualEdits: { staffId: number; date: StationDate; before: string; after: string; note?: string }[];
  cells?: { staffId: number; shortName?: string; date: StationDate; before: string; after: string; source: string }[];
}
export interface NewVersionRequest {
  action: "SNAPSHOT" | "RESTORE";
  fromVersion?: number;
  expectedVersionNo: number;
  note?: string;
}
export interface ChecklistItem {
  code: string;
  level: "GREEN" | "ORANGE" | "RED";
  params: Record<string, string | number>;
  requiresReason?: boolean;
}
export interface PublishChecklist {
  versionNo: number;
  checkedAt: UtcDateTime;
  ruleSetVersion: string;
  canSubmit: boolean;
  items: ChecklistItem[];
  previousPeriodComparison: {
    previousPeriodId: number;
    metrics: { previous: VersionMetrics; current: VersionMetrics };
  } | null;
}
export interface SubmitRequest {
  versionNo: number;
  expectedVersionNo: number;
  orangeReasons: { code: string; reasonCode: string; text?: string }[];
  note?: string;
}
export interface PublishResponse {
  period: RosterPeriod;
  notifiedStaffCount: number;
  humanOs: { phase: number; proposalCount?: number; proposalsSent?: boolean };
}
export type AckStatus = "NOT_REQUIRED" | "PENDING" | "VIEWED" | "ACKNOWLEDGED" | "PROBLEM_REPORTED";
export interface AckSearchResult {
  summary: { total: number; acknowledged: number; pending: number; problemReported: number };
  items: { staffId: number; shortName: string; versionNo: number; status: AckStatus; notifiedAt: UtcDateTime | null; viewedAt: UtcDateTime | null; remindCount: number; problemText?: string }[];
}
export interface HumanOsProposals {
  items: { proposalId: number; staffId: number; shortName?: string; employeeNo: string; date: StationDate; humanOsShiftCode: string; proposedShiftCode: string; status: string }[];
  summary: { open: number; sent: number; applied: number };
}
export interface HumanOsPullResult {
  versionNo: number;
  changedFromHumanOs: number;
  proposalsStillOpen: number;
  proposalsApplied: number;
  syncedAt: UtcDateTime;
}
export interface ShiftEditSummary {
  stationCode: string;
  date: StationDate;
  shiftCode: string;
  dutyEngineer: PersonRef | null;
  rosterChanges: ChangeLogItem[];
  requestsCreated: { requestId: number; type: string; status: string }[];
  unacknowledged: { staffId: number; shortName?: string; changeId: number }[];
  counts: { cellChanges: number; swaps: number; callouts: number; extensions: number };
}

export type ChangeLogEnvelope = RosterEnvelope<ChangeLogItem[]>;
