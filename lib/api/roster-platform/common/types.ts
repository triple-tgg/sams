/**
 * Shared Roster Platform API types.
 * Source of truth: documents/roster-platform/api-spec/00-conventions-and-data-model.md (v0.2).
 * Module-specific view models live in their own folder under lib/api/roster-platform/.
 *
 * Conventions: date-times are UTC ISO strings ending in "Z"; date-only values are
 * station dates "YYYY-MM-DD"; durations are minutes; shift times are "HH:mm" station time.
 */

// ── Envelope ────────────────────────────────────────────────

export interface RosterEnvelope<T> {
  message: "success" | "error" | string;
  responseData: T;
  error: string;
  errorCode?: RosterErrorCode | string;
  page?: number;
  perPage?: number;
  total?: number;
}

export interface Paged<T> {
  items: T[];
  page: number;
  perPage: number;
  total: number;
}

export interface PageRequest {
  page?: number;
  perPage?: number;
  sort?: { field: string; dir: "asc" | "desc" }[];
}

/** UTC date-time, ISO 8601 with "Z" */
export type UtcDateTime = string;
/** Station-local date "YYYY-MM-DD" */
export type StationDate = string;

export type RosterErrorCode =
  | "VALIDATION_FAILED"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "SELF_APPROVAL_NOT_ALLOWED"
  | "NOT_FOUND"
  | "VERSION_CONFLICT"
  | "READ_ONLY_SOURCE"
  | "FROZEN_PERIOD"
  | "INVALID_STATE"
  | "OUTSIDE_DUTY_WINDOW"
  | "EXPIRED"
  | "RULE_BLOCKED"
  | "OVERRIDE_REASON_REQUIRED"
  | "RULE_OWNER_ONLY"
  | "RULE_LOOSER_THAN_SOURCE"
  | "IN_USE"
  | "STATION_SETUP_INCOMPLETE"
  | "STEP_INCOMPLETE"
  | "CHANNEL_NOT_AVAILABLE"
  | "EXPORT_TOO_LARGE"
  | "RATE_LIMITED"
  | "UPSTREAM_UNAVAILABLE";

// ── Data ownership ──────────────────────────────────────────

export type DataSource = "HUMAN_OS" | "QA" | "TRAINING" | "AOG" | "COMMERCIAL" | "MRO" | "PLATFORM";

export interface SourceStamp {
  source: DataSource;
  sourceRef?: string;
  syncedAt?: UtcDateTime;
}

export interface Reason {
  code: string;
  text?: string;
}

// ── Rule check (one engine, used by every write) ────────────

export type CheckOutcome = "PASS" | "WARN" | "APPROVAL_REQUIRED" | "BLOCK";
export type CheckSeverity = "INFO" | "WARN" | "APPROVAL_REQUIRED" | "BLOCK";

export interface CheckItem {
  /** Qualification gate 0–8 (spec §5.3); null for schedule / hours rules */
  gate: number | null;
  ruleCode: string;
  ruleId?: number;
  ruleVersion?: number;
  severity: CheckSeverity;
  staffId?: number;
  date?: StationDate;
  /** Raw numbers; the UI builds the sentence (no server text) */
  params?: Record<string, unknown>;
  source?: string;
  canOverrideWithReason: boolean;
}

export interface CheckResult {
  outcome: CheckOutcome;
  ruleSetVersion: string;
  checkedAt: UtcDateTime;
  items: CheckItem[];
}

export interface OverrideReason {
  ruleCode: string;
  reasonCode: string;
  text?: string;
}

// ── Places ──────────────────────────────────────────────────

export type StationStatus = "ACTIVE" | "SETUP" | "PENDING_APPROVAL" | "INACTIVE";

export interface Station {
  code: string;
  name: string;
  countryCode: string;
  /** IANA zone, e.g. "Asia/Bangkok" */
  timezone: string;
  status: StationStatus;
  goLiveDate?: StationDate;
}

// ── Roles and access ────────────────────────────────────────

export type RosterRole =
  | "PLANNER"
  | "STATION_MANAGER"
  | "SHIFT_LEAD"
  | "QA"
  | "HR"
  | "TRAINING"
  | "COMMERCIAL"
  | "EXECUTIVE"
  | "TECHNICIAN"
  | "LM_MANAGER"
  | "SENIOR_MANAGER"
  | "COMPLIANCE"
  | "IT_ADMIN";

export interface RoleGrant {
  role: RosterRole;
  /** "*" = all stations */
  stationCodes: string[];
  isActing: boolean;
  validFrom: StationDate | null;
  /** Acting role end date */
  validTo: StationDate | null;
  source: "SSO" | "PLATFORM";
}

/** Action-level permission (06 appendix A), scoped to stations */
export interface PermissionGrant {
  code: string;
  stationCodes: string[];
  /** For approvals limited to rules / assumptions owned by these roles */
  ownerRoles?: string[];
  steps?: string[];
  categories?: string[];
}

export type TimeDisplay = "LT" | "UTC";

export interface RosterPreferences {
  lang: "en" | "th";
  timeDisplay: TimeDisplay;
  defaultStationCode: string | null;
  landing?: string;
}

/** GET /roster/me (06 S-01) */
export interface RosterMe {
  user: { userId: number; staffId: number | null; employeeNo: string | null; nameTh?: string; nameEn: string };
  roles: RoleGrant[];
  permissions: PermissionGrant[];
  /** SAMS menu permissions, same as the existing permission system */
  menus: { menuCode: string; canView: boolean; canCreate: boolean; canEdit: boolean; canDelete: boolean; canExport: boolean }[];
  preferences: RosterPreferences;
  viewLabel: string;
}
