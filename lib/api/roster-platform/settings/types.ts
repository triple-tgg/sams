/** Roster settings types (api-spec/06 §5–§15). Durations are minutes, dates are "YYYY-MM-DD". */
import type { DataSource, OverrideReason, Reason, RosterRole, StationStatus } from "../common/types";

export type Params = Record<string, unknown>;

// ── Rules and weights ──────────────────────────────────────

export type RuleAction = "BLOCK" | "WARN" | "APPROVAL_REQUIRED" | "CALCULATE";
export type RuleOwner = "QA" | "HR" | "PLANNING";
export type RuleStatus = "DRAFT" | "PENDING_APPROVAL" | "ACTIVE" | "REJECTED" | "RETIRED";
export type RuleLayer = "ORG" | "COUNTRY" | "EMPLOYMENT_GROUP" | "STATION";

export interface ParamSpec {
  name: string;
  type: "INT" | "DECIMAL" | "BOOL" | "ENUM" | "TIME" | "CODE_LIST";
  unit?: "MIN" | "DAY" | "NIGHT" | "COUNT" | "PCT";
  strictness: "LOWER_IS_STRICTER" | "HIGHER_IS_STRICTER" | "NONE";
  required: boolean;
  /** ENUM choices */
  options?: string[];
}
export interface RuleTemplate {
  code: string;
  kind: "HARD" | "SOFT";
  paramsSchema: ParamSpec[];
  allowedActions: RuleAction[];
  isAvailable: boolean;
}
export interface RuleSet {
  ruleSetId: number;
  code: string;
  layer: RuleLayer;
  name: string;
  status: "DRAFT" | "ACTIVE";
}
export interface Rule {
  ruleId: number;
  code: string;
  name: string;
  template: string;
  kind: "HARD" | "SOFT";
  params: Params;
  action: RuleAction;
  ruleSetId: number;
  sourceRef: string;
  references: { ref: string; params: Params }[];
  ownerRole: RuleOwner;
  effectiveFrom: string;
  version: number;
  status: RuleStatus;
  isEnabled: boolean;
  proposedBy?: { userId: number; shortName: string } | null;
  approvedBy?: { userId: number; shortName: string } | null;
  approvedAt?: string | null;
  changeReason?: string;
  pendingInterpretation?: boolean;
  rowVersion: number;
}
export interface RuleItem extends Rule {
  pendingDraft?: Rule | null;
  canPropose: boolean;
  canApprove: boolean;
}
export interface RuleWrite {
  params: Params;
  action: RuleAction;
  effectiveFrom: string;
  changeReason: string;
  rowVersion: number;
  dryRun?: boolean;
}
export interface RuleCreate extends Omit<RuleWrite, "rowVersion" | "dryRun"> {
  ruleSetId: number;
  template: string;
  code: string;
  kind: "HARD";
  ownerRole: RuleOwner;
  sourceRef: string;
  references: { ref: string; params: Params }[];
}
export interface RuleImpact {
  draftRosters: { periodId: number; stationCode: string; month: string; newViolations: number }[];
  publishedRosters: { affected: boolean; reasonCode: string };
  manpower: { stationCode: string; csDelta: number; mechDelta: number }[];
  computedAt: string;
}
export interface EffectiveRules {
  ruleSetVersion: string;
  rules: {
    code: string;
    template: string;
    applied: { ruleId: number; version: number; layer: RuleLayer; params: Params; action: RuleAction; ownerRole: RuleOwner };
    candidates: { source: string; layer: RuleLayer; params: Params; isApplied: boolean }[];
    resolution: "STRICTEST" | "EMPLOYMENT_GROUP" | "MOST_SPECIFIC";
  }[];
}
export interface SoftWeights {
  rowVersion: number;
  items: { ruleCode: string; orgWeight: number; stationWeight: number | null; effectiveWeight: number }[];
}
export interface LooserThanSource {
  param: string;
  value: number;
  strictestRef: string;
  strictestValue: number;
}

// ── Shifts, patterns, exceptions ───────────────────────────

export type ShiftKind = "DAY" | "NIGHT" | "SPLIT";
export interface ShiftSetupCode {
  shiftCodeId: number;
  code: string;
  stationCode: string;
  name: string;
  type: ShiftKind;
  segments: { start: string; end: string }[];
  breakMinutes: number;
  dutyMinutes: number;
  netMinutes: number;
  crossesMidnight: boolean;
  handoverOverlapMin: number;
  countsAsPosition: boolean;
  effectiveFrom: string;
  source: "HUMAN_OS" | "PLATFORM";
  status: "ACTIVE" | "PENDING_HR" | "REJECTED" | "INACTIVE";
  pendingNote?: { code: string } | null;
  rowVersion: number;
}
export type ShiftWrite = Pick<ShiftSetupCode, "stationCode" | "code" | "name" | "type" | "segments" | "breakMinutes" | "handoverOverlapMin" | "countsAsPosition" | "effectiveFrom"> & { rowVersion?: number; dryRun?: boolean };
export interface SetupCheckItem {
  code: string;
  ok: boolean;
  severity?: "WARN" | "BLOCK";
  params?: Params;
}
export interface ShiftSetupCheck {
  items: SetupCheckItem[];
  manpowerImpact?: { shiftsPerPersonYear: { from: number; to: number }; csRequired: { from: number; to: number } } | null;
}
export interface PatternStats {
  shiftsPerWeek: number;
  netMinPerWeek: number;
  shiftsPerYear: number;
  minRestMin: number | null;
}
export interface RotationPattern {
  patternId: number;
  stationCode: string;
  name: string;
  cycleDays: number;
  days: { dayNo: number; shiftCode: string | null }[];
  activeMonths: number[];
  stats: PatternStats;
  usedByTeamIds: number[];
  rowVersion: number;
}
export type PatternWrite = Pick<RotationPattern, "stationCode" | "name" | "cycleDays" | "days" | "activeMonths"> & { rowVersion?: number; dryRun?: boolean };
export interface ShiftSetupDraft {
  shiftCodes: ShiftWrite[];
  patterns: PatternWrite[];
}
export interface RotationCalendar {
  days: string[];
  teams: { teamId: number; name: string; patternStartDay: number; cells: (string | null)[] }[];
  teamsPerShift: { date: string; counts: Record<string, number>; gap: boolean }[];
}
export type ExceptionKind = "ONLY_SHIFTS" | "NO_NIGHT" | "WEEKDAYS_ONLY" | "FOLLOW_MENTOR" | "USE_PATTERN";
export type ExceptionReason = "HEALTH" | "POSITION" | "PERSONAL" | "OJT" | "ROTATE";
export interface ShiftException {
  id: number;
  staffId: number;
  staff: { shortName: string; employeeNo: string };
  stationCode: string;
  rule: { kind: ExceptionKind; shiftCodes?: string[]; mentorStaffId?: number; patternId?: number; label?: string };
  from: string;
  to: string | null;
  reviewEveryMonths?: number | null;
  nextReviewDate?: string | null;
  /** null when the user may not see it (privacy) */
  reasonCode: ExceptionReason | null;
  approverRole: "HR" | "STATION_MANAGER" | "PLANNING";
  status: "PENDING" | "APPROVED" | "REJECTED" | "AUTO" | "EXPIRED";
  canApprove: boolean;
  rowVersion: number;
}
export interface ExceptionSummary {
  noNightCount: number;
  rotatingNightCount: number;
  noNightPct: number;
  thresholdPct: number;
  exceedsThreshold: boolean;
}
export interface ExceptionWrite {
  stationCode: string;
  staffId: number;
  rule: ShiftException["rule"];
  from: string;
  to: string | null;
  reviewEveryMonths?: number | null;
  nextReviewDate?: string | null;
  reasonCode: ExceptionReason;
  overrideReasons?: OverrideReason[];
  dryRun?: boolean;
}

// ── Teams ──────────────────────────────────────────────────

export interface TeamMember {
  staffId: number;
  shortName: string;
  role: "MEMBER" | "MENTOR" | "OJT";
  position: "CS" | "MECH";
  capabilities: string[];
  isActive: boolean;
  mentorStaffId?: number | null;
}
export interface SetupTeam {
  teamId: number;
  name: string;
  shiftLeadStaffId: number | null;
  rotationPatternId: number | null;
  patternStartDay: number;
  members: TeamMember[];
  capabilitySummary: { key: string; ok: boolean }[];
}
export interface TeamSetup {
  source: { phase: 1 | 2; source: DataSource; syncedAt: string };
  effectiveFrom: string;
  rowVersion: number;
  teams: SetupTeam[];
}
export interface TeamGap {
  teamId: number;
  code: string;
  severity: "WARN" | "BLOCK";
  params: Params;
}
export interface TeamCoverage {
  gaps: TeamGap[];
  /** Capability ticks for the teams that were sent */
  teams: { teamId: number; capabilitySummary: SetupTeam["capabilitySummary"] }[];
}
export interface TeamMove {
  staffId: number;
  fromTeamId: number;
  toTeamId: number;
}
export interface TeamSuggestion {
  suggestionId: string;
  moves: TeamMove[];
  resolves: string[];
  creates: string[];
}
export interface TeamSave {
  effectiveFrom: string;
  rowVersion: number;
  teams: { teamId: number; name: string; shiftLeadStaffId: number | null; rotationPatternId: number | null; patternStartDay: number; members: { staffId: number; role: TeamMember["role"] }[] }[];
  overrideReasons: OverrideReason[];
}
export interface TeamSaveResult {
  humanOsSync: "PROPOSED" | "SENT";
  rosterDraftsAffected: { periodId: number; month: string }[];
}

// ── Manning ────────────────────────────────────────────────

export type ManningLevel = "CUSTOMER_TYPE_WORK" | "CUSTOMER_WORK" | "STATION_WORK" | "ORG_DEFAULT";
export type ManningWorkType = "FULL_CRS" | "NIGHTSTOP" | "MARSHALLING" | "TOWING" | "ON_CALL";
export interface ManningStandard {
  id: number;
  level: ManningLevel;
  airlineCode: string | null;
  airlineName: string | null;
  aircraftTypeCode: string | null;
  stationCode: string | null;
  workType: ManningWorkType;
  b1: number;
  b2: number;
  mech: number;
  extraQualifications: string[];
  arriveBeforeStaMin: number;
  contractRef: string | null;
  status: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED";
  effectiveFrom: string;
  pendingChange?: ManningChange | null;
  canApprove: boolean;
  rowVersion: number;
}
export interface ManningChange {
  id: number;
  b1: number;
  b2: number;
  mech: number;
  extraQualifications: string[];
  arriveBeforeStaMin: number;
  effectiveFrom: string;
  status: "DRAFT" | "PENDING_APPROVAL";
  proposedBy: { userId: number; shortName: string };
  proposedAt: string;
  reason: string;
}
export interface ManningSearch {
  summary: { ruleCount: number; customerCount: number };
  alerts: { code: string; params: { airlineCode: string; stationCode: string; aircraftTypeCode: string; startDate: string; contractRef: string } }[];
  items: ManningStandard[];
}
export interface CommercialContract {
  contractRef: string;
  airlineCode: string;
  stationCode: string;
  scope: string[];
  validFrom: string;
  validTo: string | null;
  sla: { code: string };
  syncedAt: string;
}
export interface ManningDetail {
  standard: ManningStandard;
  history: { version: number; changes: string; by: string; at: string; reason: string; approvedBy: string | null }[];
  contract: CommercialContract | null;
}
export interface ManningWrite {
  b1: number;
  b2: number;
  mech: number;
  extraQualifications: string[];
  arriveBeforeStaMin: number;
  effectiveFrom: string;
  changeReason: string;
  rowVersion?: number;
  dryRun?: boolean;
}
export interface ManningCreate extends ManningWrite {
  level: ManningLevel;
  stationCode: string;
  airlineCode: string | null;
  aircraftTypeCode: string | null;
  workType: ManningWorkType;
  contractRef: string | null;
}
export interface ManningImpact {
  impact: { flightsPerWeek: number; shiftTypes: string[]; manpowerDelta: { cs: number; mech: number } };
}
export type ReviewStatus = "NOT_REVIEWED" | "CONTRACT_CHANGED" | "REVIEWED_USE_DEFAULT" | "NEEDS_SPECIFIC";
export interface DefaultCustomer {
  airlineCode: string;
  airlineName: string;
  flightsPerWeek: number;
  reviewStatus: ReviewStatus;
}

// ── Holidays ───────────────────────────────────────────────

export interface HolidayCalendar {
  countryCode: string;
  year: number;
  source: DataSource;
  syncedAt: string;
  holidays: { date: string | null; month: number; nameEn: string; isTentative: boolean }[];
}
export interface LeaveBlackout {
  id: number;
  countryCode: string;
  stationCodes: string[];
  type: "BLACKOUT" | "LIMITED";
  dateFrom: string | null;
  dateTo: string | null;
  holidayRef?: { code: string; daysBefore: number; daysAfter: number } | null;
  limit?: { perTeam: number } | null;
  reasonText: string;
  rowVersion: number;
}
export type BlackoutWrite = Omit<LeaveBlackout, "id" | "rowVersion"> & { rowVersion?: number };
export interface BlackoutResult {
  blackout: LeaveBlackout;
  affectedApprovedLeaves: { staffId: number; shortName: string; from: string; to: string }[];
}
export interface HolidayFairness {
  settings: { countryCode: string; maxPublicHolidaysPerPersonYear: number; noRepeatEnabled: boolean; lookbackYears: number; rowVersion: number };
  linkedSoftRule: { ruleCode: string; weight: number };
  topWorkers: { staffId: number; shortName: string; stationCode: string; days: number; overThreshold: boolean }[];
}

// ── Stations ───────────────────────────────────────────────

export type ApproverRole = "STATION_MANAGER" | "SHIFT_LEAD" | "LM_MANAGER" | "HUMAN_OS";
export interface StationProfile {
  master: { code: string; name: string; timezone: string; status: StationStatus; orgApprovals: { regulator: string; aircraftTypes: string[] }[]; stationManager: string | null };
  cycle: { type: "MONTHLY"; publishLeadDays: number; milestones: { draftByDay: number; approveByDay: number; publishByDay: number; acknowledgeByDay: number }; freezeDaysBeforeStart: number };
  approvers: { roster: ApproverRole; swap: ApproverRole; leave: "HUMAN_OS"; ot: ApproverRole | null };
  swapAutoApprove: { enabled: boolean };
  teamsSummary: { teamId: number; name: string; shiftLead: string | null; memberCount: number }[];
  patternSummary: { patternId: number; name: string }[];
  assignment: {
    forecastDays: number;
    confirmAt: "FIRST_DAY_OF_DUTY_BLOCK";
    mode: "PROPOSE_THEN_CONFIRM" | "CONFIRM_FIRST";
    briefingTimes: string[];
    standTravelMin: number;
    dutyEngineerEditWindow: { scope: "OWN_SHIFT" | "OWN_AND_NEXT_SHIFT"; maxHours: number };
    ruleBacked: { maxOverlapMin: { value: number; ruleId: number }; csAsMech: { value: string; ruleId: number } };
  };
  rotateAndEmergency: { maxOutbound: number; acceptFromStations: string[]; emergencySourceOrder: string[]; responseTimeMin: number; contactChain: string[] };
  rowVersion: number;
}
export type ProfileWrite = Pick<StationProfile, "cycle" | "approvers" | "swapAutoApprove" | "assignment" | "rotateAndEmergency" | "rowVersion">;
export interface StationSetupStatus {
  stationCode: string;
  status: StationStatus;
  overall: "COMPLETE" | "MISSING" | "NO_STAFF" | "PENDING_COMPLIANCE";
  missingCount?: number;
  items: { code: string; ok: boolean }[];
}

export type StepStatus = "NOT_STARTED" | "IN_PROGRESS" | "PENDING_APPROVAL" | "WAITING_EXTERNAL" | "DONE";
export interface SetupStep {
  stepNo: number;
  code: string;
  ownerRole: RosterRole;
  approverRole?: RosterRole | null;
  status: StepStatus;
  waitingFor?: { code: string } | null;
  notes?: string;
  updatedAt?: string | null;
}
export interface StationSetup {
  stationCode: string;
  countryCode: string;
  goLiveDate: string;
  stationStatus: StationStatus;
  steps: SetupStep[];
  completeness: { code: string; ok: boolean }[];
  devWork: { code: string; status: "NOT_NEEDED" | "REQUESTED" | "DONE" }[];
  canEditStep: number[];
  canApproveStep: number[];
  canActivate: boolean;
  /** Labour rule set of step 3 */
  ruleSetId: number | null;
  rowVersion: number;
}

// ── Roles ──────────────────────────────────────────────────

export type MatrixLevel = "NONE" | "VIEW" | "EDIT" | "APPROVE";
export interface PermissionMatrix {
  roles: { role: RosterRole; userCount: number }[];
  totalUsers: number;
  groups: { group: string; rows: { permissionCode: string; cells: Partial<Record<RosterRole, { level: MatrixLevel; ownStationOnly?: boolean }>> }[] }[];
}
export interface RoleAssignment {
  id: number;
  userId: number;
  userName: string;
  employeeNo: string | null;
  role: RosterRole;
  stationCodes: string[];
  isActing: boolean;
  validFrom: string | null;
  validTo: string | null;
  source: "SSO" | "PLATFORM";
  status: "PENDING_APPROVAL" | "ACTIVE" | "REJECTED" | "EXPIRED" | "REVOKED";
  requestedBy: number;
  canApprove: boolean;
  rowVersion: number;
}
export interface RoleCreate {
  userId: number;
  role: RosterRole;
  stationCodes: string[];
  isActing: boolean;
  validFrom: string | null;
  validTo: string | null;
  reason: Reason;
}

// ── Data sync ──────────────────────────────────────────────

export interface SourceStatus {
  source: DataSource;
  feedName: string;
  direction: "INBOUND" | "OUTBOUND" | "BOTH";
  lastInboundAt: string | null;
  lastOutbound: { at: string; ref: string } | null;
  status: "OK" | "STALE" | "ERROR" | "NOT_CONNECTED";
  staleSubFeeds?: { feed: string; lastAt: string }[];
  openIssues: number;
  impact?: { code: string; params: Record<string, string | number> } | null;
}
export interface DataIssue {
  id: number;
  source: DataSource;
  ownerTeam: string;
  issueCode: string;
  detail: Record<string, string | number>;
  impact: { code: string; params: Record<string, string | number> };
  affectsCurrentWeek: boolean;
  detectedAt: string;
  status: "OPEN" | "NOTIFIED" | "RESOLVED";
  notifiedAt: string | null;
  notifyCount: number;
  fixedAtSourceAt: string | null;
  links: { kind: "STAFF" | "FLIGHTS"; href: string }[];
}
export interface IssueSearch {
  sources: DataSource[];
  affectsCurrentWeekOnly: boolean;
  hideResolved: boolean;
}
export interface IssueList {
  items: DataIssue[];
  facets: { bySource: Record<string, number> };
}
export interface IssueDetail extends DataIssue {
  history: { at: string; action: "DETECTED" | "NOTIFIED" | "NOTE" | "FIXED_AT_SOURCE" | "RESOLVED"; by: string | null; text?: string }[];
}

// ── Notifications and glossary ─────────────────────────────

export type NotifyChannel = "EMAIL" | "CALENDAR" | "WEB" | "LINE";
export type ChannelState = "ON" | "OFF" | "PHASE_1";
export interface MessageTypeSetting {
  type: string;
  recipients: string;
  channels: Record<NotifyChannel, ChannelState>;
  dutyEngineerRelay: boolean;
  ackRequired: boolean;
  ackWithinMin: number | null;
}
export interface NotificationSettings {
  messageTypes: MessageTypeSetting[];
  escalation: { remindDutyEngineerAfterMin: number; callAfterMin: number; quietHours: { from: string; to: string } };
  line: { officialAccountStatus: "PENDING_IT_PDPA" | "READY" };
  rowVersion: number;
}
export interface Dispatch {
  dispatchId: string;
  stationCode: string;
  at: string;
  type: string;
  recipientName: string;
  payload: { subject: string };
  deliveries: { channel: NotifyChannel | "PHONE"; deliveryMode: "AUTO" | "MANUAL"; recordedBy?: { shortName: string } | null }[];
  ack: { required: boolean; ackAt: string | null; ackCount: { acked: number; total: number } | null };
  escalation: { kind: "CALLED" | "ARRIVED"; at: string }[];
}
export interface ManualDelivery {
  channel: "LINE" | "PHONE";
  kind: "NOTIFIED" | "CALLED" | "ARRIVED";
  at: string;
  note: string;
}
export interface Glossary {
  owner: string;
  updatedAt: string;
  sections: { key: string; title: Record<string, string>; entries: { key: string; anchor: string; term: Record<string, string>; definition: Record<string, string>; pending: { owner: string } | null }[] }[];
}

// ── Countries and employment groups (S-59–S-62) ────────────

export interface Country {
  code: string;
  name: string;
  timezone: string;
  regulator: string;
  privacyLaw: string;
  laborRuleSet: { ruleSetId: number; status: RuleSet["status"]; summary: { normalDailyMin: number | null; normalWeeklyMin: number | null; otCap7dMin: number | null } } | null;
  holidayCalendar: { calendarId: number; year: number; status: "IMPORTED" | "NOT_IMPORTED"; source: string } | null;
  stationCodes: string[];
  rowVersion: number;
}
export type CountryWrite = Pick<Country, "code" | "name" | "timezone" | "regulator" | "privacyLaw"> & { laborRuleSetId: number | null; rowVersion?: number };
export interface EmploymentGroup {
  id: number;
  code: string;
  name: string;
  countryCode: string;
  laborRuleSetId: number | null;
  holidayCalendarId: number | null;
  employerName?: string;
  status: "ACTIVE" | "PENDING_DECISION";
  staffCount: number;
  rowVersion: number;
}
export type EmploymentGroupWrite = Omit<EmploymentGroup, "id" | "staffCount" | "rowVersion"> & { rowVersion?: number };
