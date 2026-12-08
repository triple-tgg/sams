/**
 * Flight Roster + Today / Ops types.
 * Source of truth: documents/roster-platform/api-spec/01-ops-and-flight-roster.md (view models §2,
 * endpoints §4–§8) on top of the entities in 00-conventions-and-data-model.md v0.2 §7.
 *
 * Times are UTC ISO strings ("...Z"); dates are station-local "YYYY-MM-DD"; durations are minutes.
 * Field names follow the spec exactly. Additions the spec leaves open are marked "(not in spec)".
 */
import type {
  CheckOutcome,
  CheckResult,
  DataSource,
  OverrideReason,
  Reason,
  StationDate,
  StationStatus,
  UtcDateTime,
} from "../common/types";

// ── Enums ───────────────────────────────────────────────────

/** Ops phase, one function on the server (01 §1.1) */
export type FlightPhase = "INCOMING" | "ON_GROUND" | "AWAITING_THF" | "COMPLETED";
export const FLIGHT_PHASES: FlightPhase[] = ["AWAITING_THF", "ON_GROUND", "INCOMING", "COMPLETED"];

export type AirlineStatus = "CURRENT" | "PLANNING" | "DISCUSSING" | "ON_HOLD" | "SUSPENDED" | "CANCEL";
export const AIRLINE_STATUSES: AirlineStatus[] = ["CURRENT", "PLANNING", "DISCUSSING", "ON_HOLD", "SUSPENDED", "CANCEL"];

export type ServiceStatus = "SERVICED" | "NOT_SERVICED" | "AD_HOC" | "ON_CALL";
export const SERVICE_STATUSES: ServiceStatus[] = ["SERVICED", "NOT_SERVICED", "AD_HOC", "ON_CALL"];

export type WorkType = "FULL_CRS" | "NIGHTSTOP" | "MARSHALLING" | "TOWING" | "ON_CALL";
export const WORK_TYPES: WorkType[] = ["FULL_CRS", "NIGHTSTOP", "MARSHALLING", "TOWING", "ON_CALL"];

export type SegmentKind = "RECEIVE" | "RELEASE" | "FULL";
export type SegmentStatus = "COVERED" | "SHORT_CS" | "SHORT_MECH" | "SHORT_BOTH" | "NOT_REQUIRED";
export type StaffingStatus = SegmentStatus | "NOT_YET_PLANNED";

export type AssignmentRole = "B1" | "B2" | "MECH" | "CS_AS_MECH";
export type AssignmentLevel = "FORECAST" | "CONFIRMED" | "ACTUAL";
export type ApprovalStatus = "PENDING_APPROVAL" | "APPROVED" | "REJECTED";

export type StaffPosition = "CS" | "MECH";
export type LicenseCategory = "B1" | "B2";

/** Short-staffed role groups used by filter chips ("Short CS 2", "Short Mech 3") */
export type ShortRole = "CS" | "MECH";

/** FlightFilter.flags values (01 §2.3 + CS_AS_MECH from the Today KPI drilldown) */
export type FlightFilterFlag = "DELAYED" | "AOG" | "OVERNIGHT_ON_GROUND" | "DATA_INCOMPLETE" | "CS_AS_MECH";

export type CandidateSource = "IN_SHIFT" | "EXTEND_SHIFT_OT" | "OFF_DUTY_AVAILABLE" | "NEARBY_STATION";

export type ImpactEffect =
  | "STILL_OK"
  | "RELEASED"
  | "NEW_CONFLICT"
  | "FLIGHT_BECOMES_SHORT"
  | "NEXT_SHIFT_REST_SHORT"
  | "HANDOVER_REQUIRED";

export type AssignmentChangeType =
  | "ASSIGN"
  | "REASSIGN"
  | "SWAP"
  | "REMOVE"
  | "CONFIRM_BLOCK"
  | "NOT_SERVICED_RELEASE"
  | "OPS_RECHECK";

export type DrilldownView =
  | "TODAY"
  | "DAY"
  | "WEEK"
  | "TABLE"
  | "STATIONS"
  | "PEOPLE"
  | "CONFIRM"
  | "REQUESTS"
  | "QUALIFICATIONS"
  | "DATA_ISSUES";

/** Created/updated stamps every object carries (00 §7) */
export interface AuditStamp {
  createdAt?: UtcDateTime;
  createdBy?: number | string;
  updatedAt?: UtcDateTime;
  updatedBy?: number | string;
}

// ── Entities (00 §7.3, §7.4 with the 01 §9 additions) ──────

export interface FlightEntityFlags {
  delayed: boolean;
  aog: boolean;
  cancelled: boolean;
  carriedOver: boolean;
}

/** Field-level edits made on the platform over the AOG values (01 §1.6, §9 #3) */
export interface OpsOverride {
  eta?: UtcDateTime | null;
  ata?: UtcDateTime | null;
  etd?: UtcDateTime | null;
  atd?: UtcDateTime | null;
  updatedBy?: number | string;
  updatedAt?: UtcDateTime;
}

/** One turnaround (arrival + departure) at a station, not one flight leg */
export interface Flight extends AuditStamp {
  flightId: number;
  stationCode: string;
  airlineCode: string;
  arrivalFlightNo: string;
  departureFlightNo: string;
  aircraftTypeCodes: string[];
  engineCode?: string;
  registration?: string;
  sta: UtcDateTime;
  eta?: UtcDateTime;
  ata?: UtcDateTime;
  std: UtcDateTime;
  etd?: UtcDateTime;
  atd?: UtcDateTime;
  airlineStatus: AirlineStatus;
  serviceStatus: ServiceStatus;
  workType: WorkType;
  /** Phase only since v0.2; delayed / AOG / cancelled live in `flags` */
  opsStatus: FlightPhase;
  flags: FlightEntityFlags;
  isOvernight: boolean;
  thfAttached: boolean;
  /** lineMaintenancesId of the attached THF */
  thfId?: number;
  /** Legacy single exception from 00 §7.3; 01 §6.3 uses FlightDayException[] instead */
  dayException?: { field: string; oldValue: unknown; newValue: unknown; reason: Reason; date: StationDate };
  stand?: string;
  routeFrom?: string;
  routeTo?: string;
  contractRef?: string;
  opsOverride?: OpsOverride;
  source: DataSource;
  syncedAt: UtcDateTime;
}

export interface SegmentRequirement {
  b1: number;
  b2: number;
  mech: number;
}

export interface SegmentCoverage extends SegmentRequirement {
  csAsMech: number;
}

/** A window that needs people; an overnight stop has RECEIVE + RELEASE */
export interface WorkSegment {
  segmentId: number;
  flightId: number;
  kind: SegmentKind;
  startAt: UtcDateTime;
  endAt: UtcDateTime;
  requirement: SegmentRequirement;
  coverage: SegmentCoverage;
  status: SegmentStatus;
}

export type ManningLevel = "CUSTOMER_TYPE_WORK" | "CUSTOMER_WORK" | "STATION_WORK" | "ORG_DEFAULT";

export interface ManningStandard extends AuditStamp {
  id: number;
  level: ManningLevel;
  airlineCode?: string;
  aircraftTypeCode?: string;
  stationCode?: string;
  workType: WorkType;
  b1: number;
  b2: number;
  mech: number;
  receiveWindow?: { beforeMin: number; afterMin: number };
  releaseWindow?: { beforeMin: number };
  contractRef?: string;
  status: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED";
  approvedBy?: number | string;
  approvedAt?: UtcDateTime;
}

export interface Handover {
  fromStaffId: number;
  toStaffId: number;
  segmentId: number;
  note?: string;
  at: UtcDateTime;
}

export interface Assignment extends AuditStamp {
  assignmentId: number;
  segmentId: number;
  flightId: number;
  staffId: number;
  role: AssignmentRole;
  level: AssignmentLevel;
  checkResult: CheckResult;
  overlapMinutes?: number;
  acknowledgedAt?: UtcDateTime;
  reason?: Reason;
  rowVersion: number;
  /** 01 §9 #6 */
  approvalStatus?: ApprovalStatus;
  forecastStaffId?: number;
  handover?: Handover;
}

// ── View models (01 §2) ────────────────────────────────────

/** §2.1 · nameTh / nameEn only for roles allowed to see full names (PDPA) */
export interface StaffRef {
  staffId: number;
  shortName: string;
  nameTh?: string;
  nameEn?: string;
  position: StaffPosition;
  licenseCategories: LicenseCategory[];
  employeeNo?: string;
  teamId?: number;
  isOjt?: boolean;
}

/** §2.2 */
export interface FlightFlags {
  isDelayed: boolean;
  delayMin?: number;
  isAog: boolean;
  aogEventId?: number;
  isOvernight: boolean;
  isOvernightOnGround: boolean;
  carriedOver: boolean;
  isCancelled: boolean;
  isNotServiced: boolean;
  /** airlineStatus ≠ CURRENT ("P" tag) */
  isPlanning: boolean;
  /** "Changed for today" tag */
  hasDayException: boolean;
  /** Aircraft type changed, waiting to confirm not serviced */
  hasPendingServiceProposal: boolean;
  dataIncomplete: boolean;
  dataIssueCodes?: string[];
  /** Faded bar */
  isPast: boolean;
}

export interface RoleCount {
  required: number;
  assigned: number;
}

/** §2.2 · CS = B1 + B2 */
export interface StaffingSummary {
  status: StaffingStatus;
  cs: RoleCount;
  mech: RoleCount & { csAsMech: number };
  b1: RoleCount;
  b2: RoleCount;
}

export type AssigneeSeverity = "PASS" | "WARN" | "BLOCK";

export interface FlightAssignee {
  segmentId: number;
  segmentKind: SegmentKind;
  assignmentId: number;
  role: AssignmentRole;
  level: AssignmentLevel;
  staff: StaffRef;
  acknowledged: boolean;
  checkSeverity: AssigneeSeverity;
}

/** §2.2 · one flight row in every view */
export interface FlightRow {
  /** Times are the displayed values after opsOverride */
  flight: Flight;
  stand?: string;
  routeFrom?: string;
  routeTo?: string;
  airlineName?: string;
  /** e.g. "A320_FAMILY", used for colour */
  aircraftFamilyCode?: string;
  phase: FlightPhase;
  flags: FlightFlags;
  staffing: StaffingSummary;
  assignees: FlightAssignee[];
  /** Minutes to the next event (arrival / departure) */
  timeToGoMin?: number;
  lastSyncedAt: UtcDateTime;
}

/** §2.3 · shared filter for every view (= the filter bar) */
export interface FlightFilter {
  /** Empty = every station the user may see */
  stationCodes: string[];
  dateFrom: StationDate;
  dateTo: StationDate;
  /** Only moves day edges and hourly buckets; time values stay UTC */
  timeBasis: "LT" | "UTC";
  airlineCodes: string[];
  aircraftTypeCodes: string[];
  aircraftFamilyCodes: string[];
  airlineStatuses: AirlineStatus[];
  serviceStatuses: ServiceStatus[];
  /** Empty = all */
  workTypes: WorkType[];
  shortStaffedOnly: boolean;
  shortRoles: ShortRole[];
  phases: FlightPhase[];
  flags: FlightFilterFlag[];
  /** Registration / flight number */
  q: string;
}

/** §2.4 · each dimension is counted with every other filter except itself */
export interface Facets {
  airlines: { code: string; name: string; flights: number; shortFlights: number; isMine: boolean }[];
  aircraftTypes: { code: string; familyCode: string; flights: number; shortFlights: number }[];
  airlineStatuses: Record<AirlineStatus, number>;
  serviceStatuses: Record<ServiceStatus, number>;
  workTypes: Record<WorkType, number>;
  short: { cs: number; mech: number; both: number };
}

/** §2.5 · every number links to a filtered page */
export interface Drilldown {
  view: DrilldownView;
  filter?: Partial<FlightFilter>;
  params?: Record<string, unknown>;
}

export interface GateSummaryItem {
  gate: number;
  outcome: CheckOutcome;
}

/** §2.7 · effect on other flights */
export interface Impact {
  staffId: number;
  flightId?: number;
  segmentId?: number;
  effect: ImpactEffect;
  params?: Record<string, unknown>;
  suggestion?: { action: "ASSIGN"; segmentId: number; flightId: number; role: AssignmentRole };
}

/** §2.6 · a person who can (or cannot) take a slot */
export interface CandidateCheck {
  staff: StaffRef;
  role: AssignmentRole;
  source: CandidateSource;
  shiftCode?: string;
  availableFrom?: UtcDateTime;
  availableTo?: UtcDateTime;
  nextAssignment?: { flightId: number; label: string; startAt: UtcDateTime };
  restMinutes?: number;
  overlapMinutes?: number;
  /** Items for every gate checked */
  checkResult: CheckResult;
  /** For drawing ✓ ⚠ ✕ per gate */
  gateSummary: GateSummaryItem[];
  /** outcome ≠ BLOCK */
  eligible: boolean;
  score: number;
  rank: number;
  recommended: boolean;
  sideEffects?: Impact[];
}

export interface ChangeRecipient {
  staffId: number;
  role: "RELEASED" | "ASSIGNED" | "INFORMED";
  notificationIds: number[];
  manualNotifiedAt?: UtcDateTime;
  manualChannel?: "LINE_MANUAL" | "PHONE";
  ackDueAt?: UtcDateTime;
  acknowledgedAt?: UtcDateTime;
  overdue: boolean;
}

/** §2.8 · a change people must be told about and acknowledge */
export interface AssignmentChange {
  changeId: number;
  stationCode: string;
  type: AssignmentChangeType;
  flightIds: number[];
  assignmentIds: number[];
  reason?: Reason;
  note?: string;
  checkResult: CheckResult;
  ruleSetVersion: string;
  handover?: Handover;
  recipients: ChangeRecipient[];
  createdAt: UtcDateTime;
  createdBy: number | string;
}

export interface SolverOperation {
  op: "ASSIGN" | "REMOVE" | "REASSIGN";
  segmentId: number;
  flightId: number;
  role: AssignmentRole;
  staffId?: number;
  fromStaffId?: number;
}

/** §2.9 */
export interface SolverProposal {
  proposalId: number;
  /** Bound to the rowVersion of every touched assignment; expires */
  proposalToken: string;
  forFlightId: number;
  summary: { fillsAll: boolean; flightsTouched: number };
  operations: SolverOperation[];
  /** Combined result after all operations */
  checkResult: CheckResult;
  impacts: Impact[];
  score: number;
}

// ── #1 GET /roster/ops/today ───────────────────────────────

export interface CountDrill {
  count: number;
  drilldown?: Drilldown;
}

export interface SyncState {
  source: DataSource;
  syncedAt: UtcDateTime | null;
  stale: boolean;
}

export type OnShiftLabel = "SHIFT_LEAD" | "MENTOR" | "OJT";

export interface OnShiftStaff {
  staff: StaffRef;
  roleLabelCodes: OnShiftLabel[];
  qualificationSummary: string[];
  /** FOLLOWING = OJT following a mentor */
  state: "BUSY" | "FREE" | "FOLLOWING";
  currentFlightId: number | null;
  nextAssignmentAt: UtcDateTime | null;
  followingStaffId: number | null;
  /** e.g. "D_ONLY" (source to be confirmed) */
  shiftRestriction: string | null;
}

export interface NextShiftGap {
  requirementCode: LicenseCategory | "MECH";
  aircraftTypeCode?: string;
  suggestion?: { staff: StaffRef; source: CandidateSource; restOk: boolean };
  /** "Send urgent open shift" → 03 */
  action: "OPEN_SHIFT_URGENT";
}

export interface TodayDashboard {
  stationCode: string;
  timezone: string;
  date: StationDate;
  asOf: UtcDateTime;
  /** Use with /roster/ops/changes */
  dataVersion: string;
  currentShift: {
    shiftCode: string;
    start: string;
    end: string;
    teamId: number;
    teamName: string;
    shiftLead: StaffRef | null;
  } | null;
  sync: SyncState[];
  openDataIssues: CountDrill;
  progress: {
    total: number;
    serviced: number;
    completed: CountDrill;
    awaitingThf: CountDrill;
    onGround: CountDrill;
    incoming: CountDrill;
    remaining: number;
    badges: {
      delayed: CountDrill;
      overnightOnGround: CountDrill;
      aog: CountDrill;
      cancelled: CountDrill;
      notServiced: CountDrill;
    };
  };
  kpis: {
    staffOnShift: {
      present: number;
      planned: number;
      sickLeave: number;
      sickLeaveCovered: boolean;
      infoRef: string;
      drilldown?: Drilldown;
    };
    shortFlights: CountDrill & {
      items: { flightId: number; label: string; shortRoles: ShortRole[] }[];
      infoRef: string;
    };
    aog: CountDrill & { items: { aogEventId: number; registration: string; status: string }[] };
    unacknowledged: CountDrill & { infoRef: string };
    csAsMech: CountDrill & { infoRef: string };
    allowedOverlap: CountDrill & { maxMinutes: number; allWithReason: boolean; infoRef: string };
  };
  upcoming: { windowMinutes: number; rows: FlightRow[] };
  onShiftStaff: { counts: { cs: number; mech: number; ojt: number }; staff: OnShiftStaff[] };
  nextShift: { shiftCode: string; start: string; teamName: string; staff: StaffRef[]; gaps: NextShiftGap[] } | null;
}

export interface TodayQuery {
  stationCode: string;
  /** Omit = today at the station */
  date?: StationDate;
}

// ── #2 GET /roster/ops/today/actions ───────────────────────

export type TodayActionType =
  | "AWAITING_THF"
  | "SERVICE_STATUS_PROPOSAL"
  | "UNACKNOWLEDGED_OVERDUE"
  | "ASSIGN_CONFIRM_OVERDUE"
  | "SHORT_FLIGHT"
  | "AOG_OPEN"
  | "QUALIFICATION_EXPIRING"
  | "OT_ACTUAL_PENDING";

export type TodayActionCode =
  | "ATTACH_THF"
  | "CONFIRM_SERVICE_STATUS"
  | "REJECT_SERVICE_STATUS"
  | "COPY_LINE_MESSAGE"
  | "MARK_NOTIFIED"
  | "OPEN_CONFIRMATION"
  | "APPLY_PROPOSAL"
  | "VIEW_EVENT"
  | "VIEW_FIX"
  | "CONFIRM_OT"
  | string;

export interface TodayActionButton {
  code: TodayActionCode;
  /** e.g. "POST /roster/flights/101/attach-thf" */
  endpoint: string;
  /** Hide the button when false */
  allowed: boolean;
}

export interface TodayActionItem {
  /** Stable key per subject */
  actionId: string;
  type: TodayActionType;
  priority: number;
  dueAt: UtcDateTime | null;
  ageMinutes: number | null;
  subject: {
    flightId: number | null;
    label: string | null;
    staffId: number | null;
    changeId: number | null;
    blockId: number | null;
    proposalId: number | null;
    requestId: number | null;
  };
  /** Raw data; the UI builds the text */
  params: Record<string, unknown>;
  primaryAction: TodayActionButton;
  secondaryActions: TodayActionButton[];
}

export interface TodayActions {
  items: TodayActionItem[];
}

// ── #3 GET /roster/ops/all-stations ────────────────────────

export interface StationTodayRow {
  stationCode: string;
  timezone: string;
  /** Station local time with offset, e.g. "2026-12-17T10:11:00+07:00" */
  localNow: string;
  localDate: StationDate;
  status: StationStatus;
  /** SETUP / PENDING_APPROVAL stations: numbers are null (empty row with status) */
  progress: { completed: number; awaitingThf: number; onGround: number; incoming: number } | null;
  remaining: number | null;
  shortCs: number | null;
  shortMech: number | null;
  aog: number | null;
  delayed: number | null;
  cancelled: number | null;
  notServiced: number | null;
  staffOnShift: number | null;
  unacknowledged: number | null;
  csAsMech: number | null;
  drilldown: Drilldown;
}

export interface AllStationsToday {
  asOf: UtcDateTime;
  dataVersion: string;
  totals: {
    servicedFlights: number;
    allFlights: number;
    completed: number;
    remaining: number;
    onGround: number;
    incoming: number;
    awaitingThf: number;
    shortFlights: { count: number; topNote: { stationCode: string; role: ShortRole; count: number } | null };
    aog: { count: number; items: { stationCode: string; registration: string }[] };
    unacknowledged: { count: number; stations: string[] };
  };
  stations: StationTodayRow[];
}

// ── #41 GET /roster/ops/changes ────────────────────────────

export type OpsChangesScope = "TODAY" | "ALL_STATIONS" | "BOARD";

export interface OpsChangesQuery {
  scope: OpsChangesScope;
  stationCode?: string;
  since: string;
}

export interface OpsChanges {
  changed: boolean;
  dataVersion: string;
  changedFlightIds: number[];
}

// ── #4 POST /roster/flights/search ─────────────────────────

export interface FlightSearchRequest {
  filter: FlightFilter;
  groupBy: "STATION" | "TIME" | "NONE";
  include?: ("assignees" | "segments")[];
  page?: number;
  perPage?: number;
  /** Allowed fields: sta, std, eta, stationCode, airlineCode */
  sort?: { field: "sta" | "std" | "eta" | "stationCode" | "airlineCode"; dir: "asc" | "desc" }[];
}

export interface FlightGroup {
  key: string;
  count: number;
  short: { cs: number; mech: number };
  rows: FlightRow[];
}

export interface FlightSearchResult {
  groups: FlightGroup[];
  facets: Facets;
}

/** responseData plus the envelope's paging fields */
export interface FlightSearchPage extends FlightSearchResult {
  page: number;
  perPage: number;
  total: number;
}

// ── #5 POST /roster/flights/day-view ───────────────────────

export type StatusCounts = Partial<Record<AirlineStatus, number>>;

export interface HourlyBucket {
  /** 0–23 in the filter's time basis */
  hour: number;
  total: number;
  byFamily: Record<string, number>;
}

export interface AircraftRow {
  /** Registration, or "F<flightId>" when there is none */
  rowKey: string;
  registration: string | null;
  familyCode: string | null;
  flights: FlightRow[];
}

export interface DayViewRequest {
  /** dateFrom = dateTo */
  filter: FlightFilter;
}

export interface DayView {
  stationCodes: string[];
  date: StationDate;
  timeBasis: "LT" | "UTC";
  aogSyncedAt: UtcDateTime | null;
  cards: {
    today: { total: number; byAirlineStatus: StatusCounts };
    thisWeek: { dateFrom: StationDate; dateTo: StationDate; total: number; byAirlineStatus: StatusCounts };
    customers: { airlines: number; aircraft: number; airlinesWithIssues: number };
    short: { flights: number; partial: number; both: number };
  };
  byAircraftFamily: {
    familyCode: string;
    flights: number;
    aircraft: number;
    peak: { hourStart: string; aircraftOnGround: number } | null;
    shortFlights: number;
  }[];
  hourly: { buckets: HourlyBucket[]; peak: { hour: number; total: number } | null };
  aircraftRows: AircraftRow[];
  facets: Facets;
}

// ── #6 POST /roster/flights/week-view ──────────────────────

export type WeekMode = "HEATMAP" | "TIMELINE";
export type WeekCellMetric = "AIRCRAFT_ON_GROUND" | "CS_REQUIRED" | "MECH_REQUIRED";
export type CellCoverage = "COVERED" | "PARTIAL" | "SEVERE" | "NOT_YET_PLANNED";

export interface WeekViewRequest {
  /** 7 days */
  filter: FlightFilter;
  mode: WeekMode;
  cellMetric?: WeekCellMetric;
}

export interface WeekDay {
  date: StationDate;
  isToday: boolean;
  flights: number;
  staffingState: "ALL_COVERED" | "SHORT" | "NOT_YET_PLANNED";
  short: { cs: number; mech: number };
  peak: { hour: number; aircraftOnGround: number } | null;
  /** HEATMAP */
  cells: { hour: number; value: number; coverage: CellCoverage }[];
  /** TIMELINE top strip */
  hourlyByFamily: { hour: number; byFamily: Record<string, number> }[];
  /**
   * TIMELINE only; carriedOver rows are faded. (The spec example names this "flights" too, which
   * clashes with the count above; named "rows" here until the spec is fixed.)
   */
  rows: FlightRow[];
}

export interface WeekView {
  dateFrom: StationDate;
  dateTo: StationDate;
  cards: {
    flights: { total: number; airlines: number };
    shortCs48h: { count: number; notYetPlanned: number; drilldown?: Drilldown };
    shortMech48h: { count: number; notYetPlanned: number; drilldown?: Drilldown };
    dataIncomplete: { count: number; drilldown?: Drilldown };
  };
  days: WeekDay[];
  insights: {
    weeklyPeak: {
      hourFrom: number;
      hourTo: number;
      maxAircraft: number;
      at: { date: StationDate; hour: number };
      csRequiredAtMax: number;
    } | null;
    mustStaffFirst: { date: StationDate; hourFrom: number; hourTo: number; shortCs: number; shortMech: number }[];
    shiftCapacity: { shiftCode: string; cs: number; shortfallAtPeak: number; nightsAffected: number; nightsTotal: number }[];
  };
  facets: Facets;
}

// ── #7 POST /roster/flights/realtime-board ─────────────────

export type BoardRange = "TODAY" | "TODAY_TOMORROW" | "CUSTOM";

export interface RealtimeBoardRequest {
  filter: FlightFilter;
  range: BoardRange;
  includeCompleted: boolean;
  includeNextDaySummary: boolean;
}

export interface BoardGroup {
  phase: Exclude<FlightPhase, "COMPLETED">;
  sortedBy: "atd" | "etd_or_std" | "eta_or_sta";
  rows: FlightRow[];
}

export interface RealtimeBoard {
  serverNow: UtcDateTime;
  dataVersion: string;
  aogSyncedAt: UtcDateTime | null;
  etaLive: boolean;
  chips: { shortCs: number; shortMech: number; awaitingThf: number };
  /** rows empty when includeCompleted = false */
  completed: { count: number; rows: FlightRow[] };
  groups: BoardGroup[];
  nextDay: { date: StationDate; flights: number; shortCs: number; shortMech: number } | null;
  facets: Facets;
}

// ── #8 POST /roster/flights/station-summary ────────────────

export interface StationSummaryRequest {
  filter: FlightFilter;
}

export interface StationSummary {
  all: { flights: number; shortCs: number; shortMech: number };
  stations: {
    stationCode: string;
    name: string;
    status: StationStatus;
    goLiveDate: StationDate | null;
    timezone: string;
    /** null for SETUP / PENDING_APPROVAL */
    flights: number | null;
    shortCs: number | null;
    shortMech: number | null;
  }[];
}

// ── #9 POST /roster/flights/people-view ────────────────────

export interface PeopleViewRequest {
  date: StationDate;
  stationCodes: string[];
  aircraftTypeCodes: string[];
  aircraftFamilyCodes: string[];
  positions: StaffPosition[];
  /** "Filter in table" */
  restrictAssignmentsToFilter: boolean;
}

export type PeopleDuty = "CRS" | "B2" | "MECH" | "CS_AS_MECH";

export interface PeopleAssignment {
  flightId: number;
  label: string;
  registration: string | null;
  aircraftTypeCode: string | null;
  start: UtcDateTime;
  duty: PeopleDuty;
  segmentKind: SegmentKind;
  isOvernight: boolean;
  outsideFilter: boolean;
}

export interface PeopleStaffRow {
  staff: StaffRef;
  /** Only with LICENSE_NO_VIEW */
  licenseNo?: string | null;
  /** e.g. "CS_B1", "CS_B1_B2", "MECH", "OJT" */
  positionLabel: string;
  shift: { code: string; start: string; end: string } | null;
  assignments: PeopleAssignment[];
}

export interface PeopleUnstaffed {
  flightId: number;
  label: string;
  aircraftTypeCode: string | null;
  start: UtcDateTime;
  missingRequirement: { role: AssignmentRole; aircraftTypeCode: string | null };
  blockedCandidates: { staff: StaffRef; reasonRuleCode: string; params?: Record<string, unknown> }[];
}

export interface PeopleView {
  summary: { staff: number; flights: number; stations: number; unstaffedFlights: number };
  stations: {
    stationCode: string;
    staffCount: number;
    flightCount: number;
    staff: PeopleStaffRow[];
    unstaffed: PeopleUnstaffed[];
  }[];
}

// ── #10 POST /roster/flights/facets ────────────────────────

export interface FacetsRequest {
  filter: FlightFilter;
}

export interface FacetsResponse extends Facets {
  /** Flights matching the whole filter ("Apply (132 flights)") */
  matchingFlights: number;
}

// ── #11 POST /roster/flights/export ────────────────────────

export interface FlightExportRequest {
  view: "TABLE" | "STATIONS" | "PEOPLE";
  filter: FlightFilter;
  language: "th" | "en";
  timeBasis: "LT" | "UTC";
}

/** Async variant of the export (the sync variant streams an xlsx file) */
export interface FlightExportResult {
  fileUrl: string;
  expiresAt: UtcDateTime;
}

// ── #12 / #13 week summary (presentation) ─────────────────

export interface WeekSummaryRequest {
  stationCode: string;
  dateFrom: StationDate;
  dateTo: StationDate;
  topAirlines?: number;
}

export type WeekSummaryInsightCode = "DENSE_PERIOD_DAILY" | "HEAVIEST_DAY" | "SHIFT_CAPACITY_VS_PEAK" | string;

export interface WeekSummary {
  totals: { flights: number; avgPerDay: number; airlines: number; topAirlinesShare: number };
  maxOnGround: { aircraft: number; date: StationDate; hour: number } | null;
  densePeriod: { hourFrom: number; hourTo: number; avgAircraft: number } | null;
  /** byAirline has the top airlines plus "OTHER" */
  dailyByAirline: { date: StationDate; total: number; byAirline: Record<string, number> }[];
  airlineTotals: { code: string; flights: number }[];
  /** 24 values per day */
  hourlyOnGround: { perDay: { date: StationDate; values: number[] }[]; average: number[] };
  insights: { code: WeekSummaryInsightCode; params: Record<string, unknown> }[];
}

export interface ShareLinkRequest {
  stationCode: string;
  dateFrom: StationDate;
  dateTo: StationDate;
  expiresInDays: number;
}

export interface ShareLink {
  token: string;
  url: string;
  expiresAt: UtcDateTime;
}

// ── #14 GET /roster/flights/{flightId} ─────────────────────

export interface FlightTimesRow {
  scheduled: UtcDateTime | null;
  estimated: UtcDateTime | null;
  actual: UtcDateTime | null;
  estimatedSource?: "AOG" | "PLATFORM" | null;
}

export interface FlightSlot {
  /** Rows "CS (B1)", "B2", "Mech" */
  role: AssignmentRole;
  requirementLabel: { aircraftTypeCode: string | null; customerAuthAirline: string | null };
  /** null = open slot */
  assignment: Assignment | null;
  staff: StaffRef | null;
  /** CheckResult items for the person in the slot */
  warnings: CheckResult["items"];
}

export interface FlightDetailSegment {
  segment: WorkSegment;
  shiftCode: string | null;
  sameShiftAsReceive: boolean;
  slots: FlightSlot[];
}

export interface FlightDayException {
  id: number;
  stationCode: string;
  seriesKey: { airlineCode: string; arrivalFlightNo: string; departureFlightNo: string };
  dateFrom: StationDate;
  dateTo: StationDate;
  changes: {
    field: "aircraftTypeCodes" | "registration" | "sta" | "std" | "airlineStatus" | "serviceStatus" | "workType" | "stand";
    oldValue: unknown;
    newValue: unknown;
  }[];
  reason: Reason;
  source: "PLATFORM";
  rowVersion: number;
}

export interface ServiceStatusProposal {
  proposalId: number;
  flightId: number;
  date: StationDate;
  detectedAt: UtcDateTime;
  trigger: { field: "aircraftTypeCodes"; oldValue: string[]; newValue: string[]; source: "AOG" | "PLATFORM" };
  /** "The contract covers B787" */
  contractCoversTypes: string[];
  proposed: "NOT_SERVICED";
  status: "PENDING" | "CONFIRMED" | "REJECTED" | "EXPIRED";
  affectedAssignments: { assignmentId: number; staff: StaffRef }[];
}

export interface FlightDetail {
  row: FlightRow;
  aircraft: {
    registration: string | null;
    aircraftTypeCode: string | null;
    engineCode: string | null;
    registrationCountry: { prefix: string; countryName: string; approvalRequired: boolean; orgApprovalValid: boolean } | null;
    stand: string | null;
    flightCategory: "INTERNATIONAL" | "DOMESTIC" | string;
  };
  times: {
    arrival: FlightTimesRow;
    departure: FlightTimesRow;
    groundMinutes: number;
    shiftsCovered: { shiftCode: string; date: StationDate }[];
  };
  manning: {
    standard: ManningStandard;
    contract: {
      contractRef: string;
      airlineCode: string;
      scopeLabel: string;
      estimatedManHours: number;
      coversAircraftTypes: string[];
    } | null;
    isOrgDefault: boolean;
  };
  segments: FlightDetailSegment[];
  /** "Short CS · 11 h 39 m to go" */
  staffingDeadline: { shortRoles: ShortRole[]; minutesUntilStart: number } | null;
  dayExceptions: FlightDayException[];
  serviceStatusProposal: ServiceStatusProposal | null;
  thf: {
    attached: boolean;
    lineMaintenancesId: number | null;
    thfNo: string | null;
    attachedAt: UtcDateTime | null;
    attachedBy: StaffRef | null;
  };
  /** MRO tab (no source yet, §10 Q9) */
  mroTasks: unknown[] | null;
  sourceInfo: {
    source: DataSource;
    sourceLabel: string;
    syncedAt: UtcDateTime;
    lastEditedBy: StaffRef | null;
    lastEditedAt: UtcDateTime | null;
  };
  /** Show / hide buttons (the server checks again) */
  permissions: {
    canAssign: boolean;
    canEditOps: boolean;
    canAttachThf: boolean;
    canConfirmServiceStatus: boolean;
    /** Duty engineer edit window (§1.4) */
    withinEditWindow: boolean;
  };
  rowVersion: number;
}

// ── #15 PUT /roster/flights/{flightId}/ops ─────────────────

export interface OpsUpdateRequest {
  rowVersion: number;
  /** Send only edited fields; null clears the platform value (back to AOG) */
  eta?: UtcDateTime | null;
  ata?: UtcDateTime | null;
  etd?: UtcDateTime | null;
  atd?: UtcDateTime | null;
  /** Saved as a day exception */
  airlineStatusForDay?: Extract<AirlineStatus, "CURRENT" | "PLANNING" | "DISCUSSING" | "CANCEL">;
  note?: string;
  reason?: Reason;
  overrideReasons?: OverrideReason[];
  dryRun?: boolean;
}

export interface Recheck {
  checkResult: CheckResult;
  impacts: Impact[];
}

export interface OpsUpdateResponse {
  row: FlightRow;
  recheck: Recheck;
  segmentsShifted: { segmentId: number; startAt: UtcDateTime; endAt: UtcDateTime }[];
  rowVersion: number;
}

// ── #16 / #17 day exceptions ───────────────────────────────

export interface DayExceptionRequest {
  flightId: number;
  dateFrom: StationDate;
  dateTo: StationDate;
  changes: { field: FlightDayException["changes"][number]["field"]; newValue: unknown }[];
  reason: Reason;
  overrideReasons?: OverrideReason[];
  dryRun?: boolean;
}

export interface DayExceptionResponse {
  exception: FlightDayException;
  affectedFlights: { flightId: number; date: StationDate }[];
  recheck: Recheck;
}

export interface CancelDayExceptionRequest {
  reason: Reason;
}

// ── #18–#20 THF ────────────────────────────────────────────

export interface ThfCandidate {
  lineMaintenancesId: number;
  thfNo: string;
  registration: string | null;
  createdAt: UtcDateTime;
  thfState: string;
  mappingStatus: "NONE" | "MAPPED" | "LOCKED" | string;
  matchScore: number;
}

export interface ThfCandidates {
  candidates: ThfCandidate[];
}

/** Either lineMaintenancesId or a typed thfNo */
export interface AttachThfRequest {
  lineMaintenancesId?: number;
  thfNo?: string;
  rowVersion: number;
}

export interface DetachThfRequest {
  reason: Reason;
  rowVersion: number;
}

export interface ThfResponse {
  row: FlightRow;
  rowVersion: number;
}

// ── #21 / #22 service-status proposals ─────────────────────

export interface ConfirmServiceProposalRequest {
  reason: Reason;
  note?: string;
}

export interface ConfirmServiceProposalResponse {
  row: FlightRow;
  change: AssignmentChange;
  releasedStaff: { staffId: number; suggestion?: Impact["suggestion"] }[];
}

export interface RejectServiceProposalRequest {
  reason: Reason;
}

/** (not in spec: the reject response is not defined; the mock returns the row and the closed proposal) */
export interface RejectServiceProposalResponse {
  row: FlightRow;
  proposal: ServiceStatusProposal;
}

// ── #23 / #24 candidates ───────────────────────────────────

export interface CandidatesRequest {
  role: AssignmentRole;
  /** When replacing: check as if this person had left */
  replacingAssignmentId?: number | null;
  level?: AssignmentLevel;
  includeIneligible?: boolean;
  limit?: number;
}

export interface CandidatesResponse {
  eligible: CandidateCheck[];
  ineligible: CandidateCheck[];
  counts: { eligible: number; eligibleWithOverlapWarn: number; ineligible: number };
  /** Only for role MECH when no Mech passes */
  csAsMechFallback: { available: number; staff: CandidateCheck[]; csStillEnoughForCrs: boolean } | null;
  /** Gate 8: true → offer the urgent search (#24) */
  noEligible: boolean;
}

export interface UrgentCandidatesRequest {
  role: AssignmentRole;
  neededFrom?: UtcDateTime;
  neededTo?: UtcDateTime;
  sources?: CandidateSource[];
}

export interface UrgentCandidatesResponse {
  tiers: { source: CandidateSource; candidates: CandidateCheck[]; emptyReason?: string | null }[];
  responseTargetMinutes: number;
}

// ── #25 / #26 solver ───────────────────────────────────────

export interface SolverProposalsRequest {
  /** Empty = every short segment of the flight */
  segmentIds?: number[];
  maxProposals?: number;
  maxFlightsTouched?: number;
}

export interface SolverProposalsResponse {
  /** First = recommended */
  proposals: SolverProposal[];
}

export interface ApplySolverProposalRequest {
  proposalToken: string;
  reason: Reason;
  overrideReasons?: OverrideReason[];
  dryRun?: boolean;
}

export interface ApplySolverProposalResponse {
  changes: AssignmentChange[];
  rows: FlightRow[];
  /** (not in spec) combined check, so a dryRun can be shown before confirming */
  checkResult?: CheckResult;
}

// ── #27–#30 assignments ────────────────────────────────────

export interface AddAssignmentRequest {
  segmentId: number;
  staffId: number;
  role: AssignmentRole;
  /** Today on the floor = ACTUAL · before confirmation = CONFIRMED · planner forecast = FORECAST */
  level: AssignmentLevel;
  reason?: Reason;
  note?: string;
  overrideReasons?: OverrideReason[];
  dryRun?: boolean;
}

export interface AddAssignmentResponse {
  assignment: Assignment;
  checkResult: CheckResult;
  impacts: Impact[];
  /** null on dryRun */
  change: AssignmentChange | null;
  approvalRequestId: number | null;
}

export interface ReassignRequest {
  rowVersion: number;
  newStaffId: number;
  /** From /roster/lookups/reason-codes?context=REASSIGN */
  reason: Reason;
  note?: string;
  /** Required once the work has started */
  handover?: { note?: string };
  /** Also apply the suggestions for the released person */
  applySuggestionsForReleased?: boolean;
  overrideReasons?: OverrideReason[];
  dryRun?: boolean;
}

export interface ReassignResponse {
  before: Assignment;
  after: Assignment;
  /** Check of the new person */
  checkResult: CheckResult;
  impacts: Impact[];
  noOtherFlightBecomesShort: boolean;
  handoverRecorded: boolean;
  /** null on dryRun */
  change: AssignmentChange | null;
}

export interface SwapPairInput {
  assignmentIdA: number;
  assignmentIdB: number;
  rowVersionA: number;
  rowVersionB: number;
}

export interface SwapRequest {
  flightIdA: number;
  flightIdB: number;
  /** dryRun with [] = the server proposes every swappable pair */
  pairs: SwapPairInput[];
  reason: Reason;
  note?: string;
  overrideReasons?: OverrideReason[];
  dryRun?: boolean;
}

export interface SwapPairResult {
  assignmentIdA: number;
  assignmentIdB: number;
  role: AssignmentRole;
  aToB: { staff: StaffRef; checkResult: CheckResult };
  bToA: { staff: StaffRef; checkResult: CheckResult };
  swappable: boolean;
}

export interface SwapResponse {
  pairs: SwapPairResult[];
  unswappableRoles: { role: AssignmentRole; reasonCodes: string[]; checkResult: CheckResult | null }[];
  impacts: Impact[];
  noOtherFlightBecomesShort: boolean;
  /** null on dryRun */
  change: AssignmentChange | null;
}

export interface RemoveAssignmentRequest {
  rowVersion: number;
  reason: Reason;
  /** Needed when the flight becomes short (WARN FLIGHT_BECOMES_SHORT) */
  overrideReasons?: OverrideReason[];
  handover?: { note?: string };
  dryRun?: boolean;
}

export interface RemoveAssignmentResponse {
  segmentStaffingAfter: StaffingSummary;
  impacts: Impact[];
  /** null on dryRun */
  change: AssignmentChange | null;
  /** (not in spec) the check that carries FLIGHT_BECOMES_SHORT */
  checkResult?: CheckResult;
}

// ── #31 / #32 forecast runs ────────────────────────────────

export interface ForecastRunRequest {
  stationCode: string;
  dateFrom: StationDate;
  dateTo: StationDate;
}

export type ForecastRunStatus = "QUEUED" | "RUNNING" | "DONE" | "FAILED";

export interface ForecastRunCreated {
  runId: number;
  status: ForecastRunStatus;
}

export interface ForecastRun {
  runId: number;
  status: ForecastRunStatus;
  createdAssignments: number | null;
  unfilledSegments: number | null;
  finishedAt: UtcDateTime | null;
}

// ── #33–#35 assign confirmations (26) ──────────────────────

export type ConfirmBlockStatus = "NOT_DUE" | "PENDING" | "OVERDUE" | "CONFIRMED" | "PARTIAL";

export interface AssignConfirmationBlock {
  blockId: number;
  teamId: number;
  teamName: string;
  dateFrom: StationDate;
  dateTo: StationDate;
  pattern: string[];
  status: ConfirmBlockStatus;
  /** Briefing time */
  dueAt: UtcDateTime;
  openIssues: number;
  confirmedAt: UtcDateTime | null;
  confirmedBy: StaffRef | null;
}

export interface AssignConfirmationsQuery {
  stationCode: string;
  teamId?: number;
}

export interface AssignConfirmations {
  blocks: AssignConfirmationBlock[];
}

export interface ConfirmSlot {
  role: AssignmentRole;
  assignmentId: number | null;
  staff: StaffRef | null;
  /** "Was: …" */
  forecastStaff: StaffRef | null;
  changedFromForecast: boolean;
}

export interface ConfirmDayRow {
  row: FlightRow;
  slots: ConfirmSlot[];
  statusCode: "READY" | "TIME_CHANGED" | "ADJUSTED" | "SHORT" | "WARN";
  params: Record<string, unknown>;
  ojtFollowing: StaffRef[];
}

export interface ConfirmDay {
  date: StationDate;
  shiftCode: string;
  shiftStart: string;
  shiftEnd: string;
  flights: number;
  assignedFlights: number;
  issues: number;
  changedFromForecast: number;
  dayStatus: "READY" | "ISSUES" | "CONFIRMED";
  rows: ConfirmDayRow[];
}

export interface ConfirmIssue {
  issueId: string;
  date: StationDate;
  type: "SHORT_FLIGHT" | "QUALIFICATION_EXPIRING" | "RULE_WARN";
  params: Record<string, unknown>;
  suggestion: { proposalId?: number; proposalToken?: string; kind: "SOLVER" | "REQUEST_OFF_DUTY" } | null;
}

export interface AssignConfirmationDetail {
  block: AssignConfirmationBlock;
  shiftLead: StaffRef | null;
  days: ConfirmDay[];
  issues: ConfirmIssue[];
  perPersonCounts: { staff: StaffRef; noteCodes: string[]; byDate: Record<StationDate, number> }[];
}

export interface ConfirmBlockRequest {
  /** BLOCK = confirm the whole block and tell the team · DAY = today only */
  scope: "BLOCK" | "DAY";
  date?: StationDate;
  overrideReasons?: OverrideReason[];
  note?: string;
}

export interface ConfirmBlockResponse {
  block: AssignConfirmationBlock;
  confirmedAssignments: number;
  change: AssignmentChange;
}

// ── #36–#38 assignment changes / acknowledgement ──────────

export interface AssignmentChangeSearchRequest {
  stationCode: string;
  date?: StationDate;
  onlyUnacknowledged?: boolean;
  onlyOverdue?: boolean;
  page?: number;
  perPage?: number;
}

export interface AssignmentChangePage {
  items: AssignmentChange[];
  page: number;
  perPage: number;
  total: number;
}

export interface MarkNotifiedRequest {
  staffId: number;
  channel: "LINE_MANUAL" | "PHONE";
  note?: string;
}

export interface AcknowledgeRequest {
  staffId: number;
}

export interface AcknowledgeResponse {
  acknowledgedAt: UtcDateTime;
}

// ── #39 POST /roster/flights (ad-hoc) ──────────────────────

export interface CreateAdHocFlightRequest {
  stationCode: string;
  airlineCode: string;
  arrivalFlightNo: string;
  departureFlightNo: string;
  registration?: string;
  aircraftTypeCodes: string[];
  engineCode?: string;
  sta: UtcDateTime;
  std: UtcDateTime;
  workType: WorkType;
  stand?: string;
  reason: Reason;
}

// ── #40 saved views ────────────────────────────────────────

export type SavedViewScope = "FLIGHT_ROSTER" | "PEOPLE" | "STATIONS";

export interface SavedView {
  viewId: number;
  scope: SavedViewScope;
  name: string;
  /** No fixed dates */
  filter: Partial<FlightFilter>;
  isDefault: boolean;
  searchAlias?: string | null;
}

export type SavedViewInput = Omit<SavedView, "viewId"> & { viewId?: number };
