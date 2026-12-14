/** Requests & events, and My Work (api-spec/03-requests-and-my-work.md). */
import type { CheckOutcome, CheckResult, OverrideReason, Reason, StationDate, UtcDateTime } from "../common/types";
import type { ShiftType } from "../schedule/types";

export type RequestType = "LEAVE" | "SWAP" | "OPEN_SHIFT" | "OT" | "CALLOUT" | "SCHEDULE_CHANGE";
export type RequestStatus = "PENDING" | "AUTO_APPROVED" | "APPROVED" | "REJECTED" | "CANCELLED" | "EXPIRED" | "COMPLETED";
export type QuickFilter = "ALL" | "URGENT" | "PENDING_APPROVAL" | "RULE_ISSUE";
/** Buttons the server lets this user press */
export type RequestAction =
  | "APPROVE" | "REJECT" | "CANCEL" | "RESPOND" | "OFFER" | "ASSIGN" | "CLOSE" | "CALL" | "PROGRESS"
  | "APPLY_SUGGESTION" | "CONFIRM_ACTUAL" | "EXPORT" | "SHARE_IMPACT" | "OPEN_URGENT";
export type RequestOrigin = "TECHNICIAN" | "PLANNER" | "DUTY_ENGINEER" | "SYSTEM_LEAVE" | "SYSTEM_AUTOROSTER" | "SYSTEM_ATTENDANCE" | "HUMAN_OS";
export type NeedRole = "B1" | "B2" | "MECH";

export interface CodeText {
  code: string;
  params: Record<string, string | number>;
}
export interface Person {
  staffId: number;
  shortName: string;
}
export interface Segment {
  start: string;
  end: string;
}

// ── Payloads (§1.2) ────────────────────────────────────────

export interface LeavePayload {
  leaveRef: string;
  staffId: number;
  leaveType: string;
  dates: StationDate[];
  days: number;
}
export interface SwapSide {
  staffId: number;
  date: StationDate;
  shiftCode: string;
}
export interface BeforeAfter {
  staffId: number;
  date: StationDate;
  before: string;
  after: string;
}
export interface SwapPayload {
  mode: "EXCHANGE";
  requester: SwapSide;
  counterparty: SwapSide;
  counterpartyResponse?: { decision: "ACCEPTED" | "DECLINED"; at: UtcDateTime; text?: string };
  autoApproveEligible: boolean;
  linkedMoves: { staffId: number; fromDate: StationDate; toDate: StationDate; reason: string }[];
  beforeAfter: BeforeAfter[];
}
export interface Requirement {
  role: NeedRole;
  aircraftTypeCode?: string;
}
export interface OpenShiftPayload {
  date: StationDate;
  shiftCode: string;
  slots: number;
  requirement: Requirement;
  createdFrom: "LEAVE" | "MANUAL" | "AUTOROSTER_GAP" | "CALLOUT";
  selectionMode: "PLANNER_PICK" | "FIRST_VALID";
  closesAt: UtcDateTime;
  offeredTo: { staffId: number; offeredAt: UtcDateTime; response: "NONE" | "INTERESTED" | "DECLINED" }[];
  fallback: string;
  filledBy?: { staffId: number; at: UtcDateTime }[];
}
export interface OtMetrics {
  otMonthBefore: number;
  otMonthAfter: number;
  ot7dNetOver48: number;
  ot7dCap: number;
  duty7d: number;
  duty7dCap: number;
  nextShift?: { date: StationDate; shiftCode: string; startAt: UtcDateTime };
  restBeforeNextMin?: number;
}
export interface OtPayload {
  planning: "PLANNED" | "UNPLANNED";
  kind: "EXTEND_SHIFT" | "CALL_IN_OFF_DUTY" | "ACTUAL_OVERRUN";
  staffId: number;
  date: StationDate;
  startAt: UtcDateTime;
  endAt: UtcDateTime;
  minutes: number;
  plannedMinutes?: number;
  actualMinutes?: number;
  cause: { flightId?: number; text: string };
  metrics: OtMetrics;
  exportStatus: "NOT_READY" | "QUEUED" | "SENT" | "FAILED";
}
export interface CalloutCallee {
  staffId: number;
  shortName?: string;
  sourceTier: 1 | 2 | 3 | 4;
  action: "REASSIGN" | "EXTEND_SHIFT" | "CALL_IN" | "REQUEST_STATION";
  calledAt: UtcDateTime;
  etaAt?: UtcDateTime;
  ackAt?: UtcDateTime;
  enRouteAt?: UtcDateTime;
  arrivedAt?: UtcDateTime;
  declinedAt?: UtcDateTime;
  releasedAt?: UtcDateTime;
  escalation?: { phoneDueAt: UtcDateTime; phoneCalledAt?: UtcDateTime };
  otRequestId?: number;
}
export type EventKind = "AOG" | "CALLOUT" | "SICK_LEAVE" | "EMERGENCY_LEAVE" | "DELAY" | "OTHER";
export interface Need extends Requirement {
  count: number;
}
export interface CalloutPayload {
  eventKind: EventKind;
  flightId?: number;
  registration?: string;
  aircraftTypeCode?: string;
  airlineCode?: string;
  bay?: string;
  defectText?: string;
  openedAt: UtcDateTime;
  responseTargetMin: number;
  needs: Need[];
  callees: CalloutCallee[];
  closedAt?: UtcDateTime;
  outcome?: CalloutOutcome;
}
export type CalloutOutcome = "RESOLVED" | "NO_STAFF_FOUND" | "CANCELLED_BY_OPS";
export interface ScheduleChangePayload {
  changes: { staffId: number; date: StationDate; fromShiftCode: string; toShiftCode: string }[];
  periodId: number;
  basedOnVersion: number;
}

// ── Request (00 §7.6 + 03 §1) ──────────────────────────────

interface RequestBase {
  requestId: number;
  requestNo: string;
  stationCode: string;
  requestedBy: Person | null;
  subjectStaffIds: number[];
  status: RequestStatus;
  stage: string;
  priority: "URGENT" | "NORMAL";
  ruleIssue: boolean;
  dateFrom: StationDate;
  dateTo: StationDate;
  dueAt?: UtcDateTime;
  approverRole?: "STATION_MANAGER" | "SHIFT_LEAD" | "PLANNER" | "SENIOR_MANAGER";
  origin: RequestOrigin;
  source: "PLATFORM" | "HUMAN_OS";
  sourceRef?: string;
  syncedAt?: UtcDateTime;
  reason?: Reason | null;
  createdAt: UtcDateTime;
  rowVersion: number;
}
export type RosterRequest = RequestBase &
  (
    | { type: "LEAVE"; payload: LeavePayload }
    | { type: "SWAP"; payload: SwapPayload }
    | { type: "OPEN_SHIFT"; payload: OpenShiftPayload }
    | { type: "OT"; payload: OtPayload }
    | { type: "CALLOUT"; payload: CalloutPayload }
    | { type: "SCHEDULE_CHANGE"; payload: ScheduleChangePayload }
  );
export type RequestOf<K extends RequestType> = Extract<RosterRequest, { type: K }>;

export interface RequestListItem {
  requestId: number;
  requestNo: string;
  type: RequestType;
  status: RequestStatus;
  stage: string;
  priority: "URGENT" | "NORMAL";
  ruleIssue: boolean;
  /** Not in the §3.1 sample; the screen needs it to group actual OT (screens/03 §2) */
  origin: RequestOrigin;
  stationCode: string;
  dateFrom: StationDate;
  dateTo: StationDate;
  title: CodeText;
  subtitle: CodeText | null;
  subjects: Person[];
  requestedBy: Person | null;
  createdAt: UtcDateTime;
  dueAt?: UtcDateTime;
  checkOutcome: CheckOutcome | null;
  needsMyAction: boolean;
  myActions: RequestAction[];
}
export interface RequestSearch {
  stationCodes: string[];
  types: RequestType[];
  quickFilter: QuickFilter;
  needsMyAction: boolean;
  scope: "STATION" | "MINE";
  q?: string;
  page?: number;
  perPage?: number;
}
export interface RequestSearchResult {
  items: RequestListItem[];
  counters: { byType: Record<string, number>; byQuick: Record<string, number>; needsMyAction: number };
}

export interface RequestSuggestion {
  suggestionId: string;
  kind: "REPLACE_NEXT_SHIFT" | "CREATE_OT" | "OPEN_URGENT_EVENT" | "AUTO_OPEN_SHIFT";
  params: Record<string, string | number>;
  checkResult?: CheckResult;
}
export interface RequestDetail {
  request: RosterRequest;
  title: CodeText;
  steps: { stage: string; state: "DONE" | "CURRENT" | "TODO"; at?: UtcDateTime }[];
  checkResult: CheckResult | null;
  checkIsStale: boolean;
  linked: { requestId: number; type: RequestType; relation: "CAUSED_BY" | "CAUSES" | "FOLLOW_UP"; requestNo: string; summary: CodeText }[];
  suggestions: RequestSuggestion[];
  history: { at: UtcDateTime; actorName: string; action: string; reason: Reason | null }[];
  myActions: RequestAction[];
  /** Short names of everyone the request mentions */
  people: Person[];
}

// ── Writes ─────────────────────────────────────────────────

export interface CheckedBody {
  dryRun: boolean;
  rowVersion?: number;
  reason?: Reason | null;
  overrideReasons?: OverrideReason[];
}
export interface CheckedResponse {
  request: RosterRequest | null;
  checkResult: CheckResult;
}
export interface SwapCreate extends CheckedBody {
  stationCode: string;
  requester: { staffId: number; date: StationDate };
  counterparty: { staffId: number; date: StationDate };
  counterpartyPreAccepted: boolean;
}
export interface SwapCreateResponse extends CheckedResponse {
  beforeAfter: BeforeAfter[];
  linkedMoves: SwapPayload["linkedMoves"];
  autoApproveEligible: boolean;
}
export interface SwapCandidate {
  staffId: number;
  shortName: string;
  teamName: string;
  theirDate: StationDate;
  theirShiftCode: string;
  outcome: CheckOutcome;
}
export interface OpenShiftCreate extends CheckedBody {
  stationCode: string;
  date: StationDate;
  shiftCode: string;
  slots: number;
  requirement: Requirement;
  closesAt: UtcDateTime;
  offerNow: boolean;
  linkedRequestId?: number | null;
}
export interface OpenShiftCreateResponse extends CheckedResponse {
  candidateCount: number;
}
export interface OtCreate extends CheckedBody {
  stationCode: string;
  planning: "PLANNED";
  kind: "EXTEND_SHIFT" | "CALL_IN_OFF_DUTY";
  staffId: number;
  startAt: UtcDateTime;
  endAt: UtcDateTime;
  cause: { flightId?: number; text: string };
  linkedRequestId?: number | null;
}
export interface OtActualItem {
  requestId: number;
  rowVersion: number;
  decision: "CONFIRM" | "REJECT";
  reason: Reason;
}
export interface UrgentCreate {
  stationCode: string;
  eventKind: EventKind;
  flightId?: number;
  registration?: string;
  bay?: string;
  defectText?: string;
  needs: Need[];
  responseTargetMin?: number;
  subjectStaffId?: number;
  linkedRequestId?: number | null;
  reason: Reason;
}
export interface ScheduleChangeCreate extends CheckedBody {
  stationCode: string;
  periodId: number;
  basedOnVersion: number;
  changes: { staffId: number; date: StationDate; toShiftCode: string; rowVersion?: number }[];
  linkedRequestId?: number | null;
}
export interface CallBody extends CheckedBody {
  callees: { staffId?: number; stationCode?: string; role?: NeedRole; action: CalloutCallee["action"]; etaAt?: UtcDateTime }[];
  skipTierReason: string | null;
}
export type ProgressEvent = "ACKNOWLEDGED" | "DECLINED" | "PHONE_CALLED" | "EN_ROUTE" | "ARRIVED" | "RELEASED";

// ── Candidates (§6.2) ──────────────────────────────────────

export interface OpenShiftCandidate {
  staffId: number;
  shortName: string;
  teamName: string;
  rank: number;
  recommended: boolean;
  fairness: { nightShiftsMonth: number; otMonthMin: number; restBeforeMin: number };
  offerResponse: "NONE" | "INTERESTED" | "DECLINED" | "NOT_OFFERED";
  availability: "AVAILABLE" | "ROTATED_AWAY" | "ON_LEAVE" | "IN_TRAINING";
  currentStationCode?: string;
  outcome: CheckOutcome;
  checkResult: CheckResult;
}
export interface CalloutCandidate {
  staffId?: number;
  shortName?: string;
  stationCode?: string;
  count?: number;
  role: NeedRole;
  sourceTier: 1 | 2 | 3 | 4;
  action: CalloutCallee["action"];
  restSinceLastDutyMin?: number | null;
  nextShiftImpact?: { date: StationDate; shiftCode: string };
  outcome?: CheckOutcome;
  checkResult?: CheckResult;
}
export interface CandidateList {
  items: OpenShiftCandidate[];
}
export interface CalloutCandidateList {
  tiers: { sourceTier: 1 | 2 | 3 | 4; code: string; searched: boolean; found: number; note?: { code: string } }[];
  items: CalloutCandidate[];
}

// ── Leave impact (§4.1) ────────────────────────────────────

export interface LeaveImpact {
  leave: {
    leaveRef: string;
    requestId: number;
    staff: { staffId: number; employeeNo: string; nameEn: string; teamName: string };
    leaveType: string;
    dates: StationDate[];
    days: number;
    humanOsStatus: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
    submittedAt: UtcDateTime;
    balance: { before: number; after: number } | null;
    blackout: { inBlackout: boolean; periodName?: string } | null;
    approverName: string | null;
    syncedAt: UtcDateTime;
  };
  affectedShifts: { date: StationDate; shiftCode: string }[];
  coverage: { date: StationDate; shiftCode: string; group: { role: string; aircraftTypeCode?: string; teamName?: string }; before: number; after: number; required: number; status: "OK" | "SHORT" }[];
  crsRemaining: { date: StationDate; shiftCode: string; aircraftTypeCode: string; b1: number; b2: number; flightsNeedingCrs: number }[];
  checkResult: CheckResult;
  plannedFollowUps: { kind: string; date: StationDate; shiftCode: string; requirement: Requirement }[];
  warnings?: string[];
  humanOsUrl: string | null;
}

// ── My Work (§11) ──────────────────────────────────────────

export interface MyFlight {
  flightId: number;
  assignmentId: number;
  role: string;
  arrivalFlightNo?: string;
  departureFlightNo?: string;
  aircraftTypeCode?: string;
  registration?: string;
  startAt: UtcDateTime;
  endAt: UtcDateTime;
  bay?: string;
  opsStatus: string;
  level: "FORECAST" | "CONFIRMED" | "ACTUAL";
  changeTag: "ASSIGNED_TO_YOU" | "TIME_CHANGED" | "NOT_SERVICED" | "REMOVED" | null;
  teammates: { shortName: string; role: string }[];
}
export type PendingAck =
  | { kind: "ASSIGNMENT_CHANGE" | "CALLOUT"; notificationId: number; summary: CodeText; changedBy: { shortName: string } | null; changedAt: UtcDateTime; reason: Reason | null; ackDueAt: UtcDateTime }
  | { kind: "ROSTER_VERSION"; periodId: number; version: number; periodLabel: string; dueAt: UtcDateTime; canReportProblem: boolean };
export interface MyDay {
  date: StationDate;
  shiftCode: string;
  type: ShiftType;
  segments?: Segment[];
  netMinutes?: number;
  trainingStatus?: "PENDING_CONFIRM" | "CONFIRMED";
}
export interface MyWork {
  me: { staffId: number; nameEn: string; position: string; teamName: string; stationCode: string; timezone: string };
  today: { date: StationDate; shiftCode: string; segments: Segment[]; isWorking: boolean };
  pendingAcks: PendingAck[];
  flightsToday: MyFlight[];
  next7Days: MyDay[];
  week: { dutyMinutes: number; netMinutes: number; ot7dNetOver48: number; ot7dCap: number };
  counts: { openShiftsAvailable: number; myOpenRequests: number; unreadNotifications: number };
  links: { humanOsLeaveUrl: string | null; calendarSubscription: boolean };
  dataFreshness: { humanOsSyncedAt: UtcDateTime };
}
export interface MyRoster {
  entries: (MyDay & { dutyMinutes: number; leave: { status: "APPROVED" | "PENDING" } | null; changedInVersion?: number })[];
  totals: { dutyMinutes: number; netMinutes: number; otMinutes: number; nightShifts: number };
}
export interface MyOpenShift {
  requestId: number;
  date: StationDate;
  shiftCode: string;
  segments: Segment[];
  requirement: Requirement;
  closesAt: UtcDateTime;
  selectionMode: "PLANNER_PICK" | "FIRST_VALID";
  myResponse: "NONE" | "INTERESTED" | "DECLINED";
  myCheck: CheckResult;
}
export interface MyNotification {
  id: number;
  template: string;
  payload: CodeText;
  ackRequired: boolean;
  createdAt: UtcDateTime;
  readAt: UtcDateTime | null;
  ackAt: UtcDateTime | null;
}
export type ProblemCategory = "LEAVE_MISSING" | "TRAINING_WRONG" | "SHIFT_WRONG" | "HOURS_CONCERN" | "OTHER";
export interface CalendarSubscription {
  icsUrl: string;
  createdAt: UtcDateTime;
}
