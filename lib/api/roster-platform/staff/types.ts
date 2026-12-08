/** Staff and qualifications (api-spec/04). Everything here is read-only in the roster except notices, column sets and recency boosts. */
import type { CheckResult, DataSource, StationDate, UtcDateTime } from "../common/types";

// ── Shared (§4.0) ──────────────────────────────────────────

export type Position = "CS" | "MECH";
export type StationBasis = "HOME" | "ACTUAL";
export type QualCellStatus = "VALID" | "EXPIRING" | "EXPIRED" | "PENDING" | "NONE" | "NO_TYPE_RATING";
export type ComparisonStatus = "ENOUGH" | "TIGHT" | "SHORT" | "NO_MINIMUM";
export type OwnerRole = "QA" | "TRAINING" | "HR";
export type Params = Record<string, string | number>;

export interface StaffRef {
  staffId: number;
  employeeNo: string;
  /** Full or short name, as the viewer may see it */
  displayName: string;
  shortName: string;
  position: Position;
  jobTitleCode?: string;
  licenseCategories: string[];
  licenseSubcategory?: string;
  homeStationCode: string | null;
  currentStationCode: string | null;
  isRotating: boolean;
  status: "ACTIVE" | "INACTIVE";
}
export interface SyncStamp {
  source: DataSource;
  syncedAt: UtcDateTime;
  isStale: boolean;
}
export interface WithSources {
  sources: SyncStamp[];
}
export interface NoticeState {
  lastNoticeId: number;
  lastNotifiedAt: UtcDateTime;
  ownerRole: OwnerRole;
}

// ── 13B overview (§4.1–4.3) ────────────────────────────────

export interface StationScope {
  /** "" = every station the user may see */
  stationCode: string;
  stationBasis: StationBasis;
  date: StationDate;
}
export interface CsSummary extends WithSources {
  headcount: { home: number; actual: number; rotatedOut: number; rotatedIn: number; onLeave: number; fullyQualified: number; fullyQualifiedOf: number; expiring: number };
  rotatedOut: { staff: StaffRef; toStationCode: string; until: StationDate | null; typeLabels: { aircraftTypeCode: string; engineCode: string }[] }[];
  tabCounts: { amelHolders: number; customerAuthHolders: number; dataIssues: number };
}
export interface EngineCapability {
  engineCode: string;
  capability: { b1: number; b2: number; both: number; unique: number; customerAuth: number; mechWithAmel: number; expiring: number };
  minimum: { b1: number; b2: number; combined: number } | null;
  comparison: { b1: ComparisonStatus; b2: ComparisonStatus; combined: ComparisonStatus };
}
export interface ActionItem {
  code: "TYPE_SHORT" | "TYPE_TIGHT" | "NO_B2" | string;
  aircraftTypeCode: string;
  engineCode: string;
  params: Params;
  relatedStaff?: { staffId: number; shortName: string; reason: string; toStationCode?: string; until?: StationDate | null }[];
  suggestedNotice?: { ownerRole: OwnerRole; topic: NoticeTopic };
}
export interface EngineSummary extends WithSources {
  familyGroups: { code: string; name: string; sortOrder: number }[];
  families: { familyCode: string; familyName: string; familyGroupCode: string; engines: EngineCapability[] }[];
  actionItems: ActionItem[];
}

// ── 14 / 18 AMEL matrix (§4.4) ─────────────────────────────

export type PromotionStatus = "READY_FOR_CS" | "NEEDS_TRAINING" | "PENDING_QA_ASSESSMENT" | "NO_TYPE_RATING" | "CAT_A";
export interface AmelRequest {
  search: string;
  station: string;
  aircraftType: string;
  page: number;
  pageSize: number;
  licenseCategory: "ALL" | "B1" | "B2";
  familyGroupCodes: string[];
  onlyWithTypeRating: boolean;
  promotionStatus?: PromotionStatus | null;
}
export interface AmelColumn {
  id: string;
  aircraftTypeCode: string;
  engineCode: string;
  b1Count: number;
  b2Count: number;
}
export interface AmelCell {
  category: string;
  status: QualCellStatus;
  validTo: StationDate | null;
  /** false = no company authorization yet (Mech) */
  authorized: boolean;
}
export interface StaffAlert {
  code: string;
  trainingCode?: string;
  validTo?: StationDate;
  params?: Params;
}
export interface AmelRow {
  staffId: number;
  staffNo: string;
  name: string;
  position: string;
  licenseCategories: string[];
  homeStationCode: string | null;
  alerts: StaffAlert[];
  promotionStatus: PromotionStatus | null;
  qualifications: Record<string, AmelCell>;
}
export interface AmelData extends WithSources {
  columns: { groups: { id: string; aircraft: string; familyGroupCode: string; columns: AmelColumn[] }[] };
  rows: AmelRow[];
  pagination: { page: number; pageSize: number; totalRecords: number; totalPages: number };
}

// ── 14a list and column sets (§4.5–4.6) ────────────────────

export interface StaffSearchRequest {
  stationCode: string;
  stationBasis: StationBasis;
  positions: Position[];
  q: string;
  columns: string[];
  page: number;
  perPage: number;
}
export interface NumberValue {
  value: string | null;
  validTo?: StationDate | null;
  status: QualCellStatus;
}
export interface StaffListValues {
  amelNo?: NumberValue | null;
  easaNo?: NumberValue | null;
  faaNo?: NumberValue | null;
  samsAuthNo?: NumberValue | null;
  typeRatings?: { aircraftTypeCode: string; engineCode: string; category: string }[];
  customerAuths?: { airlineCode: string; aircraftTypeCode: string }[];
  nearestExpiry?: { date: StationDate; kind: string; code: string } | null;
}
export interface StaffSearchData extends WithSources {
  columns: { key: string; source: DataSource; restricted: boolean }[];
  rows: { staff: StaffRef; values: StaffListValues; matchedOn: string[] }[];
  maskedColumns: string[];
}
export interface StaffSearchResult extends StaffSearchData {
  total: number;
  totalAll: number;
}
export type ScreenKey = "CS_LIST" | "MECH_SKILLS";
export interface ColumnSet {
  screenKey: ScreenKey;
  available: { key: string; source: DataSource; restricted: boolean; permitted: boolean; default: boolean }[];
  selected: string[];
  isDefault: boolean;
  rowVersion: number;
}

// ── Qualifications of one person (§4.7) ────────────────────

export type QualKind = "ORG_APPROVAL" | "CUSTOMER_AUTH" | "COMPANY_AUTH" | "TRAINING" | "RECENCY" | "LICENSE" | "AIRSIDE_PASS";
export type RenewalStatus = "NOT_REGISTERED" | "REGISTERED" | "SUBMITTED" | "NOT_RENEWING" | "PENDING_ASSESSMENT";
export interface Qualification {
  id: number;
  kind: QualKind;
  aircraftTypeCode?: string;
  engineCode?: string | null;
  airlineCode?: string;
  category?: string;
  trainingCode?: string;
  validTo: StationDate | null;
  status: QualCellStatus;
  source: DataSource;
  sourceRef?: string;
  syncedAt: UtcDateTime;
}
export interface LayerItem {
  qualification: Qualification | null;
  label?: { regulator: string; approval: string; stationCode: string };
  missing?: { airlineCode: string; aircraftTypeCode: string };
  renewal?: { status: RenewalStatus };
  recency?: { monthsWorked: number; windowMonths: number; thresholdMonths: number; estimated: boolean };
}
export type LayerCode = "ORG_APPROVAL" | "CUSTOMER" | "PERSON";
export interface PendingLabel {
  kind: QualKind | string;
  stationCode?: string;
  code?: string;
}
export type PendingEffect = "USES_PREVIOUS_DATA" | "VALID_UNTIL_EXPIRY" | "TREATED_AS_NOT_PASSED" | "COUNTED_AS_MECH" | "NOT_COUNTED" | "CANNOT_SCHEDULE";
export type PendingOrigin = "EXCEL_IMPORT" | "LMS" | "QA";
export interface PersonPending {
  pendingId: number;
  refType: "DATA_ISSUE" | "QUALIFICATION";
  label: PendingLabel;
  origin: PendingOrigin;
  ownerRole: OwnerRole;
  waitingDays: number;
  effect: PendingEffect;
}
export interface StaffQualifications extends WithSources {
  staff: StaffRef;
  overall: { status: "FULLY_QUALIFIED" | "RESTRICTED" | "NOT_QUALIFIED"; crsSuspendedFrom: StationDate | null };
  licences: { scheme: "AMEL" | "EASA" | "FAA" | "SAMS"; number: string | null; category?: string; validTo?: StationDate | null; status: QualCellStatus }[];
  layers: { layer: LayerCode; gate: number; items: LayerItem[] }[];
  typeRatings: { aircraftTypeCode: string; engines: string[]; category: string; since: StationDate; status: QualCellStatus }[];
  pending?: PersonPending[];
  confirmations: { source: DataSource; confirmedAt: UtcDateTime }[];
  history?: { qualificationId: number; item: string; changedAt: UtcDateTime; field: string; oldValue: string | null; newValue: string | null; source: DataSource }[];
  ownerLinks: { ownerRole: OwnerRole; menuCode: string; href: string }[];
  maskedFields: string[];
}

// ── 14b profile (§4.8–4.9) ─────────────────────────────────

export interface ReadinessItem {
  code: string;
  status: "OK" | "WAITING_OWNER" | "SUBMITTED" | "MUST_RENEW_BEFORE";
  ownerRole?: string;
  params: Params;
}
export interface StaffProfile extends WithSources {
  staff: StaffRef & { nameTh?: string | null; team: { teamId: number; name: string } | null; employmentStart: string; employmentType: string };
  alerts: ({ code: "CRS_SUSPENDED"; from: StationDate; qualificationId: number; trainingCode: string; renewal: RenewalStatus } | { code: "TRANSFER_PLANNED"; toStationCode: string; effectiveDate: StationDate; status: string })[];
  qualificationSummary: StaffQualifications;
  pendingConfirmations: PersonPending[];
  transferPlan: { fromStationCode: string; toStationCode: string; effectiveDate: StationDate; status: string; approvers: string[]; readiness: ReadinessItem[]; onEffect: { futureAssignmentsAfterDate: number; personalExceptionsToReview: number } } | null;
  allowedActions: ("NOTIFY_OWNER" | "VIEW_AUDIT" | "VIEW_HOURS" | "VIEW_SCHEDULE")[];
  maskedFields: string[];
}
export interface StaffSchedule {
  days: { date: StationDate; shiftCode: string; stationCode: string; canCertify: boolean; isRotate: boolean }[];
  pattern: { teamName: string; summary: Record<string, number> } | null;
  flights: { flightId: number; sta: UtcDateTime; flightNo: string; registration: string | null; aircraftTypeCode: string | null; role: string; level: string }[];
}
export interface StaffHours {
  month: string;
  monthTotals: { dutyMin: number; netMin: number; plannedDutyMin: number; actualUntil: StationDate | null };
  max7Days: { dutyMin: number; netMin: number; limitDutyMin: number; limitNetMin: number; windowEnd: StationDate };
  ot6Months: { totalMin: number; maxMonth: { month: string; otMin: number } | null };
  fairness: { nightShiftsVsStationAvg: number; windowMonths: number; publicHolidaysWorked: number; year: number };
  leaveBalance: { annualLeaveDays: number; syncedAt: UtcDateTime } | null;
}
export interface HistoryEvent {
  at: UtcDateTime;
  type: string;
  code: string;
  params: Params;
  actor: { kind: "SYSTEM" | "USER"; role?: string };
  auditId?: number;
}

// ── 15 customer authorization (§4.10) ──────────────────────

export interface AirlineCard {
  airlineCode: string;
  airlineName: string;
  authorizedCount: number;
  minimum: number | null;
  comparison: ComparisonStatus;
  expiringCount: number;
  expiredCount: number;
  pendingCount: number;
}
export interface LicenceRequest {
  search: string;
  station: string;
  aircraftType: string;
  page: number;
  pageSize: number;
  airlineCodes: string[];
  positions: string[];
  onlyWithAnyAuth: boolean;
  stationBasis: StationBasis;
}
export interface LicenceData extends WithSources {
  columns: { airlines: { airlineCode: string; airlineName: string; aircraftTypes: { typeId: string; typeName: string; subtypes: { id: string; engineCode: string; authorizedCount: number }[] }[] }[] };
  rows: { staffId: number; staffNo: string; name: string; jobTitleCode: string; licenseCategories: string[]; homeStationCode: string | null; authorizations: Record<string, Record<string, { statusCode: QualCellStatus; expiryDate: StationDate | null }>> }[];
  positionLegend: { code: string; name: string }[];
  pagination: AmelData["pagination"];
}
export interface AirlineDetail extends WithSources {
  airline: { airlineCode: string; airlineName: string; serviceScope: string; stationCode: string; contract: { validTo: StationDate | null } | null };
  headline: { code: string; params: Params }[];
  byType: { aircraftTypeCode: string; engineCode: string; authorized: number; minimum: number | null; comparison: ComparisonStatus }[];
  requirements: { prerequisites: { code: string; params?: Params }[]; training: string; assessment: string; renewalMonths: number; renewalNoticeDays: number };
  /** null when the role may not see names */
  followUps: { staff: { staffId: number; shortName: string; employeeNo: string }; code: string; aircraftTypeCode: string; date: StationDate; qualificationId: number }[] | null;
  lastConfirmedByCustomerAt: StationDate | null;
}

// ── 4 check at a given time (§4.12) ────────────────────────

export interface QualificationCheck {
  staffIds: number[];
  role: "B1" | "B2" | "MECH";
  at: UtcDateTime;
  gates: number[];
  context: { stationCode: string; airlineCode: string | null; aircraftTypeCodes: string[]; engineCode: string | null; workType: string };
}
export interface QualificationCheckResult {
  results: { staffId: number; checkResult: CheckResult }[];
}

// ── 17B / 18 Mech (§4.13) ──────────────────────────────────

export interface MechSummary extends WithSources {
  noStation: number;
  total: number;
  ready: number;
  inOjt: number;
  expiring: number;
  withAmel: number;
  readyAsCs: number;
  tabCounts: { skills: number; amel: number; dataIssues: number };
}
export type MechQuickFilter = "HAS_AMEL" | "OJT" | "EXPIRING";
export interface MechSkillsRequest {
  stationCode: string;
  stationBasis: StationBasis;
  q: string;
  jobTitleCodes: string[];
  quickFilters: MechQuickFilter[];
  familiarizationTypes: string[];
  page: number;
  perPage: number;
}
export interface MechSkillRow {
  staff: StaffRef;
  tags: { code: "OJT" | "NO_STATION" | "ROTATED_FROM" | "CS_AND_MECH"; params?: Params }[];
  amel: { subcategory: string; family: string | null; promotionStatus: PromotionStatus } | null;
  familiarization: Record<string, { status: QualCellStatus }>;
  /** null = the source has no data */
  basicSkills: { status: "COMPLETE" | "INCOMPLETE" | "OJT"; missing: { code: string }[]; progress?: { done: number; total: number } } | null;
  mandatoryTraining: { status: QualCellStatus; earliest: { trainingCode: string; validTo: StationDate } | null };
}
export interface MechSkills extends WithSources {
  columns: { familiarization: { aircraftTypeCode: string; capableCount: number }[]; basicSkills: { completeCount: number }; mandatoryTraining: { completeCount: number }; amel: { count: number } };
  rows: MechSkillRow[];
}
export interface MechSkillsResult extends MechSkills {
  total: number;
}
export interface ShiftCoverage {
  stationCode: string;
  weekStart: StationDate;
  /** Empty when the week has no published roster */
  shifts: { shiftCode: string; available: number; peakConcurrentDemand: number; status: ComparisonStatus; peakWindow?: { start: string; end: string; date: StationDate }; breakdown?: { workType: string; mech: number }[]; csAsMechPossible?: boolean }[];
}
export interface CsCandidates {
  gaps: { aircraftTypeCode: string; engineCode: string; csComparison: { actual: number; minimum: number; status: ComparisonStatus }; candidates: { staffId: number; shortName: string; promotionStatus: PromotionStatus; missing: string[] }[] }[];
  statusCounts: Record<PromotionStatus, number>;
  noticeState: NoticeState | null;
}

// ── 35 tracking (§4.14) ────────────────────────────────────

export interface TrackingFilter {
  stationCode: string;
  positions: Position[];
}
export interface TrackingSummary extends WithSources {
  tabs: { expiring: number; recency: number; trainingPlan: number; pending: number };
  expiringCards: { expired: number; expiredNotRenewed: number; within30: number; within30AffectingRoster: number; within31to90: number; within31to90Registered: number; shiftsAfterExpiry: number };
  recencyCards: { nearLapse: number; horizonMonths: number; lapsed: number; riskiestType: { aircraftTypeCode: string } | null; boosted: number; mroConnected: boolean };
  trainingCards: { sessions: number; fromDate: StationDate; toDate: StationDate; staffDaysOut: number; clashes: number; notRegistered: number };
  pendingCards: { total: number; over14Days: number; fromExcel: number; fromLms: number };
  registry: { pendingQaConfirmation: number; import: { imported: number; total: number } };
}
export type TrackedStaff = Pick<StaffRef, "staffId" | "shortName" | "employeeNo" | "position" | "currentStationCode">;
export interface ExpiringRow {
  bucket: "EXPIRED" | "WITHIN_30" | "WITHIN_31_90";
  staff: TrackedStaff;
  qualification: Qualification;
  ownerRoles: OwnerRole[];
  customerOwner?: string;
  renewal: { status: RenewalStatus; sessionDate?: StationDate };
  rosterImpact: { code: "NONE" | "SHIFTS_AFTER_EXPIRY" | "NOT_COUNTED_FOR_CUSTOMER" | "CUSTOMER_BELOW_MINIMUM" | "TYPE_TIGHT"; params: Params };
  suggestedNotice: { ownerRole: OwnerRole; topic: NoticeTopic } | null;
  noticeState: NoticeState | null;
}
export interface RecencyRow {
  staff: TrackedStaff;
  aircraftTypeCode: string;
  lastWorkedMonth: string | null;
  monthsWorked: number;
  windowMonths: number;
  thresholdMonths: number;
  status: "NEAR_LAPSE" | "WATCH" | "LAPSED" | "OK";
  lapseMonth: string | null;
  historyStartsAt: StationDate | null;
  suggestion: { code: string; params: Params };
  boost: { boostId: number; until: StationDate } | null;
}
export interface TrainingRow {
  session: { sessionId: string; courseCode: string; courseKind: "RECURRENT" | "TYPE" | "CUSTOMER"; startDate: StationDate; endDate: StationDate; stationCode: string };
  attendees: { staffId: number; shortName: string; bookingStatus: string }[];
  attendeeCount: number;
  staffDaysOut: number;
  clash: { code: "PEAK_PERIOD" | "LEAVE_BLACKOUT" | "STATION_SHORTAGE"; params: Params } | null;
  suggestion: { code: string; params: Params } | null;
  noticeState: NoticeState | null;
}
export interface UnregisteredRow {
  staff: TrackedStaff;
  qualificationId: number;
  trainingCode: string;
  validTo: StationDate;
  nextSessionStart: StationDate | null;
  noticeState: NoticeState | null;
}
export interface TrainingPlan {
  items: TrainingRow[];
  unregistered: UnregisteredRow[];
}
export interface PendingRow {
  pendingId: number;
  refType: "DATA_ISSUE" | "QUALIFICATION";
  /** null when HR has no name for the employee number */
  staff: TrackedStaff | null;
  employeeNo: string;
  stationCode: string | null;
  item: PendingLabel;
  origin: PendingOrigin;
  ownerRole: OwnerRole;
  waitingDays: number;
  since: StationDate;
  effectWhilePending: PendingEffect;
  noticeState: NoticeState | null;
}

// ── Notices and boosts (§4.15–4.16) ────────────────────────

export type NoticeTopic = "EXPIRING" | "EXPIRED_NOT_RENEWED" | "REQUEST_TRAINING_ENROLMENT" | "PENDING_CONFIRMATION" | "PROPOSE_COMPANY_AUTH" | "TRAINING_SESSION_CLASH" | "DATA_MISMATCH" | "REQUEST_ADD_OR_RENEW";
export interface NoticeTarget {
  refType: "QUALIFICATION" | "DATA_ISSUE" | "TRAINING_SESSION" | "STAFF";
  refId?: number | string;
  staffId?: number;
  params?: Params;
}
export interface NoticeRequest {
  ownerRole: OwnerRole;
  topic: NoticeTopic;
  targets: NoticeTarget[];
  message: string;
  attachImpact: boolean;
  force: boolean;
  dryRun?: boolean;
}
export interface NoticeResult {
  noticeId: number | null;
  status: "SENT" | "ALREADY_NOTIFIED" | "PREVIEW";
  alreadyNotifiedAt: UtcDateTime | null;
  recipients: { ownerRole: OwnerRole; channel: string[]; count: number };
}
export interface BoostRequest {
  staffId: number;
  aircraftTypeCode: string;
  engineCode: string | null;
  until: StationDate;
  reason: { code: string; text?: string };
}
/** Exports answer with a link, like the flight export (api-spec/01 #11) */
export interface ExportFile {
  fileUrl: string;
  fileName: string;
}
