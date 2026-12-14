// Mock of manpower planning: the numbers every screen shares (assumptions, plans, plan lines). Mock mode only; all data is made up.
import { mockError } from "../common/mockServer";
import { MOCK_ME, STATION_PROFILES, nowIso, staffOf } from "../flight-roster/mockData";
import type * as T from "./types";

export const ME = MOCK_ME.user.nameEn;
export const OTHER = "Siriporn P.";
export const notFound = () => mockError(404, "NOT_FOUND", "Not found");
export const conflict = () => mockError(409, "VERSION_CONFLICT", "Changed by someone else");
export const wrongState = () => mockError(409, "INVALID_STATE", "Not possible in this state");
export const invalid = (field: string) => mockError(400, "VALIDATION_FAILED", `Check ${field}`, { field });
export const selfApproval = () => mockError(403, "SELF_APPROVAL_NOT_ALLOWED", "You sent this");
let seq = 1000;
export const nextId = () => ++seq;

export const STATIONS = ["BKK", "DMK", "HKT", "CNX", "HDY", "KBV", "CEI"].filter((s) => STATION_PROFILES[s]);
export const POSITIONS: T.Position[] = ["CS", "MECH"];
export const addMonth = (m: string, n: number) => {
  const i = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
};
export const monthsOf = (from: string, to: string) => {
  const out: string[] = [];
  for (let m = from; m <= to && out.length < 60; m = addMonth(m, 1)) out.push(m);
  return out;
};
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const statusOf = (gap: number): T.GapStatus => (gap > 1 ? "OK" : gap >= 0 ? "TIGHT" : gap > -3 ? "SHORT" : "SEVERE");

// ── Assumptions the numbers use ────────────────────────────

export type MValue = T.AssumptionValue & { group: T.AssumptionGroup };
export const values: MValue[] = [];
let valueId = 300;
/** Keys start with the prefix of their group (api-spec/05 §11.2) */
const PREFIX: Record<T.AssumptionGroup, string> = { SHIFT_PATTERN: "SHIFT_PATTERN", DEMAND_DRIVER: "DEMAND", ALLOWANCE: "ALLOWANCE", LEAD_TIME: "LEAD_TIME", COUNTING_RULE: "COUNT", ALERT_THRESHOLD: "ALERT" };
const val = (group: T.AssumptionGroup, key: string, ownerRole: T.Owner, value: T.AssumptionRaw, extra: Partial<MValue> = {}) =>
  values.push({ valueId: ++valueId, group, key: `${PREFIX[group]}.${key}`, scope: {}, value, valueType: typeof value === "number" || value === null ? "NUMBER" : typeof value === "string" ? "ENUM" : "OBJECT", ownerRole, status: "CONFIRMED", editable: true, ...extra });

for (const s of STATIONS) {
  const single = STATION_PROFILES[s].flightsPerDay < 6;
  val("SHIFT_PATTERN", "SHIFTS", "PLANNING", { codes: single ? "D" : "D · N", times: single ? "08:00–20:00" : "07:00–19:00 · 19:00–07:00", hours: 12 }, { scope: { stationCode: s }, editable: false, ...(single ? { note: { code: "SINGLE_SHIFT" } } : {}) });
  val("SHIFT_PATTERN", "ROTATION", "PLANNING", single ? "4W4O" : "2D2N4O", { scope: { stationCode: s }, options: ["2D2N4O", "4W4O", "5W2O"] });
}
val("SHIFT_PATTERN", "HANDOVER_OVERLAP_MIN", "PLANNING", 30, { unit: "MINUTES" });
val("DEMAND_DRIVER", "CONFIRMED_SCHEDULE", "COMMERCIAL", { from: "2026-12", to: "2027-06" }, { editable: false });
val("DEMAND_DRIVER", "FORECAST_GROWTH_PCT", "COMMERCIAL", 5, { unit: "PERCENT" });
val("DEMAND_DRIVER", "MANNING_STANDARD_REF", "PLANNING", { rules: 38 }, { editable: false });
val("DEMAND_DRIVER", "CONTRACT_EVENT", "COMMERCIAL", { airline: "XEA", from: "2027-03", flights: 2 }, { editable: false, scope: { stationCode: "BKK" } });
val("DEMAND_DRIVER", "CONTRACT_EVENT", "COMMERCIAL", { airline: "XTA", from: "2027-09", flights: -1 }, { editable: false, scope: { stationCode: "BKK" } });
const SEASON: Record<string, string> = { BKK: "HHNNLLNNNHHH", HKT: "HHHNLLLLLNHH" };
for (const s of STATIONS) val("DEMAND_DRIVER", "SEASONALITY", "PLANNING", Object.fromEntries([...(SEASON[s] ?? "HHNNLLLLNNHH")].map((c, i) => [String(i + 1).padStart(2, "0"), { H: "HIGH", N: "NORMAL", L: "LOW" }[c]!])), { scope: { stationCode: s }, valueType: "MONTH_ENUM_MAP", options: ["HIGH", "NORMAL", "LOW"] });
const ALLOW: [string, T.Owner, number | null, number | null, [number, number]?][] = [["VACATION", "HR", 6, 6, [6, 6]], ["SICK", "HR", 10, 10, [9.6, 9.8]], ["BUSINESS", "HR", 3, 3, [3, 2.9]], ["PUBLIC_HOLIDAY", "HR", null, null], ["RECURRENT_TRAINING", "TRAINING", 20, 14, [27.7, 14.2]], ["OTHER", "HR", 11, 11, [10.5, 10.4]]];
for (const [key, owner, cs, mech, actual] of ALLOW)
  POSITIONS.forEach((position, i) => {
    const value = i ? mech : cs;
    const real = actual?.[i];
    val("ALLOWANCE", key, owner, value, { scope: { position }, unit: "DAYS_PER_PERSON_YEAR", status: value === null ? "AWAITING_OWNER_INPUT" : "CONFIRMED", actual: real === undefined ? null : { value: real, source: key === "RECURRENT_TRAINING" ? "TRAINING" : "HUMAN_OS" }, deviationExceeded: real !== undefined && value !== null && Math.abs(real - value) / value > 0.1 });
  });
for (const [key, owner, n, unit, real] of [["RECRUIT_CS", "HR", 2, "MONTHS", 2.5], ["RECRUIT_MECH", "HR", 1.5, "MONTHS", 1.5], ["ORIENTATION", "HR", 3, "WEEKS", 3], ["AIRPORT_PASS", "HR", 2, "WEEKS", 2], ["TYPE_COURSE", "TRAINING", 2, "MONTHS", 2], ["OJT", "TRAINING", 1, "MONTHS", 1], ["COMPANY_AUTH", "QA", 2, "WEEKS", 3], ["CUSTOMER_AUTH", "QA", 1, "MONTHS", 1]] as [string, T.Owner, number, string, number][])
  val("LEAD_TIME", key, owner, n, { unit, actual: { value: real, source: "HUMAN_OS" }, deviationExceeded: real > n, ...(key === "AIRPORT_PASS" ? { note: { code: "PARALLEL" } } : {}) });
for (const [key, owner, v, options] of [["DUAL_ROLE", "PLANNING", "PRIMARY_POSITION", ["PRIMARY_POSITION", "BOTH"]], ["ROTATE", "PLANNING", "HEADCOUNT_HOME_READINESS_DEST", ["HEADCOUNT_HOME_READINESS_DEST", "DESTINATION"]], ["LONG_LEAVE_OVER_30D", "HR", "EXCLUDE_DURING_LEAVE", ["EXCLUDE_DURING_LEAVE", "INCLUDE"]], ["PROBATION", "HR", "AS_MECH", ["AS_MECH", "EXCLUDE"]], ["AMEL_WITHOUT_AUTH", "HR", "AS_MECH_CS_PIPELINE", ["AS_MECH_CS_PIPELINE", "AS_CS"]], ["RESIGNED", "HR", "UNTIL_LAST_DAY", ["UNTIL_LAST_DAY", "FROM_NOTICE"]]] as [string, T.Owner, string, string[]][])
  val("COUNTING_RULE", key, owner, v, { options });
for (const [key, v, unit, recipients] of [["TIGHT_MARGIN", 1, "PERSONS", ["PLANNER"]], ["SEVERE_SHORTAGE", 3, "PERSONS", ["PLANNER", "LM_MANAGER"]], ["ROTATE_CONTINUOUS_MONTHS", 3, "MONTHS", ["PLANNER", "HR"]], ["LEAD_TIME_ADVANCE_WEEKS", 4, "WEEKS", ["PLANNER", "HR"]], ["ACTUAL_DEVIATION_PCT", 10, "PERCENT", ["PLANNER"]], ["ASSUMPTION_REVIEW_MONTHS", 12, "MONTHS", ["PLANNER"]], ["SINGLE_SHIFT_OUTSIDE_FLIGHTS_PER_WEEK", 4, "FLIGHTS_PER_WEEK", ["PLANNER", "STATION_MANAGER"]], ["TRAINING_EXPIRY_DAYS", 45, "DAYS", ["TRAINING"]], ["SMS_EXPIRY_DAYS", 30, "DAYS", ["TRAINING"]], ["PRODUCTION_PLAN_STALE_DAYS", 7, "DAYS", ["PLANNER"]], ["AOG_MISMATCH_PCT", 10, "PERCENT", ["PLANNER", "COMMERCIAL"]], ["TREND_CHANGE_PCT", 10, "PERCENT", ["PLANNER"]]] as [string, number, string, string[]][])
  val("ALERT_THRESHOLD", key, "PLANNING", v, { unit, recipients });

export const SHIFTS_PER_YEAR = 182;
export const allowanceDays = (position: T.Position, override: Map<number, T.AssumptionRaw> = new Map()) => sum(values.filter((v) => v.group === "ALLOWANCE" && v.scope.position === position).map((v) => Number(override.has(v.valueId) ? override.get(v.valueId) : v.value) || 0));
const shiftsPerWeek = (s: string, override: Map<number, T.AssumptionRaw>) => {
  const v = values.find((x) => x.key === "SHIFT_PATTERN.ROTATION" && x.scope.stationCode === s);
  return v && (override.get(v.valueId) ?? v.value) === "5W2O" ? 5 : 3.5;
};

// ── Required and available ─────────────────────────────────

export const homeCount = (s: string, p: T.Position) => staffOf(s).filter((x) => x.position === p).length;
const SEASON_PCT = [0.05, 0.05, 0.02, -0.04, -0.08, -0.08, -0.04, -0.04, 0, 0.05, 0.08, 0.1];
const BIAS: Record<string, number> = { BKK: 0.06, HKT: -0.1, CNX: -0.05, DMK: 0 };
export function derive(s: string, p: T.Position, m: string, override: Map<number, T.AssumptionRaw> = new Map()): T.SummaryCard["derivation"] & { required: number } {
  const growth = 1 + (+m.slice(0, 4) - 2027) * 0.05;
  const positionsPerDay = Math.max(1, Math.round((homeCount(s, p) * (1 + SEASON_PCT[+m.slice(5) - 1] + (BIAS[s] ?? 0)) * growth) / (1.28 * 2)));
  const single = STATION_PROFILES[s]?.flightsPerDay < 6;
  const perWeek = shiftsPerWeek(s, override);
  const rosterStaff = Math.ceil((positionsPerDay * 7) / perWeek);
  const allowancePct = Math.round((allowanceDays(p, override) / SHIFTS_PER_YEAR) * 1000) / 10;
  const requiredRaw = Math.round(rosterStaff * (1 + allowancePct / 100) * 100) / 100;
  const day = Math.floor(positionsPerDay / 2);
  return { positionsPerDay, positionsByShift: single ? [{ shiftCode: "D", positions: positionsPerDay }] : [{ shiftCode: "D", positions: day }, { shiftCode: "N", positions: positionsPerDay - day }], daysPerWeek: 7, shiftsPerPersonPerWeek: perWeek, rosterStaff, allowancePct, requiredRaw, required: Math.round(requiredRaw) };
}
const KNOWN: { s: string; p: T.Position; m: string; n: number; code: string }[] = [
  { s: "BKK", p: "CS", m: "2027-02", n: 2, code: "NEW_JOINER" },
  { s: "BKK", p: "CS", m: "2027-06", n: -1, code: "RESIGNED" },
  { s: "BKK", p: "MECH", m: "2027-04", n: -1, code: "LONG_LEAVE" },
  { s: "HKT", p: "MECH", m: "2027-05", n: 1, code: "NEW_JOINER" },
];
export const knownAt = (s: string, p: T.Position, m: string) => KNOWN.filter((k) => k.s === s && k.p === p && k.m === m);
export const knownTotal = (s: string, p: T.Position, m: string) => sum(KNOWN.filter((k) => k.s === s && k.p === p && k.m <= m).map((k) => k.n));

// ── Plans and lines ────────────────────────────────────────

export interface MLine extends Omit<T.PlanLine, "canEdit" | "canName" | "relation" | "dependencies" | "locked"> {
  planId: number;
}
export interface MPlan extends Omit<T.ManpowerPlan, "allowedActions"> {
  submittedBy?: string;
  calcUntil?: number;
}
const plan = (planId: number, planYear: number, version: number, status: T.PlanStatus, extra: Partial<MPlan> = {}): MPlan => ({ planId, planYear, version, status, horizonFrom: `${planYear}-01`, horizonTo: `${planYear + 2}-12`, calcStatus: "UP_TO_DATE", calculatedAt: nowIso(), rowVersion: 1, ...extra });
export const plans: MPlan[] = [plan(31, 2027, 1, "APPROVED"), plan(32, 2027, 2, "DRAFT"), plan(33, 2028, 1, "PENDING_APPROVAL", { submittedBy: OTHER })];
export const planById = (id: string | number) => {
  const p = plans.find((x) => x.planId === Number(id));
  if (p?.calcUntil && Date.now() > p.calcUntil) Object.assign(p, { calcUntil: undefined, calcStatus: "UP_TO_DATE", calculatedAt: nowIso() });
  return p;
};
export const isEditable = (planId: number) => planById(planId)?.status === "DRAFT";
export const recalculate = (p: MPlan) => Object.assign(p, { calcStatus: "CALCULATING", calcUntil: Date.now() + 5000 });

export const lines: MLine[] = [];
export function addLine(l: Partial<MLine> & Pick<MLine, "planId" | "stationCode" | "position" | "kind" | "startMonth">): MLine {
  const line: MLine = { lineId: nextId(), quantity: 1, status: "PLANNED", assignees: [], notes: [], rowVersion: 1, ...l };
  lines.push(line);
  return line;
}
for (const planId of [31, 32]) {
  const b = { planId, stationCode: "BKK", position: "CS" as const };
  addLine({ ...b, kind: "HIRE", quantity: 2, startMonth: "2027-03", licenseCategory: "B1", aircraftTypeCode: "A320" });
  addLine({ ...b, kind: "HIRE", quantity: 2, startMonth: "2027-10", licenseCategory: "B1", aircraftTypeCode: "A320" });
  const [a, c] = staffOf("BKK").filter((s) => s.position === "MECH");
  addLine({ ...b, kind: "TYPE_COURSE", quantity: 2, startMonth: "2027-04", aircraftTypeCode: "A320", status: "CONFIRMED", assignees: [a, c].map((s) => ({ assigneeId: nextId(), staffId: s.staffId, name: s.nameEn, employeeNo: s.employeeNo, detail: "Course ends 20 Mar 2027" })), notes: [{ noteId: nextId(), text: "Training confirmed two seats in the March round.", authorName: OTHER, isMine: false, createdAt: "2026-11-18T03:00:00Z" }] });
  addLine({ ...b, kind: "TYPE_COURSE", quantity: 2, startMonth: "2027-11", aircraftTypeCode: "B38M" });
  const h = staffOf("HKT").find((s) => s.position === "CS")!;
  addLine({ ...b, kind: "ROTATE", startMonth: "2027-05", endMonth: "2027-06", startDate: "2027-05-01", endDate: "2027-06-30", fromStationCode: "HKT", toStationCode: "BKK", assignees: [{ assigneeId: nextId(), staffId: h.staffId, name: h.nameEn, employeeNo: h.employeeNo }] });
  addLine({ ...b, position: "MECH", kind: "HIRE", quantity: 3, startMonth: "2027-04" });
}

/** A line's effect on one station in one month */
export function effect(l: MLine, s: string, m: string): number {
  if (l.status === "CANCELLED" || l.startMonth > m) return 0;
  if (l.kind === "ROTATE") return l.endMonth && l.endMonth < m ? 0 : l.toStationCode === s ? l.quantity : l.fromStationCode === s ? -l.quantity : 0;
  if (l.kind === "TRANSFER") return l.toStationCode === s ? 1 : l.fromStationCode === s ? -1 : 0;
  return l.stationCode === s ? l.quantity : 0;
}
const onPlan = (l: MLine, planId: number, p: T.Position) => l.planId === planId && l.position === p;
const ordered = (l: MLine) => l.kind === "TRANSFER" && l.status === "LOCKED";
export const noAction = (planId: number, s: string, p: T.Position, m: string) => homeCount(s, p) + knownTotal(s, p, m) + sum(lines.filter((l) => onPlan(l, planId, p) && ordered(l)).map((l) => effect(l, s, m)));
export const afterPlan = (planId: number, s: string, p: T.Position, m: string, list = lines) => homeCount(s, p) + knownTotal(s, p, m) + sum(list.filter((l) => onPlan(l, planId, p)).map((l) => effect(l, s, m)));
/** A line shows at the stations it adds to or takes from */
export const touches = (l: MLine, s: string) => (l.kind === "ROTATE" || l.kind === "TRANSFER" ? l.toStationCode === s || l.fromStationCode === s : l.stationCode === s);
export const linesAt = (planId: number, s: string, p: T.Position) => lines.filter((l) => onPlan(l, planId, p) && l.status !== "CANCELLED" && touches(l, s));

export function figure(planId: number, s: string, pos: T.PositionFilter, m: string): T.FigureCell {
  const ps = pos === "TOTAL" ? POSITIONS : [pos];
  const required = sum(ps.map((p) => derive(s, p, m).required));
  const available = sum(ps.map((p) => afterPlan(planId, s, p, m)));
  const here = ps.flatMap((p) => linesAt(planId, s, p)).filter((l) => l.startMonth === m || (l.kind === "ROTATE" && l.startMonth <= m && (l.endMonth ?? m) >= m));
  return { month: m, available, required, gap: available - required, status: statusOf(available - required), isForecast: m > "2027-06", hasNamedNotes: here.some((l) => l.assignees.length || l.notes.length), hasPendingTransfer: here.some((l) => l.status === "PENDING_APPROVAL"), riskTags: riskTags.get(`${s}|${m}`) };
}
/** Set when a scenario with high OT is applied */
export const riskTags = new Map<string, string[]>();

/** A new draft when the newest version cannot change any more; an old draft is only recalculated */
export function draftFor(planYear: number): MPlan {
  const newest = plans.filter((p) => p.planYear === planYear).sort((a, b) => b.version - a.version)[0];
  if (newest && newest.status === "DRAFT") return recalculate(newest) as MPlan;
  const d = plan(nextId(), planYear, (newest?.version ?? 0) + 1, "DRAFT");
  plans.push(d);
  if (newest) for (const l of lines.filter((x) => x.planId === newest.planId)) lines.push({ ...structuredClone(l), lineId: nextId(), planId: d.planId });
  return recalculate(d) as MPlan;
}
