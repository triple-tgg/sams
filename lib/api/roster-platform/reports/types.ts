/** Reports and audit log (api-spec/06 §2–3). Times are minutes; there are no money values. */
import type { CheckResult, Reason, StationDate, UtcDateTime } from "../common/types";

export type Params = Record<string, string | number>;
export type Position = "CS" | "MECH";
/** "YYYY-MM" */
export type Month = string;

export type ReportCode = "COVERAGE_SLA" | "OT_HOURS" | "OT_BY_PERSON" | "OT_PERSON_DETAIL" | "HR_PAYROLL" | "FAIRNESS" | "FATIGUE" | "QUALIFICATIONS" | "AUDIT_LOG";
export type QualKind = "TRAINING" | "CUSTOMER_AUTH" | "COMPANY_AUTH" | "LICENSE";

export interface ReportFilter {
  period: { from: Month; to: Month };
  stationCodes?: string[];
  airlineCodes?: string[];
  teamIds?: number[];
  positions?: Position[];
  qualificationKinds?: QualKind[];
}

export interface Freshness {
  source: string;
  syncedAt: UtcDateTime | null;
  status: "OK" | "STALE" | "NOT_CONNECTED";
}
export interface ReportMeta {
  reportCode: ReportCode;
  generatedAt: UtcDateTime;
  scopeStationCodes: string[];
  partialPeriod?: { month: Month; asOfDate: StationDate };
  dataFreshness: Freshness[];
}
export interface Kpi {
  code: string;
  /** null = the source is not connected */
  value: number | null;
  unit: "PCT" | "MIN" | "COUNT" | "FLIGHTS" | "PERSONS" | "NIGHTS" | "DAYS";
  secondary?: Record<string, number>;
  delta?: { value: number; unit: "PCT_POINT" | "MIN" | "COUNT" | "PCT"; isImprovement: boolean };
  status?: "OK" | "WARN" | "BAD";
  glossaryKey?: string;
}
export interface TrendPoint {
  month: Month;
  value: number;
  target?: number;
  isPartial?: boolean;
}
export interface Insight {
  code: string;
  severity: "INFO" | "WARN";
  params: Params;
}
export interface Report {
  meta: ReportMeta;
  kpis: Kpi[];
  trend: TrendPoint[];
  insights: Insight[];
}

// ── R-01 Coverage & SLA ────────────────────────────────────

export interface CustomerRow {
  airlineCode: string;
  airlineName: string;
  stationCodes: string[];
  flights: number;
  fullyMannedPct: number;
  crsShortMin: number;
  manpowerDelays: number;
  slaTargetPct: number | null;
  result: "PASS" | "BELOW" | "NO_TARGET";
  consecutiveMonthsBelow: number;
}
export interface CoverageReport extends Report {
  byCustomer: CustomerRow[];
  csAsMech: { totalThisMonth: number; totalPrevMonth: number; byStation: { stationCode: string; count: number; minutes: number }[]; byWorkType: { workType: string; count: number }[] };
}

// ── R-02 – R-06 OT ─────────────────────────────────────────

export type OtStatus = "NORMAL" | "NEAR_CAP" | "MISSING_REASON";
export interface OtPerson {
  staffId: number;
  shortName: string;
  stationCode: string;
  position: Position;
  otTotalMin: number;
  maxOt7dMin: number;
  otCap7dMin: number;
  maxNetWeekMin: number;
  maxDuty7dMin: number;
  dutyCap7dMin: number;
  mainCauses: string[];
  missingReasonCount: number;
  status: OtStatus;
}
export interface OtReport extends Report {
  causes: { causeCode: string; pct: number; minutes: number }[];
  topPersons: OtPerson[];
}

interface Split {
  all: number;
  CS: number | null;
  MECH: number | null;
}
interface MeanMedian {
  mean: Split;
  median: Split;
}
export interface OtPersonRow {
  staffId: number;
  employeeNo: string;
  shortName: string;
  position: Position;
  stationCode: string;
  teamId: number;
  perMonth: { month: Month; otMin: number; netMin: number; dutyMin: number; presenceFactor: number; aboveAverage: boolean }[];
  otTotalMin: number;
  otPlannedMin: number;
  otUnplannedMin: number;
  net6mMin: number;
  net6mVsStationAvgPct: number;
  maxOt7dMin: number;
  flags: string[];
  status: OtStatus;
}
export interface OtByPerson {
  meta: ReportMeta;
  stats: { countedPersons: number; excluded: { staffId: number; shortName: string; reason: "LONG_LEAVE" | "NEW_HIRE" }[]; netMin: MeanMedian; dutyMin: MeanMedian; otMin: MeanMedian };
  months: Month[];
  rows: OtPersonRow[];
}
export interface OtRecord {
  otRecordId: number;
  date: StationDate;
  kind: string;
  shiftCode: string;
  netMinutes: number;
  planned: boolean;
  causeCode: string | null;
  flightRef?: { flightId: number; label: string };
  approver: { role: string } | null;
  humanOsExport: { status: "PENDING" | "SENT" | "FAILED" | "BLOCKED_NO_REASON"; sentAt: UtcDateTime | null };
}
export interface OtPersonDetail {
  staff: { staffId: number; employeeNo: string; nameEn: string; position: Position; stationCode: string };
  dataFreshness: Freshness[];
  caps: { ot7dMin: number; duty7dMin: number; monthlyOtCapMin: number | null; yearlyOtCapMin: number | null };
  weekly: { weekStart: StationDate; otMin: number; netMin: number; dutyMin: number }[];
  maxOt7d: { valueMin: number; windowFrom: StationDate; windowTo: StationDate };
  maxDuty7d: { valueMin: number; windowFrom: StationDate; windowTo: StationDate };
  otRecords: OtRecord[];
}

export interface PayCycle {
  cycleId: number;
  label: string;
  from: StationDate;
  to: StationDate;
  status: "OPEN" | "CLOSED";
}
export interface PayrollRequest {
  cycleId: number;
  stationCodes: string[];
  positions: Position[];
}
export interface PayrollPreview {
  cycle: { cycleId: number; from: StationDate; to: StationDate };
  source: { actualHours: string; syncedAt: UtcDateTime; rosterVersion: string };
  rows: { staffId: number; employeeNo: string; nameEn: string; position: Position; stationCode: string; netMin: number; dutyMin: number; otMin: number; otPlannedMin: number; otUnplannedMin: number; publicHolidayShifts: number; nightShifts: number; splitShifts: number }[];
  exceptions: { type: string; staffId: number; params: Params }[];
  summary: { persons: number; netMin: number; otMin: number; otPlannedPct: number; publicHolidayShifts: number; nightShifts: number; splitShifts: number; exceptionCount: number };
}

// ── R-07 – R-10 ────────────────────────────────────────────

export interface FairnessRow {
  staffId: number;
  shortName: string;
  stationCode: string;
  nightShifts: number;
  /** null = exempt, not part of the average */
  nightVsAvg: number | null;
  publicHolidaysWorked: number;
  weekendDaysWorked: number;
  splitShifts: number;
  preferenceMetPct: number | null;
  status: "NORMAL" | "ABOVE_AVG" | "BELOW_AVG" | "EXEMPT";
}
export interface FairnessReport extends Report {
  persons: FairnessRow[];
}

export type FatigueEventType = "MIN_REST" | "NIGHT_CAP_REACHED" | "CALLOUT" | "EDIT_AFTER_PUBLISH";
export interface FatigueRow {
  stationCode: string;
  minRest: number;
  nightCapReached: number;
  callouts: number;
  editsAfterPublish: number;
  hardViolations: number;
}
export interface FatigueReport extends Report {
  byStation: FatigueRow[];
}
export interface FatigueEvent {
  eventType: FatigueEventType;
  staffId: number;
  shortName: string;
  stationCode: string;
  date: StationDate;
  params: Params;
  auditId?: number;
}

export interface QualificationItem {
  staffId: number;
  shortName: string;
  stationCode: string;
  qualification: { id: number; kind: QualKind; trainingCode?: string; airlineCode?: string; aircraftTypeCode?: string; validTo: StationDate };
  renewal: { status: "NOT_RENEWED" | "RENEWED" | "RENEWED_LATE" | "TRAINING_BOOKED" | "NOT_PLANNED"; lateDays: number | null };
  impact: { code: string; params: Params };
}
export interface QualificationReport extends Report {
  items: QualificationItem[];
}

// ── R-11 – R-13 Audit log ──────────────────────────────────

export const AUDIT_CATEGORIES = ["ROSTER", "ASSIGNMENT", "REQUEST", "RULE", "SETTING", "DATA", "PERMISSION", "NOTIFICATION", "EXPORT", "PERSONAL_DATA_VIEW"] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];
export interface AuditSearch {
  dateFrom: UtcDateTime;
  dateTo: UtcDateTime;
  stationCodes: string[];
  actorKinds: ("USER" | "SYSTEM")[];
  categories: AuditCategory[];
  entity?: string;
  entityId?: number;
  missingReason: boolean;
  q?: string;
  page: number;
  perPage: number;
}
export interface AuditRow {
  auditId: number;
  at: UtcDateTime;
  category: AuditCategory;
  actorName: string | null;
  actorRole: string | null;
  actorKind: "USER" | "SYSTEM";
  stationCode: string | null;
  entity: string;
  entityId: number;
  action: string;
  summary: { code: string; params: Params };
  changes: { field: string; before: string | number | null; after: string | number | null }[];
  reason: Reason | null;
  /** The action needs a reason, so an empty one is worth a warning */
  reasonRequired: boolean;
  ruleSetVersion?: string;
}
export interface AuditDetail extends AuditRow {
  checkResult: CheckResult | null;
  relatedAuditIds: number[];
}
export interface PointInTime {
  flight: { flightId: number; label: string; workType: string; registration: string; stationCode: string };
  rosterVersion: string;
  confirmed: { byName: string; byRole: string; at: UtcDateTime } | null;
  people: { staffId: number; employeeNo: string; shortName: string; role: string; aircraftTypeCode: string | null; gates: { gate: number; ok: boolean; code: string; params: Params }[]; qualificationSource: { source: string; syncedAt: UtcDateTime } }[];
}

// ── R-14 – R-19 ────────────────────────────────────────────

export interface ReportExport {
  reportCode: ReportCode;
  filter: object;
  format: "XLSX" | "CSV" | "PDF";
  lang: "th" | "en";
  timeDisplay: "LT" | "UTC";
  nameDisplay: "FULL" | "SHORT";
}
export type RelativePeriod = "LAST_MONTH" | "LAST_7_DAYS" | "LAST_6_MONTHS";
export interface SubscriptionInput {
  name: string;
  reportCode: ReportCode;
  /** The report's filter with a period that moves */
  filter: Omit<ReportFilter, "period"> & { relative: RelativePeriod };
  schedule: { kind: "MONTHLY"; dayOfMonth: number; time: string; timezone: string } | { kind: "WEEKLY"; dayOfWeek: number; time: string; timezone: string };
  recipients: { roles: string[] };
  format: ReportExport["format"];
  lang: ReportExport["lang"];
  isActive: boolean;
}
export interface Subscription extends SubscriptionInput {
  id: number;
  ownerId: number;
  ownerName: string;
  rowVersion: number;
}
