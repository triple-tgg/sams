/** Manpower planning models (api-spec/05 §4). Months are "YYYY-MM". The server calculates every number; there is no money. */
import type { CheckResult, OverrideReason, Reason, RosterRole } from "../common/types";

export type Position = "CS" | "MECH";
export type PositionFilter = "TOTAL" | Position;
export type GapStatus = "OK" | "TIGHT" | "SHORT" | "SEVERE";
export type Params = Record<string, string | number>;
/** Server code with its numbers; the screen writes the sentence */
export interface CodeText {
  code: string;
  params?: Params;
}

// ── Plans ──────────────────────────────────────────────────

export type PlanStatus = "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "SUPERSEDED";
export type PlanAction = "EDIT" | "SUBMIT" | "APPROVE" | "REJECT" | "RECALCULATE" | "NEW_DRAFT";
export interface ManpowerPlan {
  planId: number;
  planYear: number;
  horizonFrom: string;
  horizonTo: string;
  version: number;
  status: PlanStatus;
  calculatedAt?: string;
  calcStatus: "UP_TO_DATE" | "STALE" | "CALCULATING" | "FAILED";
  rejectReason?: string;
  /** What the signed-in user may do, from role × station and the plan's status */
  allowedActions: PlanAction[];
  rowVersion: number;
}

// ── Summary (21) ───────────────────────────────────────────

export interface SummaryCard {
  position: Position;
  required: number;
  available: number;
  gap: number;
  status: GapStatus;
  derivation: {
    positionsPerDay: number;
    positionsByShift: { shiftCode: string; positions: number }[];
    daysPerWeek: number;
    shiftsPerPersonPerWeek: number;
    rosterStaff: number;
    allowancePct: number;
    requiredRaw: number;
  };
}
export interface StationGap {
  stationCode: string;
  required: number;
  available: number;
  gap: number;
  status: GapStatus;
}
export interface PlanSummary {
  cards: SummaryCard[];
  csAsMech: { month: string; hours: number; fteEquivalent: number } | null;
  gapSeries: { month: string; csGap: number; mechGap: number; events: CodeText[] }[];
  capabilityShortages: { aircraftTypeCode: string; engineCode: string | null; category: "B1" | "B2"; requiredMin: number; capable: number; gap: number }[];
  allStations: StationGap[];
  orgTotal: { required: number; available: number; gap: number; shortageType: "ORG_WIDE" | "STATION_ONLY" | null };
}
export interface HourlyDemand {
  hours: { hour: number; requiredPeak: number; shiftCapacity: number; shiftCode: string; exceeds: boolean }[];
  exceedWindows: { from: string; to: string; requiredPeak: number; shiftCapacity: number; shiftCode: string }[];
}
export interface GapAction {
  actionCode: string;
  position?: Position;
  effect?: { cs?: number; mech?: number };
  params?: Params;
  staff?: { staffId: number; shortName: string; detail: string }[];
  pendingWith?: string;
  scenarioTemplate?: string;
}

// ── Trend (21b) ────────────────────────────────────────────

export type CountMode = "CURRENT_AND_DISCUSSING" | "CURRENT_ONLY";
export type Compare = "PREV_MONTH" | "PREV_YEAR" | "AVG_3M";
export const TREND_METRICS = ["flights", "flightsPerDay", "cs", "mech", "flightsPerCs", "flightsPerMech"] as const;
export type TrendMetric = (typeof TREND_METRICS)[number];
export interface TrendChange {
  prevMonthPct: number | null;
  prevYearPct: number | null;
  avg3mPct: number | null;
}
export interface TrendMonth {
  month: string;
  flights: { current: number; discussing: number; total: number; source: "AOG" | "PRODUCTION_PLAN" };
  flightsPerDay: number;
  cs: { value: number; isEstimated: boolean };
  mech: { value: number; isEstimated: boolean };
  flightsPerCs: number;
  flightsPerMech: number;
  required: { cs: number; mech: number };
  plannedActions: { hire: number; typeCourse: number; rotateNet: number };
  change: Record<TrendMetric, TrendChange>;
}
export interface Trend {
  productionPlan: { versionId: number; effectiveLabel: string } | null;
  highlightPct: number;
  months: TrendMonth[];
  yearTotal: { flights: number; prevYearFlights: number; changePct: number };
  insights: (CodeText & { linkMonth?: string })[];
}
export interface TrendCustomer {
  airlineCode: string;
  airlineName: string;
  airlineStatus: string;
  aircraftTypeCodes: string[];
  startMonth: string | null;
  flightsInRange: number;
  changeCode: string;
  counted: boolean;
}

// ── Production Plan (21c) ──────────────────────────────────

export interface ImportCheck {
  code: string;
  severity: "PASS" | "WARN" | "ERROR";
  params?: Params;
}
export interface PlanDiff {
  kind: "NEW_CUSTOMER" | "STATUS_CHANGE" | "VOLUME_CHANGE" | "REMOVED" | "DATE_CHANGE";
  airlineCode: string;
  airlineName: string;
  stationCode: string;
  fromStatus?: string;
  toStatus?: string;
  aircraftTypeCode?: string;
  monthFrom: string;
  before?: number;
  after?: number;
  unit: "FLIGHTS_PER_MONTH" | "FLIGHTS_PER_YEAR";
  deltaFlights: number;
  aogMismatch?: boolean;
}
export interface AogComparison {
  airlineCode: string;
  stationCode: string;
  month: string;
  planFlights: number;
  aogFlights: number;
  diffPct: number;
  exceedsThreshold: boolean;
}
export interface PlanImport {
  importId: number;
  status: "UPLOADED" | "VALIDATING" | "VALIDATED" | "INVALID" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
  fileName: string;
  rowCount: number;
  stationCodes: string[];
  effectiveLabel: string;
  baseVersion: { versionId: number; effectiveLabel: string } | null;
  validation: ImportCheck[];
  canConfirm: boolean;
  diff: PlanDiff[];
  aogComparison: AogComparison[];
  aogThresholdPct: number;
  impact: { stationCode: string; position: Position; month: string; aircraftTypeCode?: string; category?: string; delta: number }[];
}
export interface PlanRow {
  rowNo: number;
  airlineCode: string;
  airlineName: string;
  stationCode: string;
  aircraftTypeCode?: string;
  airlineStatus: string;
  month: string;
  flights: number;
}
export interface PlanFileVersion {
  versionId: number;
  effectiveLabel: string;
  fileName: string;
  rowCount: number;
  status: "ACTIVE" | "SUPERSEDED";
  importedByName: string;
  importedAt: string;
  note?: string;
  changeSummary: { newCustomers: number; statusChanges: number; volumeChanges: number; removed: number };
}
export interface PlanFileDetail extends PlanFileVersion {
  diff: PlanDiff[];
}
export interface PlanFileStatus {
  activeVersion: { versionId: number; effectiveLabel: string; importedAt: string } | null;
  daysSinceLastImport: number | null;
  staleThresholdDays: number;
  isStale: boolean;
  aogMismatchCount: number;
  /** An import of the user that was not confirmed or cancelled */
  unfinishedImportId?: number | null;
  canImport: boolean;
}
export interface FileLink {
  fileUrl: string;
  fileName: string;
}

// ── Scenarios (21a) ────────────────────────────────────────

export type ScenarioStatus = "DRAFT" | "SAVED" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "APPLIED" | "REVIEW_DUE" | "ARCHIVED";
export type ScenarioAction = "EDIT" | "EVALUATE" | "DECIDE" | "APPROVE" | "REJECT" | "APPLY" | "DELETE" | "ARCHIVE" | "EXPORT";
export const OPTION_KINDS = ["KEEP_PLUS_OT", "SHIFT_PATTERN", "SHIFT_TIME_CHANGE", "SPLIT_SHIFT", "HEADCOUNT", "COMBINED"] as const;
export type OptionKind = (typeof OPTION_KINDS)[number];
export interface OptionShift {
  code: string;
  type: "DAY" | "NIGHT" | "SPLIT";
  segments: { start: string; end: string }[];
}
export interface OptionResult {
  required: { cs: number; mech: number };
  deltaFromCurrent: { cs: number; mech: number; total: number };
  flightsOutsideShiftPerWeek: number;
  otHoursPerMonth: number;
  fatigueNearMissPerMonth: number;
  fatigueOutcome: "PASS" | "WARN" | "BLOCK";
  coveragePct: number;
  splitShiftGapMin?: number;
  earliestStart: string;
  insightCodes: CodeText[];
}
export interface OptionWrite {
  title: string;
  kind: OptionKind;
  shifts: OptionShift[];
  extraHeadcount: { cs: number; mech: number };
  /** COMBINED: the options to use one after the other */
  phases?: { fromMonth: string; optionId: number }[];
}
export interface ScenarioOption extends OptionWrite {
  optionId: number;
  label: string;
  result?: OptionResult;
}
export const REVIEW_METRICS = ["FLIGHTS_OUTSIDE_SHIFT_PER_WEEK", "OT_HOURS_PER_MONTH", "FATIGUE_NEAR_MISS_PER_MONTH", "GAP_HEADCOUNT", "FLIGHTS_PER_MONTH"] as const;
export interface ReviewCondition {
  metric: (typeof REVIEW_METRICS)[number];
  stationCode: string;
  operator: "GT" | "GTE" | "LT";
  threshold: number;
  consecutiveMonths?: number;
  lastValue?: number;
  triggeredAt?: string | null;
}
export interface ScenarioDecision {
  optionId: number;
  followsRecommendation: boolean;
  reason?: Reason | null;
  proposerName: string;
  approverRole: RosterRole;
  approverName?: string;
  rejectReason?: string;
  reviewConditions: ReviewCondition[];
  reviewDate?: string | null;
}
export const TRIGGER_KINDS = ["DEMAND_CHANGE", "SHIFT_PATTERN", "ALLOWANCE", "NEW_CUSTOMER", "SEASONAL", "CUSTOM"] as const;
export interface ScenarioTrigger {
  kind: (typeof TRIGGER_KINDS)[number];
  demandDelta?: { flightsPerWeek?: number; timeWindow?: { from: string; to: string } };
  sourceText?: string;
}
export interface ScenarioWrite {
  title: string;
  stationCodes: string[];
  periodFrom: string;
  periodTo?: string | null;
  trigger: ScenarioTrigger;
  seedOptions?: boolean;
  rowVersion?: number;
}
export interface Scenario extends Omit<ScenarioWrite, "seedOptions"> {
  scenarioId: number;
  options: ScenarioOption[];
  recommendedOptionId: number | null;
  evaluation: { status: "NONE" | "RUNNING" | "DONE" | "FAILED"; evaluatedAt?: string };
  decision: ScenarioDecision | null;
  status: ScenarioStatus;
  appliedToPlanVersion?: number | null;
  allowedActions: ScenarioAction[];
  rowVersion: number;
}
export interface ScenarioDecide {
  optionId: number;
  reason?: Reason;
  reviewConditions: ReviewCondition[];
  reviewDate: string | null;
  rowVersion: number;
}
export interface ScenarioTimeline {
  groundAircraft: { hour: number; count: number; newFlights: number }[];
  options: { optionId: number; label: string; bands: { start: string; end: string; kind: "SHIFT" | "OT_CALLOUT"; shiftCode?: string }[] }[];
}

// ── Workforce plan (22B, 22) ───────────────────────────────

export interface FigureCell {
  month: string;
  available: number;
  required: number;
  gap: number;
  status: GapStatus;
  isForecast?: boolean;
  hasNamedNotes: boolean;
  hasPendingTransfer?: boolean;
  riskTags?: string[];
}
export type LineRowKind = "HIRE" | "TYPE_COURSE" | "ROTATE_IN" | "ROTATE_OUT" | "TRANSFER";
export interface LineRow {
  position: Position;
  kind: LineRowKind;
  editable: boolean;
  cells: { month: string; value: number; counterpartStationCode?: string; transferStatus?: TransferStatus; locked?: boolean; lineIds: number[] }[];
}
export interface PlanOverview {
  months: string[];
  stations: { stationCode: string; homeHeadcount: number; rows: { position: PositionFilter; cells: FigureCell[] }[]; lineRows: LineRow[] }[];
  orgTotal: { rows: { position: PositionFilter; cells: FigureCell[] }[] };
}
export type PlanRange = "NEXT_12M" | "YEAR" | "MULTI_YEAR";
export interface StationPlan {
  stationCode: string;
  kpis: {
    peakRequired: { value: number; month: string };
    worstGapNoAction: { value: number; month: string };
    monthsShortAfterPlan: { count: number; months: string[] };
    plannedAdditions: { total: number; hire: number; typeCourse: number };
  };
  months: string[];
  rows: {
    required: { month: string; value: number; isForecast: boolean }[];
    knownChange: { month: string; value: number; items: CodeText[] }[];
    availableNoAction: { month: string; value: number }[];
    gapBeforeAction: { month: string; value: number }[];
    gapAfterPlan: { month: string; value: number; status: GapStatus }[];
  };
  lineRows: LineRow[];
  totals: { requiredMax: number; knownChangeNet: number; availableEnd: number; gapWorst: number; hire: number; typeCourse: number; rotateInPersonMonths: number; rotateOutPersonMonths: number; transferNet: number; monthsShortAfterPlan: number };
  shortageReason: "ORG_WIDE_SHORTAGE" | "STATION_ONLY" | null;
}
export type LineKind = "HIRE" | "TYPE_COURSE" | "ROTATE" | "TRANSFER";
export interface Assignee {
  assigneeId: number;
  staffId?: number | null;
  name: string;
  employeeNo?: string;
  expectedStartDate?: string | null;
  detail?: string;
}
export interface PlanLine {
  lineId: number;
  stationCode: string;
  position: Position;
  kind: LineKind;
  quantity: number;
  startMonth: string;
  endMonth?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  fromStationCode?: string | null;
  toStationCode?: string | null;
  aircraftTypeCode?: string | null;
  licenseCategory?: "B1" | "B2" | null;
  status: "PLANNED" | "CONFIRMED" | "PENDING_APPROVAL" | "LOCKED" | "CANCELLED";
  transferId?: number | null;
  locked: boolean;
  assignees: Assignee[];
  notes: { noteId: number; text: string; authorName: string; isMine: boolean; createdAt: string }[];
  dependencies: CodeText[];
  /** Months before the picked one that still matter there */
  relation?: "RELATED_PRIOR_MONTH";
  canEdit: boolean;
  canName: boolean;
  rowVersion: number;
}
export interface CellDetail {
  stationCode: string;
  position: Position;
  month: string;
  figure: FigureCell;
  lines: PlanLine[];
  canAdd: boolean;
  canNote: boolean;
}
export interface LineWrite {
  stationCode?: string;
  position: Position;
  kind: "HIRE" | "TYPE_COURSE" | "ROTATE";
  quantity: number;
  startMonth?: string;
  startDate?: string;
  endDate?: string;
  fromStationCode?: string;
  toStationCode?: string;
  aircraftTypeCode?: string | null;
  licenseCategory?: "B1" | "B2" | null;
  staffId?: number | null;
  suggestionId?: string;
  overrideReasons?: OverrideReason[];
  rowVersion?: number;
  dryRun?: boolean;
}
export interface LineResult {
  line: PlanLine;
  figuresAffected: (FigureCell & { stationCode: string; position: Position })[];
  checkResult: CheckResult;
}
export interface LeadTimeItem {
  lineId: number;
  action: "HIRE" | "TYPE_COURSE";
  quantity: number;
  position: Position;
  steps: { key: string; months?: number; weeks?: number; owner: string }[];
  totalMonths: number;
  readyMonth: string;
  mustStartBy: string;
  alert: "NONE" | "DUE_SOON" | "OVERDUE";
}
export interface RotateSuggestion {
  suggestionId: string;
  fromStationCode?: string;
  months: string[];
  quantity?: number;
  status: "NEW" | "IN_PLAN" | "NOT_POSSIBLE";
  reasonCodes: CodeText[];
}

// ── Permanent transfers (22B) ──────────────────────────────

export type TransferStatus = "PLANNED" | "PENDING_APPROVAL" | "APPROVED" | "HR_ORDERED" | "EFFECTIVE" | "REJECTED" | "CANCELLED";
export type TransferAction = "EDIT" | "SUBMIT" | "CANCEL" | "APPROVE" | "REJECT" | "HR_ORDER" | "REVOKE_ORDER";
export interface StaffTransfer {
  transferId: number;
  staffId: number;
  employeeNo: string;
  name: string;
  position: Position;
  licenseSummary: string;
  fromStationCode: string;
  toStationCode: string;
  effectiveDate: string;
  planId: number;
  status: TransferStatus;
  approvals: { role: "LM_MANAGER" | "HR"; decision: "PENDING" | "APPROVED" | "REJECTED"; byName?: string; at?: string; reason?: string }[];
  hrOrder?: { orderNo: string; orderDate: string; effectiveDate: string } | null;
  humanOsSync?: { matchesOrder: boolean } | null;
  readiness: CheckResult;
  impact: { stationCode: string; position: Position; month: string; gapBefore: number; gapAfter: number }[];
  reasonText?: string;
  locked: boolean;
  allowedActions: TransferAction[];
  /** Roles the user may approve or reject as */
  approveAs: ("LM_MANAGER" | "HR")[];
  rowVersion: number;
}
export interface TransferWrite {
  staffId: number;
  toStationCode: string;
  effectiveDate: string;
  planId: number;
  reasonText: string;
  rowVersion?: number;
  dryRun?: boolean;
}
export interface HrOrder {
  orderNo: string;
  orderDate: string;
  effectiveDate: string;
  rowVersion: number;
}

// ── Assumptions (23-x) ─────────────────────────────────────

export const ASSUMPTION_GROUPS = ["SHIFT_PATTERN", "DEMAND_DRIVER", "ALLOWANCE", "LEAD_TIME", "COUNTING_RULE", "ALERT_THRESHOLD"] as const;
export type AssumptionGroup = (typeof ASSUMPTION_GROUPS)[number];
export type Owner = "PLANNING" | "HR" | "TRAINING" | "QA" | "COMMERCIAL" | "SYSTEM";
export type AssumptionRaw = number | string | null | Record<string, string | number>;
export interface AssumptionValue {
  valueId: number;
  key: string;
  scope: { stationCode?: string; position?: Position };
  value: AssumptionRaw;
  valueType: "NUMBER" | "ENUM" | "MONTH_ENUM_MAP" | "OBJECT";
  options?: string[];
  unit?: string;
  /** Calculated by the server */
  derived?: { percentOfBase?: number | null };
  actual?: { value: number; source: string } | null;
  deviationExceeded?: boolean;
  ownerRole: Owner;
  status: "CONFIRMED" | "PENDING_OWNER_CONFIRMATION" | "AWAITING_OWNER_INPUT";
  pending?: { changeId: number; newValue: AssumptionRaw } | null;
  recipients?: string[];
  note?: CodeText;
  editable: boolean;
}
export interface AssumptionChange {
  changeId: number;
  items: { valueId: number; key: string; scope: AssumptionValue["scope"]; oldValue: AssumptionRaw; newValue: AssumptionRaw; reason?: string }[];
  proposedByName: string;
  proposedAt: string;
  ownerRole: Owner;
  status: "PENDING_OWNER_CONFIRMATION" | "CONFIRMED" | "REJECTED" | "CANCELLED";
  decidedByName?: string;
  rejectReason?: string;
  canConfirm: boolean;
  rowVersion: number;
}
export interface AssumptionOverview {
  set: { assumptionSetId: number; planYear: number; version: number; status: "DRAFT" | "ACTIVE" | "SUPERSEDED"; usedByPlan: { planId: number; version: number; status: PlanStatus } | null };
  groups: { group: AssumptionGroup; itemCount: number; ownerRoles: Owner[]; badges: CodeText[] }[];
  canCreateNextYear: boolean;
}
export interface AssumptionGroupDetail {
  group: AssumptionGroup;
  ownerRoles: Owner[];
  lastReviewedAt: string;
  canReview: boolean;
  values: AssumptionValue[];
  extras: {
    baseShiftsPerYear?: number;
    longAbsences?: { type: string; countInYear: number }[];
    courseRounds?: { course: string; rounds: string[]; seats: number }[];
    totalLeadTimeNewCs?: { setMonths: number; actualMonths: number };
  };
  usage: string[];
  history: AssumptionChange[];
}
export interface ChangePreview {
  status: "PREVIEW" | "CONFIRMED" | "PENDING_OWNER_CONFIRMATION";
  derived: { key: string; position: Position; before: number; after: number; beforePct: number; afterPct: number }[];
  impact: { stationCode: string; position: Position; requiredBefore: number; requiredAfter: number; delta: number }[];
  requiresOwnerConfirmation: boolean;
  ownerRole: Owner;
  willCreatePlanVersion: number | null;
}
