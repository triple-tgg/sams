/** Auto-roster view models (api-spec/02 §4, §9) */
import type { CheckResult, OverrideReason, StationDate, UtcDateTime } from "../common/types";
import type { VersionMetrics } from "../schedule/types";

export type RunStatus = "INPUT_CHECK" | "READY" | "QUEUED" | "COMPUTING" | "COMPLETED" | "FAILED" | "CANCELLED" | "ACCEPTED" | "STALE";
export type Params = Record<string, string | number>;
export interface InputCheckItem {
  code: string;
  level: "OK" | "WARN" | "BLOCK";
  params: Params;
}
export interface SoftWeight {
  ruleId: number;
  code: string;
  defaultWeight: number;
  weight: number;
}
export interface AutoRosterRun {
  runId: number;
  runNo: number;
  stationCode: string;
  startDate: StationDate;
  endDate: StationDate;
  basePeriodId: number;
  baseVersionNo: number;
  status: RunStatus;
  inputCheck: InputCheckItem[];
  inputCheckedAt: UtcDateTime;
  hardRules: { ruleId: number; code: string; version: number; sourceRef: string }[];
  softWeights: SoftWeight[];
  progress?: { pct: number; phase: string; startedAt: UtcDateTime; etaSec?: number };
  errorCode?: string;
  computedAt?: UtcDateTime;
  durationSec?: number;
  lockedCellCount: number;
  staffCount: number;
  turnaroundCount: number;
  acceptedVersionNo?: number;
  createdByName: string;
  createdAt: UtcDateTime;
  rowVersion: number;
}
export interface CreateRun {
  stationCode: string;
  periodId: number;
  startDate: StationDate;
  endDate: StationDate;
  baseVersionNo: number;
}
export interface Alternative {
  alternativeId: string;
  kind: "OT" | "CALL_IN" | "ROTATE_IN";
  staffId?: number;
  shortName?: string;
  otMinutes?: number;
  fromStationCode?: string;
  checkResult: CheckResult;
}
export interface UnresolvedSlot {
  slotId: string;
  date: StationDate;
  startAt: UtcDateTime;
  endAt: UtcDateTime;
  requirement: { category: string; aircraftTypeCode: string; crs: boolean; airlineCode: string };
  eligibleStaff: { staffId: number; shortName: string; blockedBy: string[] }[];
  alternatives: Alternative[];
}
export interface RunResult {
  runId: number;
  baseVersionNo: number;
  metrics: { base: VersionMetrics; solver: VersionMetrics };
  changedCellCount: number;
  unresolvedSlots: UnresolvedSlot[];
  nightDistribution: { staffId: number; shortName: string; employeeNo: string; cumulativePrevious: number; thisRun: number }[];
  teamNightAverage: number;
}
export interface RunChange {
  staffId: number;
  shortName: string;
  date: StationDate;
  before: string;
  after: string;
  reasonCodes: string[];
}
export interface AcceptRun {
  mode: "ALL" | "PARTIAL";
  include?: { staffIds: number[] };
  unresolvedDecisions: { slotId: string; alternativeId: string }[];
  expectedVersionNo: number;
  overrideReasons: OverrideReason[];
}
export interface AcceptResult {
  versionNo: number;
  appliedCellCount: number;
  skippedCellCount: number;
  checkResult: CheckResult;
}
