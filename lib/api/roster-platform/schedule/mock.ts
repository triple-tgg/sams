/**
 * Mock of the Work Schedule and Draft & Publish endpoints (api-spec/02), mock mode only.
 * Uses the same made-up people and D D N N O×4 team cycle as the Flight Roster mock.
 *
 * IMPORTANT: the "rules" below are simple stand-ins so every UI state can be shown. The real
 * rule engine runs on the server; screens must never copy this logic.
 */
import { mockError, mockOk, mockRoute, type MockResponse } from "../common/mockServer";
import type { CheckItem, CheckOutcome, CheckResult, OverrideReason, Reason } from "../common/types";
import { canDo, hasRole } from "@/lib/roster/access";
import { itemsNeedingReason } from "@/lib/roster/checkResult";
import { addMonths, datesBetween, mondayOf, monthEnd, monthStart } from "@/lib/roster/schedule/grid";
import { MOCK_ME, MOCK_STATIONS, RULE_SET_VERSION, STATION_PROFILES, TEAM_NAMES, addDays, nowIso, rng, staffById, staffOf, stationIndex, teamShift, todayAt, tzOf, type MockStaff } from "../flight-roster/mockData";
import type * as T from "./types";

// ── Shift codes and calendar ───────────────────────────────

const SHIFTS: T.ShiftCode[] = [
  { code: "D", name: "Day", type: "DAY", segments: [{ start: "07:00", end: "19:00" }], dutyMinutes: 720, netMinutes: 660 },
  { code: "N", name: "Night", type: "NIGHT", segments: [{ start: "19:00", end: "07:00" }], dutyMinutes: 720, netMinutes: 660 },
  { code: "S", name: "Split", type: "SPLIT", segments: [{ start: "07:30", end: "10:30" }, { start: "15:30", end: "21:00" }], dutyMinutes: 510, netMinutes: 510 },
  { code: "T", name: "Training", type: "TRAINING", segments: [{ start: "08:00", end: "17:00" }], dutyMinutes: 540, netMinutes: 480 },
  { code: "OFF", name: "Off", type: "OFF", segments: [], dutyMinutes: 0, netMinutes: 0 },
];
const EDITABLE_CODES = ["D", "N", "S", "OFF"];
const shiftOf = (code: string | null) => SHIFTS.find((s) => s.code === code);
const duty = (code: string) => shiftOf(code)?.dutyMinutes ?? 0;
const works = (code: string) => duty(code) > 0;
// Minutes from midnight of the shift date
const START: Record<string, number> = { D: 420, N: 1140, S: 450, T: 480 };
const END: Record<string, number> = { D: 1140, N: 1860, S: 1260, T: 1020 };
const restBetween = (prev: string, next: string) => 1440 + START[next] - END[prev];

const HOLIDAYS: Record<string, [string, string]> = {
  "01-01": ["New Year's Day", "วันขึ้นปีใหม่"], "04-06": ["Chakri Day", "วันจักรี"], "04-13": ["Songkran", "วันสงกรานต์"], "04-14": ["Songkran", "วันสงกรานต์"],
  "04-15": ["Songkran", "วันสงกรานต์"], "05-01": ["Labour Day", "วันแรงงาน"], "10-23": ["Chulalongkorn Day", "วันปิยมหาราช"], "12-05": ["Father's Day", "วันพ่อแห่งชาติ"],
  "12-10": ["Constitution Day", "วันรัฐธรรมนูญ"], "12-31": ["New Year's Eve", "วันสิ้นปี"],
};
const holidayOf = (date: string) => {
  const h = HOLIDAYS[date.slice(5)];
  return h ? { code: date.slice(5), nameEn: h[0], nameTh: h[1] } : null;
};

const ME: T.PersonRef = { staffId: MOCK_ME.user.staffId ?? 1001, shortName: MOCK_ME.user.nameEn, role: "PLANNER" };
const OTHER: T.PersonRef = { staffId: 1002, shortName: "Siriporn P.", role: "PLANNER" };
const key = (staffId: number, date: string) => `${staffId}|${date}`;
const todayBkk = () => todayAt("BKK");
const at = (date: string, hhmm = "03:20") => `${date}T${hhmm}:00Z`;

// ── Store ──────────────────────────────────────────────────

interface MVersion {
  meta: Omit<T.RosterVersion, "metrics" | "periodId">;
  codes: Map<string, string>;
}
interface MPeriod extends T.RosterPeriod {
  versions: MVersion[];
  locks: Set<string>;
  rowVersions: Map<string, number>;
  log: T.ChangeLogItem[];
  submittedBy: T.PersonRef | null;
  submittedAt: string | null;
  approvedBy: T.PersonRef | null;
  rejectedReason: Reason | null;
  acks: Map<number, T.AckSearchResult["items"][number]>;
  sent: Set<string>;
}

const periods: MPeriod[] = [];
const rotations: T.Rotation[] = [];
const bookings: T.TrainingBooking[] = [];
const blocks: T.TrainingBlock[] = [];
const exportsMap = new Map<number, { job: T.ExportJob; polls: number }>();
let seq = 5000;
let feedToken = "demo-1";
const nextId = () => ++seq;
const initialised = { done: false };

const stations = () => MOCK_STATIONS.filter((s) => STATION_PROFILES[s.code]).map((s) => s.code);
const periodOn = (station: string, date: string) => periods.find((p) => p.stationCode === station && date >= p.startDate && date <= p.endDate);
const periodById = (id: string) => periods.find((p) => p.periodId === Number(id));
const working = (p: MPeriod) => p.versions[p.versions.length - 1];
const versionNo = (p: MPeriod) => p.currentVersion;

/** Codes of a version; "WORKING" = the newest */
function codesOf(p: MPeriod, sel: T.VersionSelector | undefined) {
  if (sel === "PUBLISHED") return (p.versions.find((v) => v.meta.versionNo === p.publishedVersion) ?? working(p)).codes;
  if (typeof sel === "number") return (p.versions.find((v) => v.meta.versionNo === sel) ?? working(p)).codes;
  return working(p).codes;
}

// ── One person on one day ──────────────────────────────────

const noNight = (s: MockStaff) => !!s.shiftRestriction || s.staffId % 17 === 0;
const qualAlert = (s: MockStaff) => (s.staffId % 23 === 0 ? { kind: "TRAINING", trainingCode: "HF", validTo: addDays(todayBkk(), 10), status: "EXPIRING" } : null);

function patternCode(s: MockStaff, date: string) {
  const c = teamShift(s.teamNo, date);
  return c === "O" ? "OFF" : c;
}
function baseCode(s: MockStaff, date: string) {
  const c = patternCode(s, date);
  return c === "N" && noNight(s) ? (s.isOjt ? "OFF" : "D") : c;
}

const leaveCache = new Map<string, { from: string; to: string; status: "APPROVED" | "PENDING" } | null>();
function leaveOf(s: MockStaff, date: string): T.GridCell["leave"] {
  const k = `${s.staffId}|${date.slice(0, 7)}`;
  let l = leaveCache.get(k);
  if (l === undefined) {
    const r = rng(`leave|${k}`);
    if (r.chance(0.1)) {
      const from = `${date.slice(0, 7)}-${String(r.int(2, 25)).padStart(2, "0")}`;
      l = { from, to: addDays(from, r.int(1, 2)), status: from > todayBkk() && r.chance(0.3) ? "PENDING" : "APPROVED" };
    } else l = null;
    leaveCache.set(k, l);
  }
  return l && date >= l.from && date <= l.to ? { type: "ANNUAL", status: l.status, source: "HUMAN_OS" } : null;
}
const onLeave = (s: MockStaff, date: string) => leaveOf(s, date)?.status === "APPROVED";

const rotationOf = (staffId: number, date: string) => rotations.find((r) => r.staffId === staffId && r.status !== "CANCELLED" && date >= r.startDate && date <= r.endDate);

/** Shift at a station; "" = not available there (rotated out) */
function codeAt(s: MockStaff, station: string, date: string, sel?: T.VersionSelector, extra?: Map<string, string>): string {
  const rot = rotationOf(s.staffId, date);
  if (rot ? rot.toStationCode !== station : s.stationCode !== station) return "";
  const p = periodOn(station, date);
  const k = key(s.staffId, date);
  const own = extra?.get(k) ?? (p ? codesOf(p, sel).get(k) : undefined);
  if (own) return own;
  const full = bookings.find((b) => b.staffId === s.staffId && b.status !== "CANCELLED" && !b.start && b.dates.includes(date));
  return full ? "T" : baseCode(s, date);
}
/** Shift really worked (approved leave hides it) */
const effective = (s: MockStaff, station: string, date: string, sel?: T.VersionSelector, extra?: Map<string, string>) =>
  onLeave(s, date) ? "OFF" : codeAt(s, station, date, sel, extra) || "OFF";

// ── Mock rules ─────────────────────────────────────────────

const item = (ruleCode: string, severity: CheckItem["severity"], s: MockStaff | null, date: string, params: Record<string, unknown> = {}): CheckItem => ({
  gate: null, ruleCode, severity, staffId: s?.staffId, date, params, source: "Mock rule set", canOverrideWithReason: severity === "WARN",
});

function checkDay(s: MockStaff, station: string, date: string, sel?: T.VersionSelector, extra?: Map<string, string>): CheckItem[] {
  const code = effective(s, station, date, sel, extra);
  if (!works(code)) return [];
  const back = (n: number) => effective(s, station, addDays(date, -n), sel, extra);
  const out: CheckItem[] = [];
  const prev = back(1);
  if (works(prev)) {
    const rest = restBetween(prev, code);
    if (rest < 540) out.push(item("REST_BETWEEN_SHIFTS", "BLOCK", s, date, { required: 540, actual: rest }));
  }
  if (code === "N") {
    let n = 1;
    while (n < 8 && back(n) === "N") n++;
    if (n > 4) out.push(item("CONSECUTIVE_NIGHTS_MAX", "BLOCK", s, date, { actual: n, limit: 4 }));
    if (noNight(s)) out.push(item("PERSONAL_EXCEPTION", "WARN", s, date, { exception: "NO_NIGHT_SHIFT" }));
  }
  const week = [0, 1, 2, 3, 4, 5, 6].map((i) => (i ? back(i) : code));
  const total = week.reduce((n, c) => n + duty(c), 0);
  if (total > 4320) out.push(item("DUTY_HOURS_ROLLING_7D", "BLOCK", s, date, { actual: total / 60, limit: 72 }));
  if (week.every(works)) out.push(item("WEEKLY_DAY_OFF", "BLOCK", s, date));
  const q = qualAlert(s);
  if (q && date > q.validTo) out.push(item("QUALIFICATION_EXPIRED", "WARN", s, date, { trainingCode: q.trainingCode, validTo: q.validTo }));
  return out;
}

const RANK: CheckOutcome[] = ["PASS", "WARN", "APPROVAL_REQUIRED", "BLOCK"];
const worst = (items: CheckItem[]): CheckOutcome => items.reduce<CheckOutcome>((w, i) => (i.severity !== "INFO" && RANK.indexOf(i.severity) > RANK.indexOf(w) ? i.severity : w), "PASS");
const result = (items: CheckItem[]): CheckResult => ({ outcome: worst(items), ruleSetVersion: RULE_SET_VERSION, checkedAt: nowIso(), items });

// ── Coverage and hours ─────────────────────────────────────

const rotatedIn = (station: string, from: string, to = from) =>
  rotations.filter((r) => r.status !== "CANCELLED" && r.toStationCode === station && r.startDate <= to && r.endDate >= from).map((r) => staffById(r.staffId)!);

function coverage(station: string, date: string, code: string, sel?: T.VersionSelector, extra?: Map<string, string>): T.CoverageDayShift {
  const prof = STATION_PROFILES[station];
  const on = [...staffOf(station), ...rotatedIn(station, date)].filter((s) => !s.isOjt && effective(s, station, date, sel, extra) === code);
  const headcount = on.filter((s) => s.stationCode === station).length;
  const minimum = Math.max(1, prof.cs + prof.mech - (prof.cs > 3 ? 2 : 0));
  const requirements = [
    { key: "B1", label: "B1", required: Math.max(1, Math.ceil(prof.cs / 2)), actual: on.filter((s) => s.licenseCategories.includes("B1")).length },
    ...(prof.cs > 2 ? [{ key: "B2", label: "B2", required: Math.ceil(prof.cs / 4), actual: on.filter((s) => s.licenseCategories.includes("B2")).length }] : []),
    { key: "MECH", label: "Mech", required: Math.max(1, prof.mech - 1), actual: on.filter((s) => s.position === "MECH").length },
  ].map((r) => ({ ...r, status: (r.actual < r.required ? "SHORT" : "OK") as "SHORT" | "OK" }));
  return { date, shiftCode: code, headcount, minimum, requirements, status: requirements.some((r) => r.status === "SHORT") ? "SHORT" : headcount < minimum ? "BELOW_MINIMUM" : "OK" };
}

function hoursOf(s: MockStaff, station: string, from: string, to: string, sel?: T.VersionSelector, extra?: Map<string, string>): T.HoursTotals {
  const dates = datesBetween(addDays(from, -6), to);
  const codes = dates.map((d) => effective(s, station, d, sel, extra));
  const net = (c: string) => shiftOf(c)?.netMinutes ?? 0;
  const inRange = codes.slice(6);
  let best = { dutyMinutes: -1, from, to };
  let ot = 0;
  for (let i = 6; i < dates.length; i++) {
    const win = codes.slice(i - 6, i + 1);
    const d = win.reduce((n, c) => n + duty(c), 0);
    if (d > best.dutyMinutes) best = { dutyMinutes: d, from: dates[i - 6], to: dates[i] };
    if ((i - 6) % 7 === 6) ot += Math.max(0, win.reduce((n, c) => n + net(c), 0) - 2880);
  }
  return {
    dutyMinutes: inRange.reduce((n, c) => n + duty(c), 0),
    netMinutes: inRange.reduce((n, c) => n + net(c), 0),
    trainingMinutes: inRange.filter((c) => c === "T").length * 480,
    otMinutes: ot,
    maxRolling7d: { ...best, limitMinutes: 4320 },
  };
}

function metrics(p: MPeriod, sel: T.VersionSelector): T.VersionMetrics {
  const dates = datesBetween(p.startDate, p.endDate);
  const people = staffOf(p.stationCode);
  let short = 0;
  let need = 0;
  for (const d of dates)
    for (const c of ["D", "N"])
      for (const r of coverage(p.stationCode, d, c, sel).requirements.filter((x) => x.key !== "MECH")) {
        need += r.required;
        short += Math.max(0, r.required - r.actual);
      }
  let hard = 0;
  let warn = 0;
  let ot = 0;
  const nights: number[] = [];
  for (const s of people) {
    const checks = dates.flatMap((d) => checkDay(s, p.stationCode, d, sel));
    hard += checks.filter((c) => c.severity === "BLOCK").length;
    warn += checks.filter((c) => c.severity === "WARN").length;
    ot += hoursOf(s, p.stationCode, p.startDate, p.endDate, sel).otMinutes;
    if (!noNight(s)) nights.push(dates.filter((d) => effective(s, p.stationCode, d, sel) === "N").length);
  }
  const max = Math.max(0, ...nights);
  const min = nights.length ? Math.min(...nights) : 0;
  return { crsCoveragePct: Math.round(1000 * (1 - short / Math.max(1, need))) / 10, crsShortMinutes: short * 60, otMinutesTotal: ot, nightSpread: { max, min, diff: max - min }, hardRuleViolations: hard, warnCount: warn, ruleSetVersion: RULE_SET_VERSION };
}
const versionView = (p: MPeriod, v: MVersion): T.RosterVersion => ({ ...v.meta, periodId: p.periodId, metrics: metrics(p, v.meta.versionNo) });

// ── Seed ───────────────────────────────────────────────────

function pushVersion(p: MPeriod, origin: T.RosterVersion["origin"], by: T.PersonRef | null, note?: string, when = nowIso()) {
  const prev = p.versions.length ? working(p) : null;
  if (prev) prev.meta.status = "FROZEN";
  const v: MVersion = {
    meta: { versionNo: p.versions.length + 1, origin, status: "WORKING", manualEditCount: 0, note, isPublished: false, createdAt: when, createdBy: by },
    codes: new Map(prev?.codes ?? []),
  };
  p.versions.push(v);
  p.currentVersion = v.meta.versionNo;
  return v;
}

function newPeriod(station: string, start: string, status: T.PeriodStatus): MPeriod {
  const [y, m] = [+start.slice(0, 4), +start.slice(5, 7)];
  const p: MPeriod = {
    periodId: (stationIndex(station) + 1) * 100000 + y * 12 + m, stationCode: station, startDate: start, endDate: monthEnd(start), status, currentVersion: 1, publishedVersion: null,
    freezeFrom: addDays(start, -7), versions: [], locks: new Set(), rowVersions: new Map(), log: [], submittedBy: null, submittedAt: null, approvedBy: null, rejectedReason: null, acks: new Map(), sent: new Set(),
  };
  pushVersion(p, "TEAM_PATTERN", null, undefined, at(addDays(addMonths(start, -1), 0)));
  periods.push(p);
  return p;
}

/** Same-day swaps between two people that keep every rule, so versions really differ */
function seedSwaps(p: MPeriod, count: number, seed: string) {
  const r = rng(`${seed}|${p.periodId}`);
  const people = staffOf(p.stationCode).filter((s) => !s.isOjt && !noNight(s));
  const dates = datesBetween(p.startDate, p.endDate);
  let done = 0;
  for (let i = 0; i < count * 12 && done < count && people.length > 1; i++) {
    const a = r.pick(people);
    const b = r.pick(people);
    const d = r.pick(dates);
    const [ca, cb] = [codeAt(a, p.stationCode, d), codeAt(b, p.stationCode, d)];
    if (a.position !== b.position || !ca || !cb || ca === cb || leaveOf(a, d) || leaveOf(b, d)) continue;
    const extra = new Map([[key(a.staffId, d), cb], [key(b.staffId, d), ca]]);
    const near = datesBetween(addDays(d, -1), addDays(d, 6));
    if ([a, b].some((s) => near.some((x) => checkDay(s, p.stationCode, x, undefined, extra).some((c) => c.severity === "BLOCK")))) continue;
    extra.forEach((code, k) => working(p).codes.set(k, code));
    const cells: [MockStaff, string, string][] = [[a, ca, cb], [b, cb, ca]];
    if (p.status === "PUBLISHED")
      for (const [s, before, after] of cells)
        p.log.push({ changeId: nextId(), at: at(addDays(todayBkk(), -1 - (done % 4)), "02:10"), actor: ME, versionNo: versionNo(p), staffId: s.staffId, date: d, before, after, channel: "SWAP", reason: { code: "STAFF_SHORTAGE" }, ack: { status: r.chance(0.6) ? "ACKNOWLEDGED" : "PENDING", at: null } });
    done++;
  }
}

function startAcks(p: MPeriod, share: number) {
  const r = rng(`ack|${p.periodId}`);
  for (const s of staffOf(p.stationCode)) {
    const status: T.AckStatus = r.chance(share) ? "ACKNOWLEDGED" : r.chance(0.2) ? "PROBLEM_REPORTED" : r.chance(0.5) ? "VIEWED" : "PENDING";
    p.acks.set(s.staffId, { staffId: s.staffId, shortName: s.shortName, versionNo: versionNo(p), status: share ? status : "PENDING", notifiedAt: nowIso(), viewedAt: null, remindCount: 0, problemText: share && status === "PROBLEM_REPORTED" ? "I have an exam on this day" : undefined });
  }
}

function markPublished(p: MPeriod) {
  p.publishedVersion = p.currentVersion;
  working(p).meta.isPublished = true;
  working(p).meta.publishedAt = nowIso();
}

/** Puts a day shift straight after a night shift, so a hard rule is broken */
function seedViolation(p: MPeriod) {
  for (const s of staffOf(p.stationCode))
    for (const d of datesBetween(addDays(p.startDate, 3), p.endDate))
      if (codeAt(s, p.stationCode, d) === "OFF" && effective(s, p.stationCode, addDays(d, -1)) === "N" && !leaveOf(s, d)) {
        working(p).codes.set(key(s.staffId, d), "D");
        return key(s.staffId, d);
      }
  return null;
}

function init() {
  if (initialised.done) return;
  initialised.done = true;
  const cur = monthStart(todayBkk());
  const prev = addMonths(cur, -1);
  const next = addMonths(cur, 1);

  const bkk = staffOf("BKK");
  [bkk[2], bkk[12]].forEach((s) => rotations.push({ rotationId: nextId(), staffId: s.staffId, shortName: s.shortName, homeStationCode: "BKK", toStationCode: "HKT", startDate: addDays(prev, 14), endDate: monthEnd(cur), status: "ACTIVE", rowVersion: 1 }));
  for (const st of stations())
    for (const s of staffOf(st)) {
      const r = rng(`train|${s.staffId}|${cur}`);
      if (!r.chance(0.08)) continue;
      const date = addDays(cur, r.int(8, 45));
      const code = codeAt(s, st, date);
      if (code === "N" || !code || leaveOf(s, date)) continue;
      if (code === "OFF" && effective(s, st, addDays(date, -1)) === "N") continue;
      bookings.push({ bookingId: nextId(), staffId: s.staffId, stationCode: st, courseCode: r.pick(["HF", "EWIS", "SMS"]), dates: [date], start: code === "D" ? "13:00" : null, end: code === "D" ? "15:00" : null, status: r.chance(0.5) ? "PENDING" : "CONFIRMED", rowVersion: 1 });
    }

  for (const st of stations()) {
    const old = newPeriod(st, prev, "CLOSED");
    markPublished(old);
    const now = newPeriod(st, cur, "PUBLISHED");
    pushVersion(now, "MANUAL", ME, undefined, at(addDays(cur, -12)));
    markPublished(now);
    if (st === "BKK" || st === "HKT") {
      pushVersion(now, "POST_PUBLISH_EDIT", ME);
      seedSwaps(now, st === "BKK" ? 3 : 1, "post");
      markPublished(now);
    }
    startAcks(now, 0.88);
  }
  // Next month shows every status once
  const b = newPeriod("BKK", next, "DRAFT");
  const bad = seedViolation(b);
  pushVersion(b, "MANUAL", ME, undefined, at(addDays(cur, 2)));
  seedSwaps(b, 4, "v2");
  working(b).meta.manualEditCount = 8;
  pushVersion(b, "IMPORT", OTHER, undefined, at(addDays(cur, 3)));
  seedSwaps(b, 24, "v3");
  pushVersion(b, "MANUAL", ME, undefined, at(addDays(cur, 5)));
  if (bad) working(b).codes.delete(bad);
  seedSwaps(b, 6, "v4");
  working(b).meta.manualEditCount = 12;
  bkk.slice(0, 4).forEach((s) => b.locks.add(key(s.staffId, next)));

  seedViolation(newPeriod("DMK", next, "DRAFT"));
  const h = newPeriod("HKT", next, "IN_REVIEW");
  pushVersion(h, "MANUAL", OTHER);
  seedSwaps(h, 4, "v2");
  h.submittedBy = OTHER;
  h.submittedAt = nowIso();
  const c = newPeriod("CNX", next, "APPROVED");
  c.submittedBy = ME;
  c.submittedAt = nowIso();
  c.approvedBy = { staffId: 1003, shortName: "Wichai T.", role: "STATION_MANAGER" };
  const e = newPeriod("CEI", next, "PUBLISHED");
  markPublished(e);
  startAcks(e, 0.5);
}
init();

// ── Who may do what ────────────────────────────────────────

const can = (code: string, station: string) => canDo(MOCK_ME, code, station);
const isFrozen = (p: MPeriod) => !!p.freezeFrom && todayBkk() >= p.freezeFrom && todayBkk() < p.startDate;

function editModeOf(p: MPeriod): T.EditMode {
  const planner = can("ROSTER_EDIT", p.stationCode);
  const manager = hasRole(MOCK_ME, "STATION_MANAGER", p.stationCode);
  if (p.status === "DRAFT") return planner ? "DIRECT" : "NONE";
  if (p.status !== "PUBLISHED") return "NONE";
  if (manager) return "REASON_REQUIRED";
  if (!planner) return "NONE";
  return isFrozen(p) ? "APPROVAL_REQUIRED" : "REASON_REQUIRED";
}

const notFound = () => mockError(404, "NOT_FOUND", "Not found");
const conflict = (p: MPeriod) => mockError(409, "VERSION_CONFLICT", "This roster was changed by someone else", { currentVersion: versionNo(p) });
const notEditable = () => mockError(409, "PERIOD_NOT_EDITABLE", "The roster period cannot be changed in its current status");
const stripPeriod = (p: MPeriod): T.RosterPeriod => ({ periodId: p.periodId, stationCode: p.stationCode, startDate: p.startDate, endDate: p.endDate, status: p.status, currentVersion: p.currentVersion, publishedVersion: p.publishedVersion, freezeFrom: p.freezeFrom });

// ── Cells ──────────────────────────────────────────────────

function gridCell(s: MockStaff, station: string, date: string, sel?: T.VersionSelector, withItems = true): T.GridCell {
  const p = periodOn(station, date);
  const k = key(s.staffId, date);
  const rot = rotationOf(s.staffId, date);
  const away = rot && rot.toStationCode !== station ? rot : null;
  const here = rot ? rot.toStationCode === station : s.stationCode === station;
  const code = p && here ? codeAt(s, station, date, sel) : null;
  const leave = here ? leaveOf(s, date) : null;
  const checks = p && here ? checkDay(s, station, date, sel) : [];
  const pattern = patternCode(s, date);
  const edited = !!p && codesOf(p, sel).has(k);
  const training: T.TrainingMark[] = here
    ? [
        ...bookings.filter((b) => b.staffId === s.staffId && b.status !== "CANCELLED" && b.dates.includes(date)).map((b) => ({ kind: "BOOKING" as const, bookingId: b.bookingId, courseCode: b.courseCode, start: b.start, end: b.end, status: b.status })),
        ...blocks.filter((b) => b.date === date && b.staffIds.includes(s.staffId)).map((b) => ({ kind: "IN_STATION" as const, blockId: b.blockId, topic: b.topic, start: b.start, end: b.end, status: "CONFIRMED" as const })),
      ]
    : [];
  return {
    staffId: s.staffId, date, entryId: p ? s.staffId * 100000 + +date.slice(5).replace("-", "") : null, rowVersion: p?.rowVersions.get(k) ?? 1,
    shiftCode: code, patternShiftCode: pattern, deviation: !code || code === pattern ? "NONE" : noNight(s) && !edited ? "PERSONAL_EXCEPTION" : "SWAPPED_FROM_PATTERN",
    origin: edited ? "PROPOSED" : "HUMAN_OS", locked: !!p?.locks.has(k), leave, trainingBlocks: training,
    rotation: away ? { rotationId: away.rotationId, toStationCode: away.toStationCode } : null, openShiftRequestId: null,
    checkSeverity: worst(checks), ...(withItems ? { checkItems: checks } : {}),
    changedSincePublished: !!p && p.status === "PUBLISHED" && p.log.some((l) => l.staffId === s.staffId && l.date === date),
    editable: !!p && here && leave?.status !== "APPROVED" && editModeOf(p) !== "NONE",
  };
}

const codesBetween = (s: MockStaff, station: string, from: string, to: string) => datesBetween(from, to).map((d) => effective(s, station, d));

function matches(s: MockStaff, station: string, f: T.GridFilters, from: string, to: string) {
  if (f.positions?.length && !f.positions.includes(s.position as T.Position)) return false;
  if (f.licenseCategories?.length && !f.licenseCategories.some((l) => (s.licenseCategories as string[]).includes(l))) return false;
  if (f.aircraftTypeCodes?.length && !f.aircraftTypeCodes.some((c) => s.typeRatings.includes(c))) return false;
  if (f.teamIds?.length && !f.teamIds.includes(s.teamId)) return false;
  if (f.workingOnDate && !works(effective(s, station, f.workingOnDate))) return false;
  if (f.text && !`${s.nameEn} ${s.shortName} ${s.employeeNo}`.toLowerCase().includes(f.text.trim().toLowerCase())) return false;
  if (f.onlyWithIssues && !datesBetween(from, to).some((d) => checkDay(s, station, d).length)) return false;
  return true;
}

interface Group extends Omit<T.GridGroup, "rows"> {
  people: MockStaff[];
}
function groupPeople(station: string, from: string, to: string, groupBy: T.GroupBy, f: T.GridFilters): Group[] {
  const own = staffOf(station).filter((s) => matches(s, station, f, from, to));
  const visiting = rotatedIn(station, from, to).filter((s) => matches(s, station, f, from, to));
  const awayAll = (s: MockStaff) => !!rotationOf(s.staffId, from) && !!rotationOf(s.staffId, to);
  const make = (groupKey: string, label: string, kind: T.GridGroup["kind"], people: MockStaff[], extra: Partial<Group> = {}): Group => ({ groupKey, label, kind, memberCount: people.length, countsInHeadcount: true, people, ...extra });
  const out: Group[] = [];
  if (visiting.length) out.push(make("ROTATE_IN", "Rotated in", "ROTATE_IN", visiting, { countsInHeadcount: false }));
  if (groupBy === "TEAM" || groupBy === "SHIFT_PATTERN") {
    const there = own.filter((s) => !awayAll(s));
    TEAM_NAMES.forEach((name, t) => {
      const people = there.filter((s) => s.teamNo === t);
      if (people.length)
        out.push(make(`TEAM:${people[0].teamId}`, groupBy === "TEAM" ? `Team ${name}` : `Pattern ${t + 1}`, groupBy, people, { pattern: { rotationPatternId: 4, display: ["D", "D", "N", "N", "OFF", "OFF", "OFF", "OFF"] } }));
    });
    const none = own.filter(awayAll);
    if (none.length) out.push(make("NO_TEAM", "No team", "NO_TEAM", none));
  } else if (groupBy === "POSITION") {
    out.push(make("CS", "Certifying staff", "POSITION", own.filter((s) => s.position === "CS")), make("MECH", "Mechanics", "POSITION", own.filter((s) => s.position !== "CS")));
  } else if (own.length) out.push(make("ALL", station, "ALL", own));
  return out.filter((g) => g.people.length);
}

const validRange = (from?: string, to?: string) => !!from && !!to && from <= to && datesBetween(from, to).length <= 62;
const syncStamp = () => new Date(Date.parse(`${todayBkk()}T00:00:00Z`) - 3600_000).toISOString().replace(/\.\d{3}Z$/, "Z");

mockRoute("POST", "/roster/grid", ({ body }) => {
  const q = body as T.GridRequest;
  if (!validRange(q.from, q.to)) return mockError(400, "VALIDATION_FAILED", "The date range is not valid");
  const st = q.stationCode;
  const dates = datesBetween(q.from, q.to);
  const rows = (g: Group): T.GridGroup => {
    const { people, ...rest } = g;
    return {
      ...rest,
      rows: people.map((s) => {
        const cells = dates.map((d) => gridCell(s, st, d, q.versionSelector, q.include.checkItems));
        const codes = codesBetween(s, st, q.from, q.to);
        const n = (c: string) => codes.filter((x) => x === c).length;
        const leaveDays = dates.filter((d) => onLeave(s, d)).length;
        const rot = g.kind === "ROTATE_IN" ? rotations.find((r) => r.staffId === s.staffId && r.status !== "CANCELLED" && r.toStationCode === st && r.startDate <= q.to && r.endDate >= q.from) : null;
        const q1 = qualAlert(s);
        return {
          staff: {
            staffId: s.staffId, employeeNo: s.employeeNo, nameEn: s.nameEn, shortName: s.shortName, position: s.position as T.Position, licenseCategories: s.licenseCategories, typeRatings: s.typeRatings,
            homeStationCode: s.stationCode, teamId: s.teamId, teamRole: s.isOjt ? "OJT" : "MEMBER", mentorStaffId: s.mentorId ?? null, personalExceptions: noNight(s) ? ["NO_NIGHT_SHIFT"] : [], qualificationAlerts: q1 ? [q1] : [],
          },
          rotation: rot ? { rotationId: rot.rotationId, homeStationCode: rot.homeStationCode, endDate: rot.endDate } : null,
          hours: hoursOf(s, st, q.from, q.to, q.versionSelector),
          counts: { dayShifts: n("D"), nightShifts: n("N"), splitShifts: n("S"), offDays: n("OFF") - leaveDays, leaveDays, trainingDays: n("T") },
          cells,
        };
      }),
    };
  };
  const groups = groupPeople(st, q.from, q.to, q.groupBy, q.filters ?? {}).map(rows);
  const inRange = periods.filter((p) => p.stationCode === st && p.startDate <= q.to && p.endDate >= q.from);
  const cov = STATION_PROFILES[st] ? dates.filter((d) => periodOn(st, d)).flatMap((d) => ["D", "N"].map((c) => coverage(st, d, c, q.versionSelector))) : [];
  const all = groups.flatMap((g) => g.rows);
  const view: T.RosterGridView = {
    stationCode: st, timezone: tzOf(st), from: q.from, to: q.to, integrationPhase: "HUMAN_OS_MASTER",
    days: dates.map((date) => {
      const p = periodOn(st, date);
      return { date, dow: new Date(`${date}T00:00:00Z`).getUTCDay(), periodId: p?.periodId ?? null, versionNo: p ? versionNo(p) : null, periodStatus: p?.status ?? null, isFrozen: !!p && isFrozen(p), holiday: holidayOf(date), leaveBlackout: date.slice(5) >= "12-28" };
    }),
    periods: inRange.map((p) => ({ periodId: p.periodId, status: p.status, currentVersion: p.currentVersion, publishedVersion: p.publishedVersion, workingVersionUpdatedAt: working(p).meta.createdAt, workingVersionUpdatedBy: working(p).meta.createdBy ?? ME })),
    shiftCodes: SHIFTS, groups,
    openShifts: st === "BKK" ? dates.filter((d) => d === addDays(todayBkk(), 2)).map((date) => ({ requestId: 501, date, shiftCode: "N", requirement: "B1 A320", status: "PENDING" })) : [],
    coverage: q.include.coverage ? cov : [],
    kpis: {
      assignedShiftCount: all.reduce((n, r) => n + r.counts.dayShifts + r.counts.nightShifts + r.counts.splitShifts, 0), staffCount: all.length, belowMinimumCount: cov.filter((c) => c.status !== "OK").length,
      holidays: dates.filter(holidayOf), qualificationIssueStaffCount: all.filter((r) => r.staff.qualificationAlerts?.length).length,
    },
    sync: { humanOsLeaveSyncedAt: syncStamp(), humanOsShiftCodesSyncedAt: syncStamp(), humanOsScheduleSyncedAt: syncStamp(), qualificationsSyncedAt: syncStamp(), attendanceSyncedAt: syncStamp() },
    ruleSetVersion: RULE_SET_VERSION, generatedAt: nowIso(),
  };
  return mockOk(view);
});

// ── Applying changes ───────────────────────────────────────

interface Applied {
  check: CheckResult;
  extra: Map<string, string>;
  mode: T.EditMode;
}
function evaluate(p: MPeriod, changes: T.CellChange[]): Applied {
  const st = p.stationCode;
  const extra = new Map(changes.map((c) => [key(c.staffId, c.date), c.shiftCode]));
  const items: CheckItem[] = [];
  const mode = editModeOf(p);
  const seen = new Set<string>();
  for (const c of changes) {
    const s = staffById(c.staffId)!;
    const leave = leaveOf(s, c.date);
    if (leave && works(c.shiftCode)) items.push(item(leave.status === "APPROVED" ? "LEAVE_CONFLICT" : "LEAVE_PENDING", leave.status === "APPROVED" ? "BLOCK" : "WARN", s, c.date));
    if (!codeAt(s, st, c.date)) items.push(item("ROTATION_LOCK", "BLOCK", s, c.date));
    if (p.locks.has(key(c.staffId, c.date))) items.push(item("CELL_LOCKED", "WARN", s, c.date));
    for (const d of datesBetween(addDays(c.date, -1), addDays(c.date, 6))) {
      if (seen.has(key(c.staffId, d))) continue;
      seen.add(key(c.staffId, d));
      const old = checkDay(s, st, d).map((i) => i.ruleCode);
      // Only problems this change causes
      items.push(...checkDay(s, st, d, undefined, extra).filter((i) => extra.has(key(c.staffId, d)) || !old.includes(i.ruleCode)));
    }
  }
  for (const date of new Set(changes.map((c) => c.date)))
    for (const code of ["D", "N"]) {
      const before = coverage(st, date, code);
      const after = coverage(st, date, code, undefined, extra);
      if (after.headcount < before.headcount && after.status !== "OK") items.push(item("SHIFT_MINIMUM", "WARN", null, date, { shiftCode: code, actual: after.headcount, minimum: after.minimum }));
      else
        for (const r of after.requirements) {
          const was = before.requirements.find((x) => x.key === r.key)!;
          if (r.status === "SHORT" && r.actual < was.actual) items.push(item("CRS_COVERAGE", "WARN", null, date, { shiftCode: code, category: r.label, actual: r.actual, required: r.required }));
        }
    }
  if (mode === "APPROVAL_REQUIRED") items.push(item("FREEZE_PERIOD", "APPROVAL_REQUIRED", null, changes[0]?.date ?? p.startDate));
  return { check: result(items), extra, mode };
}

/** Answers with an error, or null when the changes may be saved */
function writeError(p: MPeriod, a: Applied, body: { reason?: Reason | null; overrideReasons?: OverrideReason[]; requestApproval?: boolean }): MockResponse | null {
  const { check, mode } = a;
  if (check.outcome === "BLOCK") return mockError(422, "RULE_BLOCKED", "A rule blocks this change", check);
  if (mode !== "DIRECT" && !body.reason?.code) return mockError(400, "VALIDATION_FAILED", "A reason is required", { fields: { reason: "REQUIRED" } });
  if (check.outcome === "APPROVAL_REQUIRED" && !body.requestApproval) return mockError(409, "FROZEN_PERIOD", "The roster is in its freeze period");
  const missing = itemsNeedingReason(check).some((i) => !body.overrideReasons?.some((r) => r.ruleCode === i.ruleCode && r.reasonCode));
  return missing ? mockError(422, "OVERRIDE_REASON_REQUIRED", "Give a reason for every warning", check) : null;
}

function save(p: MPeriod, changes: T.CellChange[], channel: T.ChangeLogItem["channel"], reason?: Reason | null) {
  const before = new Map(changes.map((c) => [key(c.staffId, c.date), codeAt(staffById(c.staffId)!, p.stationCode, c.date) || "OFF"]));
  const published = p.status === "PUBLISHED";
  if (published) {
    pushVersion(p, "POST_PUBLISH_EDIT", ME);
    markPublished(p);
  }
  const v = working(p);
  v.meta.createdAt = nowIso();
  for (const c of changes) {
    const k = key(c.staffId, c.date);
    v.codes.set(k, c.shiftCode);
    v.meta.manualEditCount++;
    p.rowVersions.set(k, (p.rowVersions.get(k) ?? 1) + 1);
    p.log.push({ changeId: nextId(), at: nowIso(), actor: ME, versionNo: v.meta.versionNo, staffId: c.staffId, date: c.date, before: before.get(k)!, after: c.shiftCode, channel, reason: reason ?? null, ack: published ? { status: "PENDING", at: null } : null });
    const ack = p.acks.get(c.staffId);
    if (published && ack) Object.assign(ack, { status: "PENDING", versionNo: v.meta.versionNo, notifiedAt: nowIso(), viewedAt: null });
  }
}

const rowsChanged = (p: MPeriod, cells: { staffId: number; date: string; rowVersion?: number }[]) =>
  cells.some((c) => c.rowVersion !== undefined && c.rowVersion !== (p.rowVersions.get(key(c.staffId, c.date)) ?? 1));
const ids = (changes: T.CellChange[]) => Array.from(new Set(changes.map((c) => c.staffId)));

mockRoute("POST", "/roster/periods/:id/cell-changes", ({ params, body }) => {
  const p = periodById(params.id);
  if (!p) return notFound();
  const q = body as T.CellChangesRequest;
  if (!q.changes?.length) return mockError(400, "VALIDATION_FAILED", "No changes");
  if (editModeOf(p) === "NONE") return notEditable();
  if (q.changes.some((c) => !staffById(c.staffId) || !SHIFTS.some((s) => s.code === c.shiftCode) || c.date < p.startDate || c.date > p.endDate)) return mockError(400, "VALIDATION_FAILED", "A change is not valid");
  if (q.expectedVersionNo !== versionNo(p) || rowsChanged(p, q.changes)) return conflict(p);
  const a = evaluate(p, q.changes);
  const dates = Array.from(new Set(q.changes.map((c) => c.date)));
  const res: T.CellChangesResponse = {
    dryRun: q.dryRun, applied: false, outcome: a.check.outcome, checkResult: a.check, cells: [],
    hoursByStaff: ids(q.changes).map((id) => {
      const [from, to] = [mondayOf(dates[0]), addDays(mondayOf(dates[0]), 6)];
      const s = staffById(id)!;
      return { staffId: id, before: hoursOf(s, p.stationCode, from, to), after: hoursOf(s, p.stationCode, from, to, undefined, a.extra) };
    }),
    coverageDelta: dates.flatMap((d) => ["D", "N"].map((c) => ({ before: coverage(p.stationCode, d, c), after: coverage(p.stationCode, d, c, undefined, a.extra) }))).filter((x) => x.before.headcount !== x.after.headcount),
    affectedStaffIds: ids(q.changes), versionNo: versionNo(p), newVersionCreated: false, requestId: null,
  };
  if (q.dryRun) return mockOk(res);
  const err = writeError(p, a, q);
  if (err) return err;
  if (q.requestApproval && a.check.outcome === "APPROVAL_REQUIRED") return mockOk({ ...res, requestId: nextId() });
  save(p, q.changes, "CELL_EDIT", q.reason);
  return mockOk({ ...res, applied: true, versionNo: versionNo(p), newVersionCreated: p.status === "PUBLISHED", cells: q.changes.map((c) => gridCell(staffById(c.staffId)!, p.stationCode, c.date)) });
});

const free = (p: MPeriod, date: string, position: string, not: number[]) =>
  staffOf(p.stationCode).filter((s) => s.position === position && !s.isOjt && !not.includes(s.staffId) && codeAt(s, p.stationCode, date) === "OFF" && !leaveOf(s, date));

function suggestionsFor(p: MPeriod, changes: T.CellChange[], check: CheckResult): T.Suggestion[] {
  const bad = check.items.find((i) => i.severity === "BLOCK" && i.ruleCode === "REST_BETWEEN_SHIFTS" && i.staffId);
  if (!bad?.staffId || !bad.date || bad.date > p.endDate || changes.some((c) => c.staffId === bad.staffId && c.date === bad.date)) return [];
  const s = staffById(bad.staffId)!;
  const code = codeAt(s, p.stationCode, bad.date);
  for (const other of free(p, bad.date, s.position, changes.map((c) => c.staffId))) {
    const add: T.CellChange[] = [{ staffId: s.staffId, date: bad.date, shiftCode: "OFF" }, { staffId: other.staffId, date: bad.date, shiftCode: code }];
    const r = evaluate(p, [...changes, ...add]).check;
    if (r.outcome !== "BLOCK") return [{ suggestionId: `s-${other.staffId}-${bad.date}`, summary: { code: "REPLACE_WITH_AVAILABLE", params: { fromStaffId: s.staffId, toStaffId: other.staffId, date: bad.date, shiftCode: code } }, changes: add, checkResult: r }];
  }
  return [];
}

const nightsRun = (s: MockStaff, st: string, date: string, extra?: Map<string, string>) => {
  let best = 0;
  let run = 0;
  for (const d of datesBetween(addDays(date, -5), addDays(date, 5))) {
    run = effective(s, st, d, undefined, extra) === "N" ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
};

mockRoute("POST", "/roster/periods/:id/swaps", ({ params, body }) => {
  const p = periodById(params.id);
  if (!p) return notFound();
  const q = body as T.SwapRequest;
  const [a, b] = [staffById(q.a.staffId), staffById(q.b.staffId)];
  if (!a || !b || a === b || q.a.date !== q.b.date || q.a.date < p.startDate || q.a.date > p.endDate) return mockError(400, "VALIDATION_FAILED", "Choose two people on the same day");
  if (editModeOf(p) === "NONE") return notEditable();
  if (q.expectedVersionNo !== versionNo(p) || rowsChanged(p, [q.a, q.b])) return conflict(p);
  const date = q.a.date;
  const [ca, cb] = [codeAt(a, p.stationCode, date), codeAt(b, p.stationCode, date)];
  if (onLeave(a, date) || onLeave(b, date)) return mockError(409, "READ_ONLY_SOURCE", "Leave comes from Human OS");
  if (!ca || !cb) return mockError(422, "RULE_BLOCKED", "Rotated to another station", result([item("ROTATION_LOCK", "BLOCK", ca ? b : a, date)]));
  const swap: T.CellChange[] = [{ staffId: a.staffId, date, shiftCode: cb }, { staffId: b.staffId, date, shiftCode: ca }];
  const plain = evaluate(p, swap);
  const suggestions = suggestionsFor(p, swap, plain.check);
  const dates = datesBetween(addDays(date, -(q.context?.daysBefore ?? 1)), addDays(date, q.context?.daysAfter ?? 2));
  const res: T.SwapResponse = {
    dryRun: q.dryRun, applied: false,
    preview: [a, b].map((s) => ({ staffId: s.staffId, shortName: s.shortName, dates, before: dates.map((d) => codeAt(s, p.stationCode, d) || "OFF"), after: dates.map((d) => codeAt(s, p.stationCode, d, undefined, plain.extra) || "OFF") })),
    checkResult: plain.check,
    improvements: [a, b].map((s) => ({ ruleCode: "CONSECUTIVE_NIGHTS_SOFT", staffId: s.staffId, params: { before: nightsRun(s, p.stationCode, date), after: nightsRun(s, p.stationCode, date, plain.extra) } })).filter((i) => i.params.after < i.params.before),
    suggestions, canSwapOnly: plain.check.outcome !== "BLOCK", affectedStaffIds: [a.staffId, b.staffId], requestId: null,
  };
  if (q.dryRun) return mockOk(res);
  const picked = q.applySuggestionId ? suggestions.find((s) => s.suggestionId === q.applySuggestionId) : undefined;
  if (q.applySuggestionId && !picked) return mockError(410, "SUGGESTION_EXPIRED", "The suggestion is out of date");
  const all = [...swap, ...(picked?.changes ?? [])];
  const full = evaluate(p, all);
  const err = writeError(p, full, q);
  if (err) return err;
  if (q.requestApproval && full.check.outcome === "APPROVAL_REQUIRED") return mockOk({ ...res, requestId: nextId() });
  save(p, all, "SWAP", q.reason);
  return mockOk({ ...res, applied: true, affectedStaffIds: ids(all) });
});

mockRoute("POST", "/roster/periods/:id/cell-locks", ({ params, body }) => {
  const p = periodById(params.id);
  if (!p) return notFound();
  if (p.status !== "DRAFT" || editModeOf(p) !== "DIRECT") return notEditable();
  const q = body as T.CellLocksRequest;
  if (rowsChanged(p, q.cells)) return conflict(p);
  for (const c of q.cells) p.locks[q.lock ? "add" : "delete"](key(c.staffId, c.date));
  return mockOk({ cells: q.cells.map((c) => gridCell(staffById(c.staffId)!, p.stationCode, c.date)), lockedCellCountInPeriod: p.locks.size });
});

mockRoute("GET", "/roster/periods/:id/cells/:staffId/:date/options", ({ params }) => {
  const p = periodById(params.id);
  const s = staffById(Number(params.staffId));
  if (!p || !s) return notFound();
  const cell = gridCell(s, p.stationCode, params.date);
  const current = cell.shiftCode;
  const options: T.CellOptions = {
    cell, canEdit: cell.editable, editMode: cell.editable ? editModeOf(p) : "NONE",
    shiftOptions: cell.editable
      ? EDITABLE_CODES.map((shiftCode) => {
          const check = evaluate(p, [{ staffId: s.staffId, date: params.date, shiftCode }]).check;
          const isCurrent = shiftCode === current;
          return { shiftCode, isCurrent, outcome: isCurrent ? cell.checkSeverity : check.outcome, topItems: (isCurrent ? (cell.checkItems ?? []) : check.items).slice(0, 2) };
        })
      : [],
    candidateCount: cell.editable && current && works(current) ? candidates(p, s, params.date).length : 0,
    historyCount: p.log.filter((l) => l.staffId === s.staffId && l.date === params.date).length, ruleSetVersion: RULE_SET_VERSION,
  };
  return mockOk(options);
});

function candidates(p: MPeriod, s: MockStaff, date: string): T.CellCandidates["candidates"] {
  const code = codeAt(s, p.stationCode, date);
  return free(p, date, s.position, [s.staffId])
    .map((o) => {
      const changes: T.CellChange[] = [{ staffId: o.staffId, date, shiftCode: code, rowVersion: p.rowVersions.get(key(o.staffId, date)) ?? 1 }, { staffId: s.staffId, date, shiftCode: "OFF", rowVersion: p.rowVersions.get(key(s.staffId, date)) ?? 1 }];
      const days = datesBetween(p.startDate, p.endDate);
      const prev = effective(o, p.stationCode, addDays(date, -1));
      return {
        staffId: o.staffId, shortName: o.shortName, currentShiftCode: "OFF", changes, checkResult: evaluate(p, changes).check,
        fairness: { nightShiftsInPeriod: days.filter((d) => effective(o, p.stationCode, d) === "N").length, otMinutesInPeriod: hoursOf(o, p.stationCode, p.startDate, p.endDate).otMinutes, restBeforeMinutes: works(prev) && works(code) ? restBetween(prev, code) : 2880 },
      };
    })
    .filter((c) => c.checkResult.outcome !== "BLOCK")
    .sort((x, y) => x.fairness.nightShiftsInPeriod - y.fairness.nightShiftsInPeriod)
    .slice(0, 10);
}
mockRoute("GET", "/roster/periods/:id/cells/:staffId/:date/candidates", ({ params }) => {
  const p = periodById(params.id);
  const s = staffById(Number(params.staffId));
  if (!p || !s) return notFound();
  return mockOk({ target: { staffId: s.staffId, date: params.date, shiftCode: codeAt(s, p.stationCode, params.date) }, candidates: candidates(p, s, params.date) });
});

mockRoute("POST", "/roster/periods/:id/change-log/search", ({ params, body }) => {
  const p = periodById(params.id);
  if (!p) return notFound();
  const q = body as T.ChangeLogRequest;
  const list = p.log
    .filter((l) => (!q.staffId || l.staffId === q.staffId) && (!q.date || l.date === q.date) && (!q.afterPublishOnly || !!l.ack))
    .sort((x, y) => y.at.localeCompare(x.at) || y.changeId - x.changeId)
    .map((l) => ({ ...l, shortName: staffById(l.staffId)?.shortName }));
  const perPage = q.perPage ?? 50;
  return mockOk(list.slice(0, perPage), { page: 1, perPage, total: list.length });
});

mockRoute("POST", "/roster/periods/:id/imports", async ({ params, body }) => {
  const p = periodById(params.id);
  if (!p) return notFound();
  if (p.status !== "DRAFT" || editModeOf(p) !== "DIRECT") return notEditable();
  const form = body as FormData;
  const opts = JSON.parse(String(form.get("options"))) as T.ImportOptions;
  if (opts.expectedVersionNo !== versionNo(p)) return conflict(p);
  const lines = (await (form.get("file") as File).text()).replace(/^﻿/, "").split(/\r?\n/);
  if (lines[0]?.trim() !== "employeeNo,date,code") return mockError(400, "VALIDATION_FAILED", "The first line must be: employeeNo,date,code");
  const CODE: Record<string, string> = { D: "D", N: "N", O: "OFF", T: "T", L: "L" };
  const people = [...staffOf(p.stationCode), ...rotatedIn(p.stationCode, p.startDate, p.endDate)];
  const rows: T.ImportResult["rows"] = [];
  const changes = new Map<number, T.CellChange[]>();
  lines.slice(1).forEach((line, i) => {
    if (!line.trim()) return;
    const [employeeNo = "", date = "", code = ""] = line.split(",").map((x) => x.trim());
    const s = people.find((x) => x.employeeNo === employeeNo);
    let status: T.ImportRowStatus = "OK";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !CODE[code]) status = "FORMAT_ERROR";
    else if (!s) status = "UNKNOWN_STAFF";
    else if (date < p.startDate || date > p.endDate) status = "OUT_OF_PERIOD";
    else if (code === "L") status = leaveOf(s, date) ? "OK" : "LEAVE_MISMATCH";
    else changes.set(s.staffId, [...(changes.get(s.staffId) ?? []), { staffId: s.staffId, date, shiftCode: CODE[code] }]);
    rows.push({ line: i + 2, employeeNo, date, code, status, ruleCodes: [] });
  });
  if (rows.length > 5000) return mockError(400, "VALIDATION_FAILED", "The file has more than 5,000 rows");
  const byStaff: T.ImportResult["byStaff"] = [];
  const ok: T.CellChange[] = [];
  changes.forEach((list, staffId) => {
    const s = staffById(staffId)!;
    const check = evaluate(p, list).check;
    const failed = check.outcome === "BLOCK";
    byStaff.push({ staffId, employeeNo: s.employeeNo, status: failed ? "FAILED" : check.outcome === "PASS" ? "PASSED" : "WARNED", checkResult: check });
    for (const r of rows.filter((x) => x.employeeNo === s.employeeNo && x.status === "OK" && x.code !== "L")) {
      r.ruleCodes = check.items.filter((i) => i.date === r.date).map((i) => i.ruleCode);
      if (failed) r.status = check.items.some((i) => i.date === r.date && i.severity === "BLOCK") ? "RULE_BLOCKED" : "SKIPPED_STAFF_FAILED";
      else if (r.ruleCodes.length) r.status = "WARN";
    }
    if (!failed) ok.push(...list);
  });
  if (!opts.dryRun) {
    if (byStaff.some((b) => b.status === "WARNED") && !opts.warnOverride?.reasonCode) return mockError(422, "OVERRIDE_REASON_REQUIRED", "Give a reason for the warnings");
    save(p, ok, "IMPORT", opts.warnOverride ? { code: opts.warnOverride.reasonCode, text: opts.warnOverride.text } : null);
  }
  const count = (...s: T.ImportRowStatus[]) => rows.filter((r) => s.includes(r.status)).length;
  const staffFailed = byStaff.filter((b) => b.status === "FAILED").length;
  return mockOk({
    importId: nextId(), dryRun: opts.dryRun, byStaff, rows, versionNo: versionNo(p),
    totals: { rows: rows.length, saved: opts.dryRun ? 0 : ok.length, passed: count("OK"), warned: count("WARN"), failed: rows.length - count("OK", "WARN"), staffPassed: byStaff.length - staffFailed, staffFailed },
  } satisfies T.ImportResult);
});

// ── Day detail ─────────────────────────────────────────────

mockRoute("GET", "/roster/grid/day-detail", ({ query }) => {
  const { stationCode: st, date } = query;
  const p = periodOn(st, date);
  const people = [...staffOf(st), ...rotatedIn(st, date)];
  const shifts = !STATION_PROFILES[st] || !p ? [] : ["D", "N"].map((code) => {
    const on = people.filter((s) => effective(s, st, date) === code);
    return {
      shiftCode: code, segments: shiftOf(code)!.segments, teamIds: Array.from(new Set(on.filter((s) => patternCode(s, date) === code).map((s) => s.teamId))),
      members: on.map((s) => ({ staffId: s.staffId, shortName: s.shortName, position: s.position as T.Position, licenseCategories: s.licenseCategories, typeRatings: s.typeRatings, countsInHeadcount: !s.isOjt, teamRole: s.isOjt ? "OJT" : "MEMBER" })),
      coverage: coverage(st, date, code),
    };
  });
  const absent: T.DayDetail["absent"] = [];
  for (const s of staffOf(st)) {
    const rot = rotationOf(s.staffId, date);
    if (rot) absent.push({ staffId: s.staffId, shortName: s.shortName, reason: "ROTATE_OUT", toStationCode: rot.toStationCode });
    else if (onLeave(s, date)) absent.push({ staffId: s.staffId, shortName: s.shortName, reason: "LEAVE" });
    else if (codeAt(s, st, date) === "T") absent.push({ staffId: s.staffId, shortName: s.shortName, reason: "TRAINING", from: date, to: date });
  }
  TEAM_NAMES.forEach((_, t) => {
    const team = staffOf(st).filter((s) => s.teamNo === t);
    if (team.length && teamShift(t, date) === "O") absent.push({ teamId: team[0].teamId, reason: "PATTERN_OFF", staffCount: team.length });
  });
  const suggestions: T.Suggestion[] = [];
  const short = shifts.find((x) => x.coverage.status !== "OK");
  if (short && p && editModeOf(p) !== "NONE") {
    const need = short.coverage.requirements.find((r) => r.status === "SHORT")?.key ?? "B1";
    for (const s of free(p, date, need === "MECH" ? "MECH" : "CS", []).filter((x) => need === "MECH" || (x.licenseCategories as string[]).includes(need))) {
      const changes: T.CellChange[] = [{ staffId: s.staffId, date, shiftCode: short.shiftCode, rowVersion: p.rowVersions.get(key(s.staffId, date)) ?? 1 }];
      const r = evaluate(p, changes).check;
      if (r.outcome === "BLOCK") continue;
      suggestions.push({ suggestionId: `d-${s.staffId}`, summary: { code: "CALL_IN", params: { toStaffId: s.staffId, date, shiftCode: short.shiftCode } }, changes, checkResult: r });
      break;
    }
  }
  return mockOk({ date, periodId: p?.periodId ?? null, versionNo: p ? versionNo(p) : null, shifts, absent, flightsLink: { stationCode: st, date }, suggestions } satisfies T.DayDetail);
});

// ── Training ───────────────────────────────────────────────

mockRoute("POST", "/roster/training-bookings/search", ({ body }) =>
  mockOk(bookings.filter((b) => b.stationCode === body.stationCode && body.statuses.includes(b.status) && (!body.staffIds.length || body.staffIds.includes(b.staffId)) && b.dates.some((d) => d >= body.from && d <= body.to))),
);

/** Whole-day training must not sit on a working shift; a part-day one must sit inside it */
function trainingCheck(staffIds: number[], station: string, dates: string[], start: string | null, end: string | null): CheckResult {
  const items: CheckItem[] = [];
  for (const id of staffIds)
    for (const date of dates) {
      const s = staffById(id)!;
      const code = codeAt(s, station, date);
      if (leaveOf(s, date)) items.push(item("LEAVE_CONFLICT", "BLOCK", s, date));
      else if (!start && works(code)) items.push(item("TRAINING_OVERLAP", "BLOCK", s, date));
      else if (!start) items.push(...checkDay(s, station, date, undefined, new Map([[key(id, date), "T"]])));
      else if (!shiftOf(code)?.segments.some((g) => (g.end > g.start ? start >= g.start && end! <= g.end : start >= g.start && end! > start))) items.push(item("TRAINING_OVERLAP", "BLOCK", s, date));
      const p = periodOn(station, date);
      if (p && editModeOf(p) === "APPROVAL_REQUIRED") items.push(item("FREEZE_PERIOD", "BLOCK", null, date));
    }
  return result(items);
}
function trainingWrite(q: { dryRun: boolean; reason?: Reason | null; overrideReasons?: OverrideReason[] }, station: string, staffIds: number[], dates: string[], start: string | null, end: string | null, store: () => void): MockResponse {
  if (!staffIds.length || !dates.length || staffIds.some((i) => !staffById(i)) || (start && (!end || end <= start))) return mockError(400, "VALIDATION_FAILED", "The training details are not valid");
  const ps = dates.map((d) => periodOn(station, d));
  if (ps.some((p) => !p || editModeOf(p) === "NONE")) return notEditable();
  const check = trainingCheck(staffIds, station, dates, start, end);
  const cells = () => staffIds.flatMap((id) => dates.map((d) => gridCell(staffById(id)!, station, d)));
  if (q.dryRun) return mockOk({ checkResult: check, cells: cells() });
  const err = writeError(ps[0]!, { check, extra: new Map(), mode: editModeOf(ps[0]!) }, q);
  if (err) return err;
  store();
  return mockOk({ checkResult: check, cells: cells() });
}
mockRoute("POST", "/roster/training-bookings", ({ body }) => {
  const q = body as T.TrainingBookingRequest;
  return trainingWrite(q, q.stationCode, [q.staffId], q.dates, q.start, q.end, () =>
    bookings.push({ bookingId: nextId(), staffId: q.staffId, stationCode: q.stationCode, courseCode: q.courseCode, dates: q.dates, start: q.start, end: q.end, status: "PENDING", rowVersion: 1 }),
  );
});
mockRoute("POST", "/roster/training-bookings/:id/cancel", ({ params }) => {
  const b = bookings.find((x) => x.bookingId === Number(params.id));
  if (!b) return notFound();
  b.status = "CANCELLED";
  return mockOk(b);
});
mockRoute("POST", "/roster/training-blocks", ({ body }) => {
  const q = body as T.TrainingBlockRequest;
  return trainingWrite(q, q.stationCode, q.staffIds, [q.date], q.start, q.end, () =>
    blocks.push({ blockId: nextId(), staffIds: q.staffIds, stationCode: q.stationCode, topic: q.topic, date: q.date, start: q.start, end: q.end, rowVersion: 1 }),
  );
});
mockRoute("DELETE", "/roster/training-blocks/:id", ({ params }) => {
  const i = blocks.findIndex((b) => b.blockId === Number(params.id));
  if (i < 0) return notFound();
  blocks.splice(i, 1);
  return mockOk({});
});

// ── Rotation ───────────────────────────────────────────────

mockRoute("POST", "/roster/rotations/search", ({ body }) => {
  const q = body as T.RotationSearch;
  return mockOk(
    rotations.filter(
      (r) => r.status !== "CANCELLED" && (!q.activeOn || (r.startDate <= q.activeOn && r.endDate >= q.activeOn)) && ((q.direction !== "IN" && r.homeStationCode === q.stationCode) || (q.direction !== "OUT" && r.toStationCode === q.stationCode)),
    ),
  );
});
mockRoute("POST", "/roster/rotations", ({ body }) => {
  const q = body as T.RotationRequest;
  const s = staffById(q.staffId);
  if (!s || !q.startDate || q.startDate > q.endDate || q.toStationCode === s.stationCode) return mockError(400, "VALIDATION_FAILED", "The rotation details are not valid");
  if (!can("ROSTER_EDIT", s.stationCode)) return mockError(403, "FORBIDDEN", "Not allowed");
  const overlap = rotations.some((r) => r.staffId === s.staffId && r.status !== "CANCELLED" && r.startDate <= q.endDate && r.endDate >= q.startDate);
  const dates = datesBetween(q.startDate, q.endDate).slice(0, 400);
  const ps = dates.map((d) => periodOn(s.stationCode, d)).filter((p): p is MPeriod => !!p);
  const cellsToClear = dates.map((date) => ({ date, shiftCode: codeAt(s, s.stationCode, date) })).filter((c) => works(c.shiftCode));
  const items = overlap ? [item("ROTATION_OVERLAP", "BLOCK", s, q.startDate)] : [];
  const check = result(items);
  const rotation: T.Rotation = { rotationId: nextId(), staffId: s.staffId, shortName: s.shortName, homeStationCode: s.stationCode, toStationCode: q.toStationCode, startDate: q.startDate, endDate: q.endDate, status: q.startDate <= todayBkk() ? "ACTIVE" : "PLANNED", rowVersion: 1 };
  const res: T.RotationResponse = { rotation, home: { stationCode: s.stationCode, cellsToClear, coverageDelta: [] }, target: { stationCode: q.toStationCode, qualificationCheck: result([]) }, checkResult: check };
  if (q.dryRun) {
    if (!overlap) {
      // Coverage at home as it would be without this person
      rotations.push(rotation);
      res.home.coverageDelta = cellsToClear.filter((c) => c.shiftCode !== "S" && c.shiftCode !== "T").map((c) => coverage(s.stationCode, c.date, c.shiftCode)).filter((c) => c.status !== "OK");
      rotations.pop();
    }
    return mockOk(res);
  }
  if (overlap) return mockError(422, "RULE_BLOCKED", "Already rotated in these dates", check);
  if (ps.some((p) => p.status === "PUBLISHED") && !q.reason?.code) return mockError(400, "VALIDATION_FAILED", "A reason is required");
  rotations.push(rotation);
  return mockOk(res);
});
mockRoute("PUT", "/roster/rotations/:id", ({ params, body }) => {
  const r = rotations.find((x) => x.rotationId === Number(params.id));
  if (!r) return notFound();
  if (body.rowVersion !== r.rowVersion) return mockError(409, "VERSION_CONFLICT", "Changed by someone else");
  if (!body.startDate || body.startDate > body.endDate) return mockError(400, "VALIDATION_FAILED", "The dates are not valid");
  return mockOk(Object.assign(r, { startDate: body.startDate, endDate: body.endDate, rowVersion: r.rowVersion + 1 }));
});
mockRoute("POST", "/roster/rotations/:id/cancel", ({ params }) => {
  const r = rotations.find((x) => x.rotationId === Number(params.id));
  if (!r) return notFound();
  r.status = "CANCELLED";
  return mockOk(r);
});

// ── Summary and export ─────────────────────────────────────

function summaryRow(s: MockStaff, st: string, from: string, to: string, sel: T.VersionSelector | undefined, until: string): T.SummaryRow {
  const dates = datesBetween(from, to);
  const codes = dates.map((d) => effective(s, st, d, sel));
  const h = hoursOf(s, st, from, to, sel);
  const checks = dates.flatMap((d) => checkDay(s, st, d, sel));
  let run = 0;
  let maxNights = 0;
  let minRest: number | null = null;
  codes.forEach((c, i) => {
    run = c === "N" ? run + 1 : 0;
    maxNights = Math.max(maxNights, run);
    if (i && works(c) && works(codes[i - 1])) minRest = Math.min(minRest ?? 9999, restBetween(codes[i - 1], c));
  });
  const n = (c: string) => codes.filter((x) => x === c).length;
  const leaveDays = dates.filter((d) => onLeave(s, d)).length;
  const actual = dates.reduce((sum, d, i) => (d <= until ? sum + (codes[i] === "OFF" ? 0 : duty(codes[i]) + (s.staffId + i) % 3 * 10 - 10) : sum), 0);
  return {
    staff: { staffId: s.staffId, shortName: s.shortName, position: s.position as T.Position, teamId: s.teamId, teamRole: s.isOjt ? "OJT" : "MEMBER" },
    workDays: codes.filter(works).length, offDays: n("OFF") - leaveDays, publicHolidayWorkDays: dates.filter((d, i) => holidayOf(d) && works(codes[i])).length,
    shiftCounts: { D: n("D"), N: n("N"), S: n("S") }, nightShifts: n("N"), leaveDays, trainingDays: n("T"), maxConsecutiveNights: maxNights, minRestMinutes: minRest,
    plannedDutyMinutes: h.dutyMinutes, actualDutyMinutes: until < from ? null : actual, netMinutes: h.netMinutes, otMinutes: h.otMinutes, maxRolling7d: h.maxRolling7d, nightVsTeamAvg: 0,
    ruleViolationCount: checks.length,
    notes: [...(noNight(s) ? [{ code: "PERSONAL_EXCEPTION", params: { exception: "NO_NIGHT_SHIFT" } }] : []), ...(s.isOjt ? [{ code: "OJT" }] : []), ...(checks.some((c) => c.ruleCode === "QUALIFICATION_EXPIRED") ? [{ code: "QUALIFICATION_EXPIRED" }] : [])],
    highlight: checks.length > 0,
  };
}
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const round1 = (n: number) => Math.round(n * 10) / 10;

mockRoute("POST", "/roster/summary", ({ body }) => {
  const q = body as T.SummaryRequest;
  const { from, to } = q.range;
  if (!validRange(from, to)) return mockError(400, "VALIDATION_FAILED", "The date range is not valid");
  const yesterday = addDays(todayBkk(), -1);
  const groups = groupPeople(q.stationCode, from, to, q.groupBy, q.filters ?? {}).map((g) => {
    const rows = g.people.map((s) => summaryRow(s, q.stationCode, from, to, q.versionSelector, yesterday));
    const mean = avg(rows.map((r) => r.nightShifts));
    rows.forEach((r) => (r.nightVsTeamAvg = round1(r.nightShifts - mean)));
    const sum = (f: (r: T.SummaryRow) => number) => rows.reduce((n, r) => n + f(r), 0);
    const subtotal: T.SummaryRow = {
      workDays: sum((r) => r.workDays), offDays: sum((r) => r.offDays), publicHolidayWorkDays: sum((r) => r.publicHolidayWorkDays), shiftCounts: { D: sum((r) => r.shiftCounts.D), N: sum((r) => r.shiftCounts.N), S: sum((r) => r.shiftCounts.S) },
      nightShifts: sum((r) => r.nightShifts), leaveDays: sum((r) => r.leaveDays), trainingDays: sum((r) => r.trainingDays), maxConsecutiveNights: Math.max(0, ...rows.map((r) => r.maxConsecutiveNights)), minRestMinutes: null,
      plannedDutyMinutes: sum((r) => r.plannedDutyMinutes), actualDutyMinutes: yesterday < from ? null : sum((r) => r.actualDutyMinutes ?? 0), netMinutes: sum((r) => r.netMinutes), otMinutes: sum((r) => r.otMinutes), maxRolling7d: null, nightVsTeamAvg: null,
      ruleViolationCount: sum((r) => r.ruleViolationCount), notes: [], highlight: false,
    };
    return { groupKey: g.groupKey, label: g.kind === "ROTATE_IN" ? "Rotated in" : g.label, memberCount: g.people.length, subtotal, rows };
  });
  const rows = groups.flatMap((g) => g.rows);
  const nights = rows.map((r) => r.nightShifts);
  const top = [...rows].sort((a, b) => b.otMinutes - a.otMinutes)[0];
  const all = rows.map((r) => staffById(r.staff!.staffId)!);
  const codes = new Set(all.flatMap((s) => datesBetween(from, to).flatMap((d) => checkDay(s, q.stationCode, d).map((c) => c.ruleCode))));
  return mockOk({
    range: { from, to }, periodClosed: to < todayBkk(), actualsUntil: yesterday < from ? null : yesterday < to ? yesterday : to, attendanceSyncedAt: syncStamp(),
    kpis: {
      plannedDutyMinutes: rows.reduce((n, r) => n + r.plannedDutyMinutes, 0), actualDutyMinutes: yesterday < from ? null : rows.reduce((n, r) => n + (r.actualDutyMinutes ?? 0), 0), netMinutes: rows.reduce((n, r) => n + r.netMinutes, 0), staffCount: rows.length,
      otMinutes: rows.reduce((n, r) => n + r.otMinutes, 0), otTop: top?.otMinutes ? { staffId: top.staff!.staffId, otMinutes: top.otMinutes } : null,
      nightShiftsPerPerson: { avg: round1(avg(nights)), max: Math.max(0, ...nights), min: nights.length ? Math.min(...nights) : 0 },
      publicHolidayWork: { personDays: rows.reduce((n, r) => n + r.publicHolidayWorkDays, 0), dates: datesBetween(from, to).filter(holidayOf) },
      ruleViolations: { staffCount: rows.filter((r) => r.ruleViolationCount).length, ruleCodes: Array.from(codes) },
    },
    groups, definitions: { otBasis: "NET_OVER_48_ROLLING_7D", rolling7dLimitMinutes: 4320, minRestLimitMinutes: 540 }, ruleSetVersion: RULE_SET_VERSION,
  } satisfies T.RosterSummary);
});

// Also takes the report exports (06 R-14), which name a reportCode
mockRoute("POST", "/roster/exports", ({ body }) => {
  const q = body as T.ExportRequest;
  const exportId = nextId();
  const job: T.ExportJob = { exportId, status: "QUEUED", fileName: body.reportCode ? `${body.reportCode}_${body.lang}.${body.format.toLowerCase()}` : `Roster_${q.stationCode}_${q.from.slice(0, 7)}_${q.language}.${q.format.toLowerCase()}`, warnings: !body.reportCode && q.to >= todayBkk() ? ["PERIOD_NOT_CLOSED"] : [] };
  exportsMap.set(exportId, { job, polls: 0 });
  return { ...mockOk({ exportId, status: "QUEUED" }), status: 202 };
});
mockRoute("GET", "/roster/exports/:id", ({ params }) => {
  const e = exportsMap.get(Number(params.id));
  if (!e) return notFound();
  e.polls++;
  e.job.status = e.polls < 2 ? "RUNNING" : "READY";
  return mockOk({ ...e.job });
});
const feed = () => ({ feedUrl: `https://example.invalid/roster/calendar-feeds/${feedToken}.ics`, createdAt: nowIso(), lastFetchedAt: null });
mockRoute("GET", "/roster/calendar-feeds/me", () => mockOk(feed()));
mockRoute("POST", "/roster/calendar-feeds/me/rotate", () => {
  feedToken = `demo-${nextId()}`;
  return mockOk(feed());
});

// ── Periods and versions ───────────────────────────────────

const publishBy = (start: string) => addDays(addMonths(start, -1), 19);
const ackCount = (p: MPeriod) => ({ acknowledged: Array.from(p.acks.values()).filter((a) => a.status === "ACKNOWLEDGED").length, total: p.acks.size });

mockRoute("POST", "/roster/periods/search", ({ body }) => {
  const q = body as T.PeriodSearchRequest;
  const wanted = q.stationCodes?.length ? q.stationCodes : stations();
  const list: T.PeriodListItem[] = periods
    .filter((p) => wanted.includes(p.stationCode) && (!q.month || p.startDate.startsWith(q.month)))
    .map((p) => ({
      ...stripPeriod(p), plannedPublishDate: publishBy(p.startDate), hardRuleViolations: ["DRAFT", "IN_REVIEW"].includes(p.status) ? metrics(p, "WORKING").hardRuleViolations : 0, submittedAt: p.submittedAt,
      postPublishEditCount: p.versions.filter((v) => v.meta.origin === "POST_PUBLISH_EDIT").length, ack: p.status === "PUBLISHED" ? ackCount(p) : null,
    }));
  if (q.includeNotStarted) {
    const start = q.month ? `${q.month}-01` : addMonths(todayBkk(), 1);
    for (const st of wanted) if (STATION_PROFILES[st] && !periodOn(st, start)) list.push({ periodId: null, stationCode: st, startDate: start, endDate: monthEnd(start), status: "NOT_STARTED", plannedPublishDate: publishBy(start) });
  }
  const counts: Record<string, number> = { all: list.length };
  list.forEach((i) => (counts[i.status] = (counts[i.status] ?? 0) + 1));
  list.sort((a, b) => b.startDate.localeCompare(a.startDate) || stationIndex(a.stationCode) - stationIndex(b.stationCode));
  return mockOk({ counts, items: list.filter((i) => !q.statuses?.length || q.statuses.includes(i.status)), humanOsSyncedAt: syncStamp() } satisfies T.PeriodSearchResult);
});

function detail(p: MPeriod): T.PeriodDetail {
  const s = addMonths(p.startDate, -1);
  const st = p.stationCode;
  const mode = editModeOf(p);
  const mine = p.submittedBy?.staffId === ME.staffId;
  return {
    period: stripPeriod(p),
    milestones: { draftFrom: s, draftTo: addDays(s, 9), submitBy: addDays(s, 14), publishBy: publishBy(p.startDate), ackBy: addDays(s, 22), freezeFrom: p.freezeFrom!, freezeTo: addDays(p.startDate, -1) },
    integrationPhase: "HUMAN_OS_MASTER", workingVersion: versionView(p, working(p)), submittedBy: p.submittedBy, approvedBy: p.approvedBy, rejectedReason: p.rejectedReason,
    myPermissions: {
      canEdit: mode !== "NONE", editMode: mode, canSubmit: p.status === "DRAFT" && can("ROSTER_PUBLISH", st), canApprove: p.status === "IN_REVIEW" && can("ROSTER_APPROVE", st) && !mine, canPublish: p.status === "APPROVED" && can("ROSTER_PUBLISH", st),
      canExportHr: hasRole(MOCK_ME, "PLANNER", st) || hasRole(MOCK_ME, "HR", st), canRemind: p.status === "PUBLISHED",
    },
    pendingChangeRequestCount: p.status === "PUBLISHED" && st === "BKK" ? 2 : 0,
  };
}

mockRoute("POST", "/roster/periods", ({ body }) => {
  const q = body as T.CreatePeriodRequest;
  if (!can("ROSTER_EDIT", q.stationCode)) return mockError(403, "FORBIDDEN", "Not allowed");
  if (periodOn(q.stationCode, q.startDate) || periodOn(q.stationCode, q.endDate)) return mockError(409, "PERIOD_OVERLAP", "The station already has a roster for these dates");
  const p = newPeriod(q.stationCode, q.startDate, "DRAFT");
  working(p).meta.origin = q.initialSource === "COPY_PREVIOUS" ? "COPY" : q.initialSource;
  working(p).meta.createdAt = nowIso();
  working(p).meta.createdBy = ME;
  return mockOk(detail(p));
});
mockRoute("GET", "/roster/periods/:id", ({ params }) => {
  const p = periodById(params.id);
  return p ? mockOk(detail(p)) : notFound();
});
mockRoute("GET", "/roster/periods/:id/versions", ({ params }) => {
  const p = periodById(params.id);
  return p ? mockOk([...p.versions].reverse().map((v) => versionView(p, v))) : notFound();
});
mockRoute("GET", "/roster/periods/:id/versions/compare", ({ params, query }) => {
  const p = periodById(params.id);
  const [base, target] = [Number(query.base), Number(query.target)];
  if (!p || !p.versions[base - 1] || !p.versions[target - 1]) return notFound();
  const source = p.versions[target - 1].meta.origin === "IMPORT" ? "IMPORT" : "MANUAL";
  const keys = new Set([...Array.from(p.versions[base - 1].codes.keys()), ...Array.from(p.versions[target - 1].codes.keys())]);
  const cells = Array.from(keys).map((k) => {
    const [id, date] = k.split("|");
    const s = staffById(Number(id))!;
    return { staffId: s.staffId, shortName: s.shortName, date, before: codeAt(s, p.stationCode, date, base) || "OFF", after: codeAt(s, p.stationCode, date, target) || "OFF", source };
  }).filter((c) => c.before !== c.after).sort((a, b) => a.date.localeCompare(b.date));
  return mockOk({
    base, target, changedCellCount: cells.length, affectedStaffCount: new Set(cells.map((c) => c.staffId)).size, bySource: cells.length ? { [source]: cells.length } : {},
    metrics: { base: metrics(p, base), target: metrics(p, target) }, manualEdits: [], cells: query.includeCells === "true" ? cells : undefined,
  } satisfies T.VersionCompare);
});
mockRoute("POST", "/roster/periods/:id/versions", ({ params, body }) => {
  const p = periodById(params.id);
  if (!p) return notFound();
  const q = body as T.NewVersionRequest;
  if (p.status !== "DRAFT" || !can("ROSTER_EDIT", p.stationCode)) return notEditable();
  if (q.expectedVersionNo !== versionNo(p)) return conflict(p);
  const from = q.action === "RESTORE" ? p.versions[(q.fromVersion ?? 0) - 1] : working(p);
  if (!from) return notFound();
  const v = pushVersion(p, q.action === "RESTORE" ? "RESTORE" : "MANUAL", ME, q.note);
  v.codes = new Map(from.codes);
  if (q.action === "RESTORE") v.meta.restoredFromVersion = q.fromVersion;
  return mockOk(versionView(p, v));
});

function checklist(p: MPeriod): T.PublishChecklist {
  const m = metrics(p, "WORKING");
  const people = staffOf(p.stationCode);
  const dates = datesBetween(p.startDate, p.endDate);
  const pending = people.filter((s) => dates.some((d) => leaveOf(s, d)?.status === "PENDING")).length;
  const expiring = people.filter((s) => qualAlert(s)).length;
  const prev = periodOn(p.stationCode, addDays(p.startDate, -1));
  const items: T.ChecklistItem[] = [
    { code: "HARD_RULES", level: m.hardRuleViolations ? "RED" : "GREEN", params: { count: m.hardRuleViolations } },
    { code: "CRS_COVERAGE", level: "GREEN", params: { pct: m.crsCoveragePct, hours: Math.round(m.crsShortMinutes / 60) } },
    { code: "PENDING_LEAVE", level: pending ? "ORANGE" : "GREEN", params: { count: pending }, requiresReason: pending > 0 },
    { code: "QUALIFICATION_EXPIRING_IN_PERIOD", level: expiring ? "ORANGE" : "GREEN", params: { count: expiring }, requiresReason: expiring > 0 },
    { code: "PERSONAL_EXCEPTIONS", level: "GREEN", params: { count: people.filter(noNight).length } },
  ];
  return {
    versionNo: versionNo(p), checkedAt: nowIso(), ruleSetVersion: RULE_SET_VERSION, canSubmit: !items.some((i) => i.level === "RED"), items,
    previousPeriodComparison: prev ? { previousPeriodId: prev.periodId, metrics: { previous: metrics(prev, "WORKING"), current: m } } : null,
  };
}
mockRoute("GET", "/roster/periods/:id/publish-checklist", ({ params }) => {
  const p = periodById(params.id);
  return p ? mockOk(checklist(p)) : notFound();
});

/** Moves a period to the next status, after the checks every step shares */
function step(id: string, body: any, from: T.PeriodStatus, permission: string, act: (p: MPeriod) => MockResponse): MockResponse {
  const p = periodById(id);
  if (!p) return notFound();
  if (!can(permission, p.stationCode)) return mockError(403, "FORBIDDEN", "Not allowed");
  if (p.status !== from) return notEditable();
  if (body.versionNo !== versionNo(p)) return conflict(p);
  return act(p);
}
mockRoute("POST", "/roster/periods/:id/submit", ({ params, body }) =>
  step(params.id, body, "DRAFT", "ROSTER_PUBLISH", (p) => {
    const c = checklist(p);
    if (!c.canSubmit) return mockError(422, "CHECKLIST_BLOCKED", "The checklist has red items", c);
    if (c.items.some((i) => i.requiresReason && !body.orangeReasons?.some((r: any) => r.code === i.code && r.reasonCode))) return mockError(422, "OVERRIDE_REASON_REQUIRED", "Give a reason for every orange item");
    Object.assign(p, { status: "IN_REVIEW", submittedBy: ME, submittedAt: nowIso(), rejectedReason: null });
    return mockOk(stripPeriod(p));
  }),
);
mockRoute("POST", "/roster/periods/:id/approve", ({ params, body }) =>
  step(params.id, body, "IN_REVIEW", "ROSTER_APPROVE", (p) => {
    if (p.submittedBy?.staffId === ME.staffId) return mockError(403, "SELF_APPROVAL_NOT_ALLOWED", "You submitted this roster");
    Object.assign(p, { status: "APPROVED", approvedBy: ME });
    return mockOk(stripPeriod(p));
  }),
);
mockRoute("POST", "/roster/periods/:id/reject", ({ params, body }) =>
  step(params.id, body, "IN_REVIEW", "ROSTER_APPROVE", (p) => {
    if (!body.reason?.code) return mockError(400, "VALIDATION_FAILED", "A reason is required");
    Object.assign(p, { status: "DRAFT", rejectedReason: body.reason });
    return mockOk(stripPeriod(p));
  }),
);
mockRoute("POST", "/roster/periods/:id/publish", ({ params, body }) =>
  step(params.id, body, "APPROVED", "ROSTER_PUBLISH", (p) => {
    const c = checklist(p);
    if (!c.canSubmit) return mockError(422, "CHECKLIST_BLOCKED", "The checklist has red items", c);
    p.status = "PUBLISHED";
    markPublished(p);
    startAcks(p, 0);
    return mockOk({ period: stripPeriod(p), notifiedStaffCount: p.acks.size, humanOs: { phase: 1, proposalCount: proposals(p).length, proposalsSent: false } });
  }),
);

// ── Acknowledgement, Human OS, end of shift ────────────────

mockRoute("POST", "/roster/periods/:id/acknowledgements/search", ({ params, body }) => {
  const p = periodById(params.id);
  if (!p) return notFound();
  const all = Array.from(p.acks.values());
  const n = (...s: T.AckStatus[]) => all.filter((a) => s.includes(a.status)).length;
  return mockOk({ summary: { total: all.length, acknowledged: n("ACKNOWLEDGED"), pending: n("PENDING", "VIEWED"), problemReported: n("PROBLEM_REPORTED") }, items: all.filter((a) => !body.statuses?.length || body.statuses.includes(a.status)) } satisfies T.AckSearchResult);
});
mockRoute("POST", "/roster/periods/:id/acknowledgements/remind", ({ params, body }) => {
  const p = periodById(params.id);
  if (!p) return notFound();
  const list = Array.from(p.acks.values()).filter((a) => ["PENDING", "VIEWED"].includes(a.status) && (!body.staffIds?.length || body.staffIds.includes(a.staffId)));
  list.forEach((a) => a.remindCount++);
  return mockOk({ remindedCount: list.length });
});

/** Cells the platform changed compared with Human OS */
function proposals(p: MPeriod): T.HumanOsProposals["items"] {
  return Array.from(working(p).codes).flatMap(([k, code]) => {
    const [id, date] = k.split("|");
    const s = staffById(Number(id))!;
    const base = baseCode(s, date);
    return base === code ? [] : [{ proposalId: s.staffId * 10000 + +date.slice(5).replace("-", ""), staffId: s.staffId, shortName: s.shortName, employeeNo: s.employeeNo, date, humanOsShiftCode: base, proposedShiftCode: code, status: p.sent.has(`${k}|${code}`) ? "SENT" : "OPEN" }];
  });
}
mockRoute("GET", "/roster/periods/:id/human-os/proposals", ({ params }) => {
  const p = periodById(params.id);
  if (!p) return notFound();
  const items = proposals(p);
  return mockOk({ items, summary: { open: items.filter((i) => i.status === "OPEN").length, sent: items.filter((i) => i.status === "SENT").length, applied: 0 } });
});
mockRoute("POST", "/roster/periods/:id/human-os/proposals/send", ({ params }) => {
  const p = periodById(params.id);
  if (!p) return notFound();
  const open = proposals(p).filter((i) => i.status === "OPEN");
  open.forEach((i) => p.sent.add(`${key(i.staffId, i.date)}|${i.proposedShiftCode}`));
  return mockOk({ sentCount: open.length });
});
mockRoute("POST", "/roster/periods/:id/human-os/pull", ({ params }) => {
  const p = periodById(params.id);
  if (!p) return notFound();
  if (p.status !== "DRAFT") return notEditable();
  pushVersion(p, "HUMAN_OS_PULL", ME);
  return mockOk({ versionNo: versionNo(p), changedFromHumanOs: 0, proposalsStillOpen: proposals(p).length, proposalsApplied: 0, syncedAt: nowIso() });
});
mockRoute("GET", "/roster/shift-edit-summaries", ({ query }) => {
  const p = periodOn(query.stationCode, query.date);
  const changes = (p?.log ?? []).filter((l) => l.date === query.date && (l.before === query.shiftCode || l.after === query.shiftCode)).map((l) => ({ ...l, shortName: staffById(l.staffId)?.shortName }));
  return mockOk({
    stationCode: query.stationCode, date: query.date, shiftCode: query.shiftCode, dutyEngineer: null, rosterChanges: changes, requestsCreated: [],
    unacknowledged: changes.filter((c) => c.ack && c.ack.status !== "ACKNOWLEDGED").map((c) => ({ staffId: c.staffId, shortName: c.shortName, changeId: c.changeId })),
    counts: { cellChanges: changes.filter((c) => c.channel !== "SWAP").length, swaps: changes.filter((c) => c.channel === "SWAP").length, callouts: 0, extensions: 0 },
  } satisfies T.ShiftEditSummary);
});

/** For the Requests mock, which reads and changes the same roster */
export const scheduleMock = { codeAt, effective, leaveOf, coverage, hoursOf, checkDay, evaluate, save, item, result, shiftOf, periodOn, rotationOf, bookings, periods };

/** For the Auto-roster mock, which builds versions of these rosters */
export const autoRosterMock = { ME, periods, periodById, working, codeAt, checkDay, key, nextId, pushVersion, metrics, noNight, effective, leaveOf, rotationOf, result, item, can, isDraft: (p: MPeriod) => p.status === "DRAFT" };
export type MockPeriod = MPeriod;
