/**
 * Mock of the Requests & events and My Work endpoints (api-spec/03), mock mode only.
 * Reads and changes the same made-up roster as the Work Schedule mock.
 *
 * IMPORTANT: the "rules" here are simple stand-ins. The real rule engine runs on the server.
 * The signed-in user is a planner (station manager at HKT); My Work shows a made-up BKK technician.
 */
import { mockError, mockOk, mockRoute, type MockResponse } from "../common/mockServer";
import type { CheckItem, CheckResult, Reason } from "../common/types";
import type { CellChange } from "../schedule/types";
import { canDo, hasRole } from "@/lib/roster/access";
import { itemsNeedingReason } from "@/lib/roster/checkResult";
import { datesBetween, mondayOf, monthEnd, monthStart } from "@/lib/roster/schedule/grid";
import { stationLocalToUtc, toStationDate } from "@/lib/roster/time";
import { MOCK_ME, TEAM_NAMES, activeAssignmentsOfStaff, addDays, addMin, flightsOfDay, getFlight, ms, nowIso, staffById, staffOf, store, todayAt, tzOf, type MockStaff } from "../flight-roster/mockData";
import { scheduleMock as S } from "../schedule/mock";
import type * as T from "./types";

type Period = NonNullable<ReturnType<typeof S.periodOn>>;
interface M {
  r: T.RosterRequest;
  history: T.RequestDetail["history"];
  stageAt: Record<string, string>;
  links: { id: number; relation: T.RequestDetail["linked"][number]["relation"] }[];
  suggestions: (T.RequestSuggestion & { changes?: CellChange[] })[];
}
const all: M[] = [];
let seq = 500;
const ME: T.Person = { staffId: MOCK_ME.user.staffId ?? 1001, shortName: MOCK_ME.user.nameEn };
const LEAD: T.Person = { staffId: 1004, shortName: "Pongsak W." };
const HUMAN_OS = "https://human-os.example/leave";

const today = (st = "BKK") => todayAt(st);
const personOf = (id: number): T.Person => ({ staffId: id, shortName: staffById(id)?.shortName ?? [ME, LEAD].find((p) => p.staffId === id)?.shortName ?? `#${id}` });
const local = (st: string, date: string, time: string) => stationLocalToUtc(date, time, tzOf(st));
const segmentsOf = (code: string): T.Segment[] => S.shiftOf(code)?.segments ?? [];
const isWork = (code: string) => !!S.shiftOf(code)?.dutyMinutes;
/** Start and end of a shift in UTC, null on a day off */
function windowOf(st: string, date: string, code: string) {
  const seg = segmentsOf(code);
  if (!seg.length) return null;
  const end = seg[seg.length - 1].end;
  return { start: local(st, date, seg[0].start), end: local(st, end <= seg[0].start ? addDays(date, 1) : date, end) };
}
const licensed = (s: MockStaff, q: T.Requirement) =>
  !s.isOjt && (q.role === "MECH" ? s.position === "MECH" : (s.licenseCategories as string[]).includes(q.role) && (!q.aircraftTypeCode || s.typeRatings.includes(q.aircraftTypeCode)));
const available = (s: MockStaff, st: string, date: string) => S.codeAt(s, st, date) === "OFF" && !S.leaveOf(s, date);

// ── Store ──────────────────────────────────────────────────

const STAGES: Record<T.RequestType, string[]> = {
  LEAVE: ["HUMAN_OS_PENDING", "HUMAN_OS_APPROVED", "IN_ROSTER"],
  SWAP: ["AWAITING_COUNTERPARTY", "CHECKED", "AWAITING_APPROVAL", "APPLIED"],
  OPEN_SHIFT: ["OPEN", "SELECTING", "FILLED"],
  OT: ["CHECKED", "AWAITING_APPROVAL", "APPROVED", "EXPORTED"],
  CALLOUT: ["OPENED", "SELECTING", "CALLED", "ARRIVED", "CLOSED"],
  SCHEDULE_CHANGE: ["AWAITING_APPROVAL", "APPLIED"],
};

type Init = Pick<T.RosterRequest, "type" | "payload" | "stationCode" | "subjectStaffIds" | "stage" | "dateFrom" | "dateTo"> & Partial<T.RosterRequest>;
function add(q: Init, reason: Reason | null = null): M {
  const id = ++seq;
  const r = {
    requestId: id, requestNo: `REQ-${q.stationCode}-${today().slice(0, 4)}-${String(id).padStart(5, "0")}`, requestedBy: ME, status: "PENDING", priority: "NORMAL", ruleIssue: false,
    origin: "PLANNER", source: "PLATFORM", createdAt: nowIso(), reason, rowVersion: 1, ...q,
  } as T.RosterRequest;
  const m: M = { r, history: [], stageAt: { [r.stage]: r.createdAt }, links: [], suggestions: [] };
  all.push(m);
  log(m, "CREATED", reason, r.requestedBy?.shortName ?? "System", r.createdAt);
  return m;
}
function log(m: M, action: string, reason: Reason | null = null, actorName = ME.shortName, at = nowIso()) {
  m.history.unshift({ at, actorName, action, reason });
}
function move(m: M, stage: string, status?: T.RequestStatus) {
  m.r.stage = stage;
  m.stageAt[stage] ??= nowIso();
  if (status) m.r.status = status;
  m.r.rowVersion++;
}
function link(from: M, to: M) {
  from.links.push({ id: to.r.requestId, relation: "CAUSES" });
  to.links.push({ id: from.r.requestId, relation: "CAUSED_BY" });
}
const linkTo = (m: M, id?: number | null) => {
  const other = id ? find(id) : undefined;
  if (other) link(other, m);
};
const find = (id: number | string) => all.find((m) => m.r.requestId === Number(id));
const isOpen = (m: M) => m.r.status === "PENDING";

// ── Roster changes ─────────────────────────────────────────

const changesOfSwap = (p: T.SwapPayload): CellChange[] => p.beforeAfter.map((b) => ({ staffId: b.staffId, date: b.date, shiftCode: b.after }) as CellChange);
const EMPTY = (): CheckResult => S.result([]);

/** Checks changes that may touch more than one roster period; freeze is the approver's own call */
function checkChanges(st: string, changes: CellChange[]): { check: CheckResult; periods: Map<Period, CellChange[]> } | null {
  const periods = new Map<Period, CellChange[]>();
  for (const c of changes) {
    const p = S.periodOn(st, c.date);
    if (!p || p.status !== "PUBLISHED") return null;
    periods.set(p, [...(periods.get(p) ?? []), c]);
  }
  const items = Array.from(periods, ([p, list]) => S.evaluate(p, list).check.items.filter((i) => i.severity !== "APPROVAL_REQUIRED")).flat();
  return { check: S.result(items), periods };
}
const notPublished = () => mockError(409, "ROSTER_NOT_PUBLISHED", "The roster for this date is not published");
const invalid = () => mockError(409, "INVALID_STATE", "The request cannot do this in its current state");
const notFound = () => mockError(404, "NOT_FOUND", "Not found");
const forbidden = () => mockError(403, "FORBIDDEN", "You do not have permission for this");
const required = (field: string) => mockError(400, "VALIDATION_FAILED", "Required information is missing", { fields: { [field]: "REQUIRED" } });

function writeError(check: CheckResult, body: T.CheckedBody): MockResponse | null {
  if (check.outcome === "BLOCK") return mockError(422, "RULE_BLOCKED", "A rule blocks this", check);
  const missing = itemsNeedingReason(check).some((i) => !body.overrideReasons?.some((r) => r.ruleCode === i.ruleCode && r.reasonCode));
  return missing ? mockError(422, "OVERRIDE_REASON_REQUIRED", "Give a reason for every warning", check) : null;
}
/** dryRun → check; otherwise the rules, then `apply` */
function checked(m: M | null, body: T.CheckedBody, check: CheckResult, apply: () => void): MockResponse {
  if (body.dryRun) return mockOk({ request: m?.r ?? null, checkResult: check });
  if (m && body.rowVersion !== undefined && body.rowVersion !== m.r.rowVersion) return mockError(409, "VERSION_CONFLICT", "This request changed", { rowVersion: m.r.rowVersion });
  const err = writeError(check, body);
  if (err) return err;
  apply();
  return mockOk({ request: m?.r ?? all[all.length - 1].r, checkResult: check });
}
function saveChanges(st: string, changes: CellChange[], reason: Reason | null) {
  checkChanges(st, changes)?.periods.forEach((list, p) => S.save(p, list, "REQUEST_APPROVED", reason));
}

// ── OT ─────────────────────────────────────────────────────

function nextShift(s: MockStaff, from: string) {
  for (const date of datesBetween(addDays(from, 1), addDays(from, 10))) {
    const shiftCode = S.effective(s, s.stationCode, date);
    const w = windowOf(s.stationCode, date, shiftCode);
    if (w) return { date, shiftCode, startAt: w.start };
  }
  return undefined;
}
function otMetrics(s: MockStaff, date: string, endAt: string, minutes: number): T.OtMetrics {
  const month = S.hoursOf(s, s.stationCode, monthStart(date), monthEnd(date));
  const week = S.hoursOf(s, s.stationCode, addDays(date, -6), date);
  const next = nextShift(s, date);
  return {
    otMonthBefore: month.otMinutes, otMonthAfter: month.otMinutes + minutes, ot7dNetOver48: Math.max(0, week.netMinutes - 2880) + minutes, ot7dCap: 2160,
    duty7d: week.dutyMinutes + minutes, duty7dCap: 4320, nextShift: next, restBeforeNextMin: next ? Math.round((ms(next.startAt) - ms(endAt)) / 60000) : undefined,
  };
}
function otCheck(s: MockStaff, p: { kind: string; date: string; startAt: string; endAt: string; minutes: number; metrics: T.OtMetrics }): CheckResult {
  const items: CheckItem[] = [];
  const k = p.metrics;
  if (S.leaveOf(s, p.date)?.status === "APPROVED") items.push(S.item("LEAVE_CONFLICT", "BLOCK", s, p.date));
  if (k.ot7dNetOver48 > k.ot7dCap) items.push(S.item("OT_ROLLING_7D", "BLOCK", s, p.date, { actual: k.ot7dNetOver48 / 60, limit: k.ot7dCap / 60 }));
  if (k.duty7d > k.duty7dCap) items.push(S.item("DUTY_HOURS_ROLLING_7D", "BLOCK", s, p.date, { actual: k.duty7d / 60, limit: k.duty7dCap / 60 }));
  if (k.restBeforeNextMin !== undefined && k.restBeforeNextMin < 540) items.push(S.item("REST_BETWEEN_SHIFTS", "BLOCK", s, p.date, { actual: k.restBeforeNextMin, required: 540 }));
  if (p.kind === "EXTEND_SHIFT") {
    const w = windowOf(s.stationCode, p.date, S.effective(s, s.stationCode, p.date));
    if (!w) items.push(S.item("OT_NO_SHIFT", "BLOCK", s, p.date));
    else {
      const total = (ms(w.end) - ms(w.start)) / 60000 + p.minutes;
      if (total > 720) items.push(S.item("SHIFT_EXTENSION", "APPROVAL_REQUIRED", s, p.date, { totalMinutes: total, limit: 720 }));
    }
  } else {
    const prev = [addDays(p.date, -1), p.date].map((d) => windowOf(s.stationCode, d, S.effective(s, s.stationCode, d))).find((w) => w && ms(w.end) > ms(p.startAt) - 540 * 60000 && ms(w.start) < ms(p.endAt));
    if (prev) items.push(S.item("REST_BETWEEN_SHIFTS", "BLOCK", s, p.date, { actual: Math.max(0, Math.round((ms(p.startAt) - ms(prev.end)) / 60000)), required: 540 }));
  }
  return S.result(items);
}
function makeOt(s: MockStaff, q: { kind: T.OtPayload["kind"]; planning?: T.OtPayload["planning"]; startAt: string; minutes: number; text: string; date?: string }): T.OtPayload {
  const endAt = addMin(q.startAt, q.minutes);
  const date = q.date ?? toStationDate(q.startAt, tzOf(s.stationCode));
  return { planning: q.planning ?? "PLANNED", kind: q.kind, staffId: s.staffId, date, startAt: q.startAt, endAt, minutes: q.minutes, cause: { text: q.text }, metrics: otMetrics(s, date, endAt, q.minutes), exportStatus: "NOT_READY" };
}
const addOt = (s: MockStaff, p: T.OtPayload, extra: Partial<T.RosterRequest> = {}, reason: Reason | null = null) =>
  add({ type: "OT", payload: p, stationCode: s.stationCode, subjectStaffIds: [s.staffId], stage: "AWAITING_APPROVAL", dateFrom: p.date, dateTo: p.date, approverRole: "STATION_MANAGER", ...extra } as Init, reason);

// ── Swaps ──────────────────────────────────────────────────

function swapOf(st: string, aId: number, aDate: string, bId: number, bDate: string): T.SwapPayload | null {
  const [a, b] = [staffById(aId), staffById(bId)];
  if (!a || !b || aId === bId) return null;
  const code = (s: MockStaff, d: string) => S.codeAt(s, st, d) || "OFF";
  const beforeAfter: T.BeforeAfter[] = (aDate === bDate ? [aDate] : [aDate, bDate]).flatMap((date) => [
    { staffId: aId, date, before: code(a, date), after: code(b, date) },
    { staffId: bId, date, before: code(b, date), after: code(a, date) },
  ]);
  return {
    mode: "EXCHANGE", requester: { staffId: aId, date: aDate, shiftCode: code(a, aDate) }, counterparty: { staffId: bId, date: bDate, shiftCode: code(b, bDate) },
    autoApproveEligible: false, beforeAfter,
    linkedMoves: staffOf(st).filter((s) => s.isOjt && (s.mentorId === aId || s.mentorId === bId)).slice(0, 1).map((s) => ({ staffId: s.staffId, fromDate: s.mentorId === aId ? aDate : bDate, toDate: s.mentorId === aId ? bDate : aDate, reason: "FOLLOWS_MENTOR" })),
  };
}
function swapCheck(st: string, p: T.SwapPayload) {
  const c = checkChanges(st, changesOfSwap(p));
  if (!c) return null;
  const items = p.linkedMoves.map((l) => S.item("OJT_FOLLOWS_MENTOR", "INFO", staffById(l.staffId)!, l.toDate));
  return S.result([...c.check.items, ...items]);
}
function swapCandidates(s: MockStaff, date: string, from: string, to: string): T.SwapCandidate[] {
  const st = s.stationCode;
  const out: T.SwapCandidate[] = [];
  for (const d of datesBetween(from, to)) {
    if (d !== date && !available(s, st, d)) continue;
    for (const b of staffOf(st)) {
      if (b === s || b.isOjt || b.position !== s.position || S.leaveOf(b, d) || S.leaveOf(b, date)) continue;
      if (s.position === "CS" && !s.licenseCategories.some((l) => b.licenseCategories.includes(l))) continue;
      const theirs = S.codeAt(b, st, d);
      if (!isWork(theirs) && d !== date) continue;
      if (d === date ? !theirs || theirs === S.codeAt(s, st, date) || !isWork(theirs) : S.codeAt(b, st, date) !== "OFF") continue;
      const pay = swapOf(st, s.staffId, date, b.staffId, d)!;
      const extra = new Map(pay.beforeAfter.map((x) => [`${x.staffId}|${x.date}`, x.after]));
      const items = [s, b].flatMap((x) => datesBetween(addDays(date < d ? date : d, -1), addDays(date > d ? date : d, 6)).flatMap((x2) => S.checkDay(x, st, x2, undefined, extra).filter((i) => i.severity === "BLOCK" || pay.beforeAfter.some((z) => z.date === x2))));
      const check = S.result(items);
      if (check.outcome === "BLOCK") continue;
      out.push({ staffId: b.staffId, shortName: b.shortName, teamName: TEAM_NAMES[b.teamNo], theirDate: d, theirShiftCode: theirs, outcome: check.outcome });
      if (out.length >= 12) return out;
    }
  }
  return out;
}

// ── Candidates ─────────────────────────────────────────────

const openCheck = (s: MockStaff, p: T.OpenShiftPayload, st: string) => checkChanges(st, [{ staffId: s.staffId, date: p.date, shiftCode: p.shiftCode } as CellChange])?.check ?? EMPTY();

function openCandidates(m: M): T.OpenShiftCandidate[] {
  if (m.r.type !== "OPEN_SHIFT") return [];
  const { payload: p, stationCode: st } = m.r;
  const start = windowOf(st, p.date, p.shiftCode)!.start;
  const list = staffOf(st)
    .filter((s) => licensed(s, p.requirement) && !isWork(S.codeAt(s, st, p.date) || "OFF"))
    .map((s): T.OpenShiftCandidate => {
      const rot = S.rotationOf(s.staffId, p.date);
      const prev = [1, 2, 3].map((n) => windowOf(st, addDays(p.date, -n), S.effective(s, st, addDays(p.date, -n)))).find(Boolean);
      const checkResult = openCheck(s, p, st);
      const month = datesBetween(monthStart(p.date), monthEnd(p.date));
      return {
        staffId: s.staffId, shortName: s.shortName, teamName: TEAM_NAMES[s.teamNo], rank: 0, recommended: false,
        fairness: { nightShiftsMonth: month.filter((d) => S.effective(s, st, d) === "N").length, otMonthMin: S.hoursOf(s, st, monthStart(p.date), monthEnd(p.date)).otMinutes, restBeforeMin: prev ? Math.round((ms(start) - ms(prev.end)) / 60000) : 4320 },
        offerResponse: p.offeredTo.find((o) => o.staffId === s.staffId)?.response ?? "NOT_OFFERED",
        availability: rot ? "ROTATED_AWAY" : S.leaveOf(s, p.date)?.status === "APPROVED" ? "ON_LEAVE" : "AVAILABLE", currentStationCode: rot?.toStationCode, outcome: checkResult.outcome, checkResult,
      };
    });
  const score = (c: T.OpenShiftCandidate) => (c.availability !== "AVAILABLE" || c.outcome === "BLOCK" ? 1e6 : 0) + (c.offerResponse === "DECLINED" ? 1e5 : c.offerResponse === "INTERESTED" ? 0 : 1e4) + (c.outcome === "WARN" ? 500 : 0) + c.fairness.nightShiftsMonth * 10 + c.fairness.otMonthMin / 60;
  list.sort((a, b) => score(a) - score(b));
  list.forEach((c, i) => Object.assign(c, { rank: i + 1, recommended: i === 0 && score(c) < 1e5 }));
  return list;
}
const eligible = (c: T.OpenShiftCandidate) => c.availability === "AVAILABLE" && c.outcome !== "BLOCK";

const TIER = [["ON_SHIFT", "REASSIGN"], ["EXTEND_SHIFT", "EXTEND_SHIFT"], ["OFF_DUTY", "CALL_IN"], ["NEARBY_STATION", "REQUEST_STATION"]] as const;
const NEARBY: Record<string, string[]> = { BKK: ["DMK"], DMK: ["BKK"], HKT: ["KBV"], KBV: ["HKT"], CNX: ["CEI"], CEI: ["CNX"], HDY: ["HKT"] };

function calloutCandidates(m: M): T.CalloutCandidateList {
  if (m.r.type !== "CALLOUT") return { tiers: [], items: [] };
  const { payload: p, stationCode: st } = m.r;
  const now = Date.now();
  const items: T.CalloutCandidate[] = [];
  const windows = (s: MockStaff) => [addDays(today(st), -1), today(st)].map((d) => windowOf(st, d, S.effective(s, st, d))).filter((w) => !!w);
  for (const need of p.needs.length ? p.needs : [{ role: "B1", count: 1 } as T.Need])
    for (const s of staffOf(st)) {
      if (!licensed(s, need) || p.callees.some((c) => c.staffId === s.staffId && !c.declinedAt && !c.releasedAt) || items.some((i) => i.staffId === s.staffId) || S.leaveOf(s, today(st)) || !S.codeAt(s, st, today(st))) continue;
      const ws = windows(s);
      const on = ws.find((w) => ms(w.start) <= now && ms(w.end) > now);
      const ended = ws.filter((w) => ms(w.end) <= now).pop();
      const base = { staffId: s.staffId, shortName: s.shortName, role: need.role, stationCode: st };
      if (on) {
        const ending = ms(on.end) - now < 3 * 3600_000;
        items.push({ ...base, sourceTier: ending ? 2 : 1, action: ending ? "EXTEND_SHIFT" : "REASSIGN", restSinceLastDutyMin: null, outcome: "PASS", checkResult: EMPTY() });
        continue;
      }
      if (ws.some((w) => ms(w.start) > now)) continue;
      const rest = ended ? Math.round((now - ms(ended.end)) / 60000) : 2880;
      const next = nextShift(s, today(st));
      const impact = next && ms(next.startAt) - now < 20 * 3600_000 ? { date: next.date, shiftCode: next.shiftCode } : undefined;
      const check = S.result([...(rest < 540 ? [S.item("REST_BETWEEN_SHIFTS", "BLOCK", s, today(st), { actual: rest, required: 540 })] : []), ...(impact ? [S.item("NEXT_SHIFT_REST", "WARN", s, impact.date, { shiftCode: impact.shiftCode })] : [])]);
      items.push({ ...base, sourceTier: 3, action: "CALL_IN", restSinceLastDutyMin: rest, nextShiftImpact: impact, outcome: check.outcome, checkResult: check });
    }
  for (const near of NEARBY[st] ?? []) {
    const need = p.needs[0];
    const count = need ? staffOf(near).filter((s) => licensed(s, need) && isWork(S.effective(s, near, today(near)))).length : 0;
    if (count) items.push({ stationCode: near, count, role: need.role, sourceTier: 4, action: "REQUEST_STATION" });
  }
  const pick = ([1, 2, 3, 4] as const).flatMap((n) => items.filter((i) => i.sourceTier === n).sort((a, b) => Number(a.outcome === "BLOCK") - Number(b.outcome === "BLOCK") || (b.restSinceLastDutyMin ?? 0) - (a.restSinceLastDutyMin ?? 0)).slice(0, 6));
  return {
    tiers: ([1, 2, 3, 4] as const).map((n) => {
      const found = pick.filter((i) => i.sourceTier === n).length;
      return { sourceTier: n, code: TIER[n - 1][0], searched: true, found, ...(found ? {} : { note: { code: `NONE_${TIER[n - 1][0]}` } }) };
    }),
    items: pick,
  };
}

// ── View models ────────────────────────────────────────────

function title(r: T.RosterRequest): T.CodeText {
  const name = (id: number) => personOf(id).shortName;
  switch (r.type) {
    case "LEAVE":
      return { code: "LEAVE", params: { name: name(r.payload.staffId), leaveType: r.payload.leaveType } };
    case "SWAP":
      return { code: "SWAP", params: { a: name(r.payload.requester.staffId), b: name(r.payload.counterparty.staffId) } };
    case "OPEN_SHIFT":
      return { code: "OPEN_SHIFT", params: { shiftCode: r.payload.shiftCode, role: r.payload.requirement.role, aircraftType: r.payload.requirement.aircraftTypeCode ?? "" } };
    case "OT":
      return { code: r.payload.kind === "ACTUAL_OVERRUN" ? "OT_ACTUAL" : "OT", params: { name: name(r.payload.staffId), hours: Math.round((r.payload.actualMinutes ?? r.payload.minutes) / 6) / 10 } };
    case "CALLOUT":
      return { code: "CALLOUT", params: { kind: r.payload.eventKind, target: r.payload.registration ?? r.subjectStaffIds.map(name).join(", ") } };
    case "SCHEDULE_CHANGE":
      return { code: "SCHEDULE_CHANGE", params: { count: r.payload.changes.length, name: name(r.payload.changes[0].staffId) } };
  }
}
function subtitle(r: T.RosterRequest): T.CodeText | null {
  if (r.type === "OPEN_SHIFT") return { code: "INTERESTED", params: { count: r.payload.offeredTo.filter((o) => o.response === "INTERESTED").length } };
  if (r.type === "CALLOUT") return { code: "CALLED", params: { called: r.payload.callees.length, arrived: r.payload.callees.filter((c) => c.arrivedAt).length } };
  return null;
}
function checkOf(m: M): CheckResult | null {
  const r = m.r;
  if (!isOpen(m)) return null;
  if (r.type === "SWAP") return swapCheck(r.stationCode, r.payload);
  if (r.type === "SCHEDULE_CHANGE") return checkChanges(r.stationCode, toCells(r.payload))?.check ?? null;
  if (r.type === "OT") {
    const s = staffById(r.payload.staffId)!;
    return r.payload.kind === "ACTUAL_OVERRUN" ? S.result(r.reason?.code ? [] : [S.item("OT_REASON_MISSING", "WARN", s, r.payload.date)]) : otCheck(s, r.payload);
  }
  return null;
}
const toCells = (p: T.ScheduleChangePayload): CellChange[] => p.changes.map((c) => ({ staffId: c.staffId, date: c.date, shiftCode: c.toShiftCode }) as CellChange);

function actionsOf(m: M, scope: T.RequestSearch["scope"] = "STATION"): T.RequestAction[] {
  const r = m.r;
  const st = r.stationCode;
  if (scope === "MINE") {
    if (!isOpen(m)) return [];
    if (r.type === "SWAP" && r.stage === "AWAITING_COUNTERPARTY" && r.payload.counterparty.staffId === tech().staffId) return ["RESPOND"];
    return r.requestedBy?.staffId === tech().staffId ? ["CANCEL"] : [];
  }
  if (r.type === "OT" && r.payload.exportStatus === "FAILED") return canDo(MOCK_ME, "OT_APPROVE", st) ? ["EXPORT"] : [];
  if (!isOpen(m)) return [];
  const planner = hasRole(MOCK_ME, "PLANNER", st) || hasRole(MOCK_ME, "STATION_MANAGER", st);
  const own = r.requestedBy?.staffId === ME.staffId;
  const decide = (ok: boolean): T.RequestAction[] => (own ? ["CANCEL"] : ok ? ["APPROVE", "REJECT"] : []);
  switch (r.type) {
    case "LEAVE":
      return planner ? (r.priority === "URGENT" ? ["SHARE_IMPACT", "OPEN_URGENT"] : ["SHARE_IMPACT"]) : [];
    case "SWAP":
      return r.stage === "AWAITING_APPROVAL" ? decide(canDo(MOCK_ME, "SWAP_APPROVE", st)) : own ? ["CANCEL"] : [];
    case "OPEN_SHIFT":
      return planner ? ["OFFER", "ASSIGN", "CLOSE"] : [];
    case "OT":
      return r.payload.kind === "ACTUAL_OVERRUN" ? (canDo(MOCK_ME, "OT_APPROVE", st) ? ["CONFIRM_ACTUAL"] : []) : decide(canDo(MOCK_ME, "OT_APPROVE", st));
    case "CALLOUT":
      return planner ? ["CALL", "PROGRESS", ...(m.suggestions.length ? (["APPLY_SUGGESTION"] as const) : []), "CLOSE"] : [];
    case "SCHEDULE_CHANGE":
      return decide(planner);
  }
}
const pendingApproval = (m: M) => isOpen(m) && m.r.stage === "AWAITING_APPROVAL";
const mustAct = (m: M, scope?: T.RequestSearch["scope"]) => actionsOf(m, scope).some((a) => ["APPROVE", "CONFIRM_ACTUAL", "RESPOND", "CALL"].includes(a));

function listItem(m: M, scope?: T.RequestSearch["scope"]): T.RequestListItem {
  const { requestId, requestNo, type, status, stage, priority, origin, stationCode, dateFrom, dateTo, requestedBy, createdAt, dueAt, subjectStaffIds } = m.r;
  const check = checkOf(m);
  return {
    requestId, requestNo, type, status, stage, priority, origin, stationCode, dateFrom, dateTo, requestedBy, createdAt, dueAt, ruleIssue: check?.outcome === "BLOCK" || check?.outcome === "WARN",
    title: title(m.r), subtitle: subtitle(m.r), subjects: subjectStaffIds.map(personOf), checkOutcome: check?.outcome ?? null, needsMyAction: mustAct(m, scope), myActions: actionsOf(m, scope),
  };
}

mockRoute("POST", "/roster/requests/search", ({ body }) => {
  const q = body as T.RequestSearch;
  const me = tech().staffId;
  const text = q.q?.trim().toLowerCase();
  const base = all
    .filter((m) => (q.scope === "MINE" ? m.r.requestedBy?.staffId === me || (m.r.type !== "CALLOUT" && m.r.subjectStaffIds.includes(me)) : !q.stationCodes.length || q.stationCodes.includes(m.r.stationCode)))
    .map((m) => listItem(m, q.scope))
    .filter((i) => !text || `${i.requestNo} ${Object.values(i.title.params).join(" ")} ${i.subjects.map((s) => s.shortName).join(" ")}`.toLowerCase().includes(text));
  const quick: Record<T.QuickFilter, (i: T.RequestListItem) => boolean> = {
    ALL: () => true,
    URGENT: (i) => i.priority === "URGENT" && i.status === "PENDING",
    PENDING_APPROVAL: (i) => pendingApproval(find(i.requestId)!),
    RULE_ISSUE: (i) => i.ruleIssue,
  };
  const typed = (i: T.RequestListItem) => !q.types.length || q.types.includes(i.type);
  const mine = (i: T.RequestListItem) => !q.needsMyAction || i.needsMyAction;
  const open = base.filter((i) => i.status === "PENDING");
  const count = (list: T.RequestListItem[], f: (i: T.RequestListItem) => boolean) => list.filter(f).length;
  const forType = open.filter((i) => quick[q.quickFilter](i) && mine(i));
  const forQuick = open.filter((i) => typed(i) && mine(i));
  const items = base
    .filter((i) => typed(i) && quick[q.quickFilter](i) && mine(i))
    .sort((a, b) => Number(a.status !== "PENDING") - Number(b.status !== "PENDING") || Number(b.priority === "URGENT") - Number(a.priority === "URGENT") || (a.dueAt ?? `${a.dateFrom}T99`).localeCompare(b.dueAt ?? `${b.dateFrom}T99`));
  const result: T.RequestSearchResult = {
    items,
    counters: {
      byType: { ALL: forType.length, ...Object.fromEntries(Object.keys(STAGES).map((k) => [k, count(forType, (i) => i.type === k)])) },
      byQuick: Object.fromEntries(Object.entries(quick).map(([k, f]) => [k, count(forQuick, f)])),
      needsMyAction: count(open, (i) => i.needsMyAction),
    },
  };
  return mockOk(result, { page: 1, perPage: 100, total: items.length });
});

mockRoute("GET", "/roster/requests/:id", ({ params }) => {
  const m = find(params.id);
  if (!m) return notFound();
  const r = m.r;
  const order = STAGES[r.type];
  const at = order.indexOf(r.stage);
  const ended = !isOpen(m) && at === order.length - 1;
  const ids = new Set<number>(r.subjectStaffIds);
  if (r.type === "SWAP") r.payload.beforeAfter.forEach((b) => ids.add(b.staffId));
  if (r.type === "SCHEDULE_CHANGE") r.payload.changes.forEach((c) => ids.add(c.staffId));
  if (r.type === "CALLOUT") r.payload.callees.forEach((c) => ids.add(c.staffId));
  if (r.type === "OPEN_SHIFT") [...r.payload.offeredTo, ...(r.payload.filledBy ?? [])].forEach((c) => ids.add(c.staffId));
  if (r.type === "SWAP") r.payload.linkedMoves.forEach((l) => ids.add(l.staffId));
  const detail: T.RequestDetail = {
    request: r, title: title(r),
    steps: order.map((stage, i) => ({ stage, state: i < at || ended ? "DONE" : i === at ? "CURRENT" : "TODO", at: m.stageAt[stage] })),
    checkResult: checkOf(m), checkIsStale: false,
    linked: m.links.map((l) => ({ ...find(l.id)!.r, relation: l.relation, summary: title(find(l.id)!.r) })).map(({ requestId, type, relation, requestNo, summary }) => ({ requestId, type, relation, requestNo, summary })),
    suggestions: m.suggestions.map(({ suggestionId, kind, params: p }) => ({ suggestionId, kind, params: p })),
    history: m.history, myActions: actionsOf(m), people: Array.from(ids, personOf),
  };
  return mockOk(detail);
});

// ── Decide ─────────────────────────────────────────────────

mockRoute("POST", "/roster/requests/:id/approve", ({ params, body }) => {
  const m = find(params.id);
  if (!m) return notFound();
  const q = body as T.CheckedBody;
  const r = m.r;
  if (r.source === "HUMAN_OS") return mockError(409, "READ_ONLY_SOURCE", "Leave is approved in Human OS");
  if (r.requestedBy?.staffId === ME.staffId) return mockError(403, "SELF_APPROVAL_NOT_ALLOWED", "You cannot approve your own request");
  if (r.stage !== "AWAITING_APPROVAL" || !isOpen(m)) return invalid();
  if (!actionsOf(m).includes("APPROVE")) return forbidden();
  if (r.type === "OT") {
    const check = checkOf(m)!;
    return checked(m, q, check, () => {
      if (check.outcome === "APPROVAL_REQUIRED") {
        r.approverRole = "SENIOR_MANAGER";
        r.rowVersion++;
        log(m, "SENT_TO_SENIOR_MANAGER", q.reason ?? null);
        return;
      }
      r.payload.exportStatus = "QUEUED";
      move(m, "APPROVED", "APPROVED");
      log(m, "APPROVED", q.reason ?? null);
    });
  }
  const changes = r.type === "SWAP" ? changesOfSwap(r.payload) : r.type === "SCHEDULE_CHANGE" ? toCells(r.payload) : [];
  const c = checkChanges(r.stationCode, changes);
  if (!c) return notPublished();
  return checked(m, q, c.check, () => {
    saveChanges(r.stationCode, changes, r.reason ?? null);
    move(m, "APPLIED", "APPROVED");
    log(m, "APPROVED", q.reason ?? null);
  });
});

for (const [action, status] of [["reject", "REJECTED"], ["cancel", "CANCELLED"]] as const)
  mockRoute("POST", `/roster/requests/:id/${action}`, ({ params, body }) => {
    const m = find(params.id);
    if (!m) return notFound();
    if (m.r.source === "HUMAN_OS") return mockError(409, "READ_ONLY_SOURCE", "Leave is managed in Human OS");
    if (!isOpen(m)) return invalid();
    if (!body.reason?.code) return required("reason");
    if (body.rowVersion !== m.r.rowVersion) return mockError(409, "VERSION_CONFLICT", "This request changed");
    move(m, m.r.stage, status);
    log(m, status, body.reason);
    return mockOk(null);
  });

// ── Leave ──────────────────────────────────────────────────

mockRoute("GET", "/roster/leaves/:ref/impact", ({ params }) => {
  const m = all.find((x) => x.r.type === "LEAVE" && x.r.payload.leaveRef === params.ref);
  if (!m || m.r.type !== "LEAVE") return notFound();
  const { payload: p, stationCode: st } = m.r;
  const s = staffById(p.staffId)!;
  const shifts = p.dates.map((date) => ({ date, shiftCode: S.codeAt(s, st, date) || "OFF" })).filter((x) => isWork(x.shiftCode) && x.shiftCode !== "T");
  const role = s.position === "MECH" ? "MECH" : s.licenseCategories.includes("B1") ? "B1" : "B2";
  const approved = p.dates.some((d) => S.leaveOf(s, d)?.status === "APPROVED");
  const coverage = shifts.filter((x) => ["D", "N"].includes(x.shiftCode)).map((x) => {
    const need = S.coverage(st, x.date, x.shiftCode).requirements.find((n) => n.key === role) ?? { actual: 1, required: 1 };
    const after = approved ? need.actual : need.actual - 1;
    return { ...x, group: { role, teamName: TEAM_NAMES[s.teamNo] }, before: after + 1, after, required: need.required, status: (after < need.required ? "SHORT" : "OK") as "SHORT" | "OK" };
  });
  const short = coverage.filter((c) => c.status === "SHORT");
  const impact: T.LeaveImpact = {
    leave: {
      leaveRef: p.leaveRef, requestId: m.r.requestId, staff: { staffId: s.staffId, employeeNo: s.employeeNo, nameEn: s.nameEn, teamName: TEAM_NAMES[s.teamNo] }, leaveType: p.leaveType, dates: p.dates, days: p.days,
      humanOsStatus: m.r.status === "PENDING" ? "PENDING" : "APPROVED", submittedAt: m.r.createdAt, balance: p.leaveType === "SICK" ? null : { before: 12, after: 12 - p.days },
      blackout: { inBlackout: false }, approverName: "Wichai T.", syncedAt: m.r.syncedAt!,
    },
    affectedShifts: shifts, coverage,
    crsRemaining: short.map((c) => ({ date: c.date, shiftCode: c.shiftCode, aircraftTypeCode: "A320", b1: role === "B1" ? c.after : 2, b2: role === "B2" ? c.after : 1, flightsNeedingCrs: flightsOfDay(st, c.date).length })),
    checkResult: S.result(short.map((c) => S.item("CRS_COVERAGE", "WARN", null, c.date, { shiftCode: c.shiftCode, category: role, actual: c.after, required: c.required }))),
    plannedFollowUps: short.map((c) => ({ kind: "OPEN_SHIFT", date: c.date, shiftCode: c.shiftCode, requirement: { role: role as T.NeedRole } })),
    humanOsUrl: `${HUMAN_OS}/${p.leaveRef}`,
  };
  return mockOk(impact);
});
mockRoute("POST", "/roster/leaves/:ref/impact/share", ({ params, body }) => {
  const m = all.find((x) => x.r.type === "LEAVE" && x.r.payload.leaveRef === params.ref);
  if (!m) return notFound();
  log(m, "IMPACT_SHARED", body.note ? { code: "NOTE", text: body.note } : null);
  return mockOk({ notificationIds: [++seq] });
});

// ── Swap ───────────────────────────────────────────────────

mockRoute("POST", "/roster/requests/swaps/candidates", ({ body }) => {
  const s = staffById(body.staffId);
  return s ? mockOk({ items: swapCandidates(s, body.date, body.targetDateFrom, body.targetDateTo) }) : notFound();
});
mockRoute("POST", "/roster/requests/swaps", ({ body }) => {
  const q = body as T.SwapCreate;
  const p = swapOf(q.stationCode, q.requester.staffId, q.requester.date, q.counterparty.staffId, q.counterparty.date);
  if (!p) return required("counterparty");
  const check = swapCheck(q.stationCode, p);
  if (!check) return notPublished();
  p.autoApproveEligible = check.outcome === "PASS";
  const res = { checkResult: check, beforeAfter: p.beforeAfter, linkedMoves: p.linkedMoves, autoApproveEligible: p.autoApproveEligible };
  if (q.dryRun) return mockOk({ request: null, ...res });
  // A technician's request is checked again when the manager approves, so a warning does not stop it here
  const err = q.counterpartyPreAccepted ? writeError(check, q) : check.outcome === "BLOCK" ? mockError(422, "RULE_BLOCKED", "A rule blocks this", check) : null;
  if (err) return err;
  if (q.counterpartyPreAccepted && !q.reason?.code) return required("reason");
  const by = q.requester.staffId === tech().staffId && !q.counterpartyPreAccepted ? personOf(tech().staffId) : ME;
  const dates = [q.requester.date, q.counterparty.date].sort();
  const m = add({ type: "SWAP", payload: p, stationCode: q.stationCode, subjectStaffIds: [q.requester.staffId, q.counterparty.staffId], stage: "AWAITING_COUNTERPARTY", dateFrom: dates[0], dateTo: dates[1], requestedBy: by, origin: by === ME ? "PLANNER" : "TECHNICIAN", approverRole: "STATION_MANAGER" } as Init, q.reason ?? null);
  if (q.counterpartyPreAccepted) accept(m, "");
  return mockOk({ request: m.r, ...res });
});
/** Both people agree: all rules passed → applied at once, otherwise the manager decides */
function accept(m: M, text?: string) {
  if (m.r.type !== "SWAP") return false;
  const p = m.r.payload;
  p.counterpartyResponse = { decision: "ACCEPTED", at: nowIso(), text };
  log(m, "COUNTERPARTY_ACCEPTED", null, personOf(p.counterparty.staffId).shortName);
  move(m, "CHECKED");
  const check = swapCheck(m.r.stationCode, p);
  p.autoApproveEligible = check?.outcome === "PASS";
  if (!p.autoApproveEligible) {
    move(m, "AWAITING_APPROVAL");
    return false;
  }
  saveChanges(m.r.stationCode, changesOfSwap(p), m.r.reason ?? null);
  move(m, "APPLIED", "AUTO_APPROVED");
  log(m, "AUTO_APPROVED", null, "System");
  return true;
}
mockRoute("POST", "/roster/requests/:id/respond", ({ params, body }) => {
  const m = find(params.id);
  if (!m || m.r.type !== "SWAP") return notFound();
  if (!isOpen(m) || m.r.stage !== "AWAITING_COUNTERPARTY") return invalid();
  if (body.decision === "ACCEPTED") return mockOk({ autoApproved: accept(m, body.text) });
  m.r.payload.counterpartyResponse = { decision: "DECLINED", at: nowIso(), text: body.text };
  move(m, m.r.stage, "REJECTED");
  log(m, "COUNTERPARTY_DECLINED", null, personOf(m.r.payload.counterparty.staffId).shortName);
  return mockOk({ autoApproved: false });
});

// ── Open shift ─────────────────────────────────────────────

const openOf = (q: Pick<T.OpenShiftCreate, "stationCode" | "date" | "shiftCode" | "slots" | "requirement" | "closesAt">, createdFrom: T.OpenShiftPayload["createdFrom"] = "MANUAL", extra: Partial<T.RosterRequest> = {}) =>
  add({
    type: "OPEN_SHIFT", payload: { date: q.date, shiftCode: q.shiftCode, slots: q.slots, requirement: q.requirement, createdFrom, selectionMode: "PLANNER_PICK", closesAt: q.closesAt, offeredTo: [], fallback: "SUGGEST_OT_OR_CALLIN" },
    stationCode: q.stationCode, subjectStaffIds: [], stage: "OPEN", dateFrom: q.date, dateTo: q.date, dueAt: q.closesAt, ...extra,
  } as Init);
function offer(m: M) {
  if (m.r.type !== "OPEN_SHIFT") return 0;
  const p = m.r.payload;
  const list = openCandidates(m).filter((c) => eligible(c) && c.offerResponse === "NOT_OFFERED");
  p.offeredTo.push(...list.map((c) => ({ staffId: c.staffId, offeredAt: nowIso(), response: "NONE" as const })));
  move(m, "SELECTING");
  return list.length;
}
mockRoute("POST", "/roster/requests/open-shifts", ({ body }) => {
  const q = body as T.OpenShiftCreate;
  const period = S.periodOn(q.stationCode, q.date);
  if (!period || period.status !== "PUBLISHED") return notPublished();
  if (!q.dryRun && ms(q.closesAt) <= Date.now()) return required("closesAt");
  const m = openOf(q);
  const count = openCandidates(m).filter(eligible).length;
  if (q.dryRun) {
    all.pop();
    seq--;
    return mockOk({ request: null, checkResult: EMPTY(), candidateCount: count });
  }
  linkTo(m, q.linkedRequestId);
  if (q.offerNow) offer(m);
  return mockOk({ request: m.r, checkResult: EMPTY(), candidateCount: count });
});
mockRoute("GET", "/roster/requests/:id/candidates", ({ params, query }) => {
  const m = find(params.id);
  if (!m) return notFound();
  if (m.r.type === "CALLOUT") return mockOk(calloutCandidates(m));
  const items = openCandidates(m);
  return mockOk({ items: query.includeIneligible === "true" ? items : items.filter(eligible) });
});
mockRoute("POST", "/roster/requests/:id/offer", ({ params, body }) => {
  const m = find(params.id);
  if (!m || m.r.type !== "OPEN_SHIFT") return notFound();
  if (!isOpen(m)) return invalid();
  const n = offer(m);
  const waiting = m.r.payload.offeredTo.filter((o) => o.response === "NONE").length;
  log(m, body.mode === "REMIND" ? "REMINDED" : "OFFERED");
  return mockOk({ offeredCount: body.mode === "REMIND" ? waiting : n });
});
mockRoute("POST", "/roster/requests/:id/claim", ({ params, body }) => {
  const m = find(params.id);
  if (!m || m.r.type !== "OPEN_SHIFT") return notFound();
  if (m.r.status === "APPROVED") return mockError(409, "OPEN_SHIFT_ALREADY_FILLED", "Someone else took this shift");
  if (!isOpen(m)) return mockError(409, "REQUEST_EXPIRED", "This offer has closed");
  const p = m.r.payload;
  const id = tech().staffId;
  let o = p.offeredTo.find((x) => x.staffId === id);
  if (!o) p.offeredTo.push((o = { staffId: id, offeredAt: nowIso(), response: "NONE" }));
  o.response = body.decision === "WITHDRAW" ? "NONE" : body.decision;
  move(m, "SELECTING");
  return mockOk({ result: body.decision === "INTERESTED" ? "INTEREST_RECORDED" : "DECLINED" });
});
mockRoute("POST", "/roster/requests/:id/assign", ({ params, body }) => {
  const m = find(params.id);
  if (!m || m.r.type !== "OPEN_SHIFT") return notFound();
  if (!isOpen(m)) return mockError(409, "OPEN_SHIFT_ALREADY_FILLED", "This shift is already filled");
  const q = body as T.CheckedBody & { staffId: number };
  const s = staffById(q.staffId);
  if (!s) return notFound();
  const { payload: p, stationCode: st } = m.r;
  const top = openCandidates(m).find((c) => c.recommended);
  if (!q.dryRun && top && top.staffId !== s.staffId && !q.reason?.code) return required("reason");
  return checked(m, q, openCheck(s, p, st), () => {
    saveChanges(st, [{ staffId: s.staffId, date: p.date, shiftCode: p.shiftCode } as CellChange], q.reason ?? { code: "STAFF_SHORTAGE" });
    p.filledBy = [...(p.filledBy ?? []), { staffId: s.staffId, at: nowIso() }];
    if (p.filledBy.length >= p.slots) move(m, "FILLED", "APPROVED");
    else move(m, "SELECTING");
    log(m, "ASSIGNED", q.reason ?? null);
  });
});
mockRoute("POST", "/roster/requests/:id/close", ({ params, body }) => {
  const m = find(params.id);
  if (!m) return notFound();
  if (!isOpen(m)) return invalid();
  if (!body.reason?.code) return required("reason");
  if (m.r.type === "CALLOUT") {
    if (m.r.payload.callees.some((c) => !c.arrivedAt && !c.declinedAt && !c.releasedAt)) return invalid();
    m.r.payload.closedAt = nowIso();
    m.r.payload.outcome = body.outcome;
    move(m, "CLOSED", "COMPLETED");
    log(m, "CLOSED", body.reason);
    return mockOk({});
  }
  move(m, m.r.stage, "CANCELLED");
  log(m, "CLOSED", body.reason);
  if (m.r.type === "OPEN_SHIFT" && body.fallback === "OPEN_URGENT_EVENT") {
    const e = urgent({ stationCode: m.r.stationCode, eventKind: "OTHER", needs: [{ ...m.r.payload.requirement, count: m.r.payload.slots }], reason: body.reason });
    link(m, e);
    return mockOk({ followUpRequestId: e.r.requestId });
  }
  return mockOk({});
});

// ── OT ─────────────────────────────────────────────────────

mockRoute("POST", "/roster/requests/ot", ({ body }) => {
  const q = body as T.OtCreate;
  const s = staffById(q.staffId);
  const minutes = (ms(q.endAt) - ms(q.startAt)) / 60000;
  if (!s || !(minutes > 0) || minutes > 720) return required("endAt");
  const p = makeOt(s, { kind: q.kind, startAt: q.startAt, minutes, text: q.cause.text });
  p.cause = q.cause;
  if (!q.dryRun && !q.cause.text?.trim()) return required("cause");
  const check = otCheck(s, p);
  if (q.dryRun) return mockOk({ request: { payload: p }, checkResult: check });
  const err = writeError(check, q);
  if (err) return err;
  const m = addOt(s, p);
  linkTo(m, q.linkedRequestId);
  return mockOk({ request: m.r, checkResult: check });
});
mockRoute("POST", "/roster/requests/ot/actuals/confirm", ({ body }) =>
  mockOk({
    results: (body.items as T.OtActualItem[]).map((i) => {
      const m = find(i.requestId);
      const fail = (errorCode: string) => ({ requestId: i.requestId, ok: false, errorCode });
      if (!m || m.r.type !== "OT") return fail("NOT_FOUND");
      if (!isOpen(m)) return fail("INVALID_STATE");
      if (!actionsOf(m).includes("CONFIRM_ACTUAL")) return fail("FORBIDDEN");
      if (m.r.rowVersion !== i.rowVersion) return fail("VERSION_CONFLICT");
      if (!i.reason?.code) return fail("VALIDATION_FAILED");
      m.r.reason = i.reason;
      if (i.decision === "CONFIRM") {
        m.r.payload.exportStatus = "QUEUED";
        move(m, "APPROVED", "APPROVED");
      } else move(m, m.r.stage, "REJECTED");
      log(m, i.decision === "CONFIRM" ? "APPROVED" : "REJECTED", i.reason);
      return { requestId: i.requestId, ok: true };
    }),
  }));
mockRoute("POST", "/roster/requests/:id/export-human-os", ({ params }) => {
  const m = find(params.id);
  if (!m || m.r.type !== "OT") return notFound();
  m.r.payload.exportStatus = "SENT";
  move(m, "EXPORTED");
  log(m, "EXPORTED");
  return mockOk({ exportStatus: "SENT" });
});

// ── Urgent events ──────────────────────────────────────────

function urgent(q: T.UrgentCreate, at = nowIso()): M {
  const f = q.flightId ? getFlight(q.flightId) : undefined;
  const target = q.responseTargetMin ?? 45;
  const d = today(q.stationCode);
  const m = add({
    type: "CALLOUT", stationCode: q.stationCode, subjectStaffIds: q.subjectStaffId ? [q.subjectStaffId] : [], stage: "OPENED", priority: "URGENT", dateFrom: d, dateTo: d, createdAt: at, dueAt: addMin(at, target),
    payload: { eventKind: q.eventKind, flightId: q.flightId, registration: q.registration ?? f?.registration, aircraftTypeCode: f?.aircraftTypeCodes[0], airlineCode: f?.airlineCode, bay: q.bay ?? f?.stand, defectText: q.defectText, openedAt: at, responseTargetMin: target, needs: q.needs, callees: [] },
  } as Init, q.reason);
  linkTo(m, q.linkedRequestId);
  return m;
}
mockRoute("POST", "/roster/requests/urgent-events", ({ body }) => {
  const q = body as T.UrgentCreate;
  if (!q.reason?.code) return required("reason");
  if (!q.needs?.length) return required("needs");
  return mockOk({ request: urgent(q).r });
});
mockRoute("POST", "/roster/requests/:id/call", ({ params, body }) => {
  const m = find(params.id);
  if (!m || m.r.type !== "CALLOUT") return notFound();
  if (!isOpen(m)) return invalid();
  const q = body as T.CallBody;
  const { items } = calloutCandidates(m);
  const picked = q.callees.map((c) => items.find((i) => (c.staffId ? i.staffId === c.staffId : !i.staffId && i.stationCode === c.stationCode)));
  if (!picked.length || picked.some((c) => !c)) return invalid();
  const chosen = picked as T.CalloutCandidate[];
  const tier = Math.max(...chosen.map((c) => c.sourceTier));
  const skipped = items.some((i) => i.sourceTier < tier && i.outcome !== "BLOCK" && !chosen.includes(i));
  if (!q.dryRun && skipped && !q.skipTierReason?.trim()) return required("skipTierReason");
  const payload = m.r.payload;
  return checked(m, q, S.result(chosen.flatMap((c) => c.checkResult?.items ?? [])), () => {
    for (const c of chosen) {
      const s = c.staffId ? staffById(c.staffId)! : null;
      const body0 = q.callees.find((x) => x.staffId === c.staffId);
      payload.callees.push({ staffId: c.staffId ?? -stationNo(c.stationCode!), shortName: c.shortName ?? c.stationCode, sourceTier: c.sourceTier, action: c.action, calledAt: nowIso(), etaAt: body0?.etaAt, escalation: { phoneDueAt: addMin(nowIso(), 10) } });
      if (s && (c.action === "CALL_IN" || c.action === "EXTEND_SHIFT")) {
        const o = addOt(s, makeOt(s, { kind: c.action === "CALL_IN" ? "CALL_IN_OFF_DUTY" : "EXTEND_SHIFT", planning: "UNPLANNED", startAt: nowIso(), minutes: 240, text: `${payload.eventKind} ${payload.registration ?? ""}`.trim() }));
        link(m, o);
        payload.callees[payload.callees.length - 1].otRequestId = o.r.requestId;
      }
      if (s && c.nextShiftImpact) suggestReplacement(m, s, c.nextShiftImpact);
    }
    move(m, "CALLED");
    log(m, "CALLED", q.skipTierReason ? { code: "NOTE", text: q.skipTierReason } : null);
  });
});
const stationNo = (code: string) => Array.from(code).reduce((n, ch) => n * 31 + ch.charCodeAt(0), 0);
function suggestReplacement(m: M, tired: MockStaff, shift: { date: string; shiftCode: string }) {
  const st = m.r.stationCode;
  for (const s of staffOf(st)) {
    if (s.position !== tired.position || s.isOjt || s === tired || !available(s, st, shift.date)) continue;
    const changes = [{ staffId: tired.staffId, date: shift.date, shiftCode: "OFF" }, { staffId: s.staffId, date: shift.date, shiftCode: shift.shiftCode }] as CellChange[];
    if ((checkChanges(st, changes)?.check.outcome ?? "BLOCK") === "BLOCK") continue;
    m.suggestions.push({ suggestionId: `s${++seq}`, kind: "REPLACE_NEXT_SHIFT", params: { name: s.shortName, tired: tired.shortName, shiftCode: shift.shiftCode, date: shift.date }, changes });
    return;
  }
}
mockRoute("POST", "/roster/requests/:id/progress", ({ params, body }) => {
  const m = find(params.id);
  if (!m || m.r.type !== "CALLOUT") return notFound();
  if (!isOpen(m)) return invalid();
  return progress(m, body.staffId, body.event) ? mockOk(null) : notFound();
});
function progress(m: M, staffId: number, event: T.ProgressEvent) {
  if (m.r.type !== "CALLOUT") return false;
  const c = m.r.payload.callees.find((x) => x.staffId === staffId && !x.declinedAt && !x.releasedAt);
  if (!c) return false;
  const at = nowIso();
  if (event === "PHONE_CALLED") c.escalation = { phoneDueAt: c.escalation?.phoneDueAt ?? at, phoneCalledAt: at };
  else c[({ ACKNOWLEDGED: "ackAt", DECLINED: "declinedAt", EN_ROUTE: "enRouteAt", ARRIVED: "arrivedAt", RELEASED: "releasedAt" } as const)[event]] = at;
  if (event === "ARRIVED") {
    c.ackAt ??= at;
    move(m, "ARRIVED");
  } else m.r.rowVersion++;
  log(m, event, null, event === "ACKNOWLEDGED" || event === "DECLINED" ? (c.shortName ?? personOf(staffId).shortName) : ME.shortName);
  return true;
}
mockRoute("POST", "/roster/requests/:id/suggestions/:sid/apply", ({ params, body }) => {
  const m = find(params.id);
  const s = m?.suggestions.find((x) => x.suggestionId === params.sid);
  if (!m || !s?.changes) return notFound();
  const c = checkChanges(m.r.stationCode, s.changes);
  if (!c) return notPublished();
  return checked(m, { ...(body as T.CheckedBody), rowVersion: undefined }, c.check, () => {
    saveChanges(m.r.stationCode, s.changes!, { code: "STAFF_SHORTAGE" });
    m.suggestions = m.suggestions.filter((x) => x !== s);
    m.r.rowVersion++;
    log(m, "SUGGESTION_APPLIED");
  });
});
function addChange(p: Period, by: T.Person, cells: { staffId: number; date: string; toShiftCode: string }[], reason: Reason | null, createdAt = nowIso()) {
  const dates = cells.map((c) => c.date).sort();
  return add({
    type: "SCHEDULE_CHANGE", stationCode: p.stationCode, subjectStaffIds: Array.from(new Set(cells.map((c) => c.staffId))), stage: "AWAITING_APPROVAL", dateFrom: dates[0], dateTo: dates[dates.length - 1], requestedBy: by,
    origin: by === ME ? "PLANNER" : "DUTY_ENGINEER", approverRole: "PLANNER", createdAt, priority: dates[0] <= addDays(today(), 1) ? "URGENT" : "NORMAL",
    payload: { periodId: p.periodId, basedOnVersion: p.currentVersion, changes: cells.map((c) => ({ ...c, fromShiftCode: S.codeAt(staffById(c.staffId)!, p.stationCode, c.date) || "OFF" })) },
  } as Init, reason);
}
mockRoute("POST", "/roster/requests/schedule-changes", ({ body }) => {
  const q = body as T.ScheduleChangeCreate;
  const p = S.periods.find((x) => x.periodId === q.periodId);
  if (!p) return notFound();
  if (p.status !== "PUBLISHED") return notPublished();
  if (q.basedOnVersion !== p.currentVersion) return mockError(409, "VERSION_CONFLICT", "The roster changed");
  if (!q.changes.length) return required("changes");
  if (!q.dryRun && !q.reason?.code) return required("reason");
  const c = checkChanges(p.stationCode, q.changes.map((x) => ({ staffId: x.staffId, date: x.date, shiftCode: x.toShiftCode }) as CellChange));
  return checked(null, q, c!.check, () => addChange(p, ME, q.changes, q.reason ?? null));
});

// ── Seed ───────────────────────────────────────────────────

let techCache: MockStaff | undefined;
/** The made-up technician that My Work shows: at work today, with flights when possible */
function tech(): MockStaff {
  if (techCache) return techCache;
  flightsOfDay("BKK", today());
  const ok = staffOf("BKK").filter((s) => s.position === "CS" && !s.isOjt && !S.leaveOf(s, today()) && !S.rotationOf(s.staffId, today()) && s.staffId % 23 !== 0 && s.staffId % 17 !== 0);
  const on = ok.filter((s) => S.effective(s, "BKK", today()) === "D");
  return (techCache = on.find((s) => flightsFor(s).length > 1) ?? on[0] ?? ok[0]);
}
const flightsFor = (s: MockStaff) => activeAssignmentsOfStaff(s.staffId).filter((a) => getFlight(a.flightId)?.date === today());

interface Note extends T.MyNotification {
  requestId?: number;
}
const notes: Note[] = [];
function note(template: string, payload: T.CodeText, ackRequired: boolean, requestId?: number, createdAt = nowIso()) {
  notes.unshift({ id: ++seq, template, payload, ackRequired, createdAt, readAt: null, ackAt: null, requestId });
}

/** First swap between two people that fits `outcome` */
function findSwap(st: string, a: MockStaff, wanted: (o: string) => boolean): T.SwapPayload | null {
  for (const date of datesBetween(addDays(today(st), 2), addDays(today(st), 24))) {
    if (!isWork(S.effective(a, st, date)) || S.codeAt(a, st, date) === "T" || S.leaveOf(a, date)) continue;
    for (const c of swapCandidates(a, date, date, addDays(date, 4))) {
      const p = swapOf(st, a.staffId, date, c.staffId, c.theirDate)!;
      const check = swapCheck(st, p);
      if (check && wanted(check.outcome)) return p;
    }
  }
  return null;
}
function seedSwap(st: string, p: T.SwapPayload | null, by: T.Person, awaiting: boolean) {
  if (!p) return;
  const dates = [p.requester.date, p.counterparty.date].sort();
  const m = add({ type: "SWAP", payload: p, stationCode: st, subjectStaffIds: [p.requester.staffId, p.counterparty.staffId], stage: "AWAITING_COUNTERPARTY", dateFrom: dates[0], dateTo: dates[1], requestedBy: by, origin: "TECHNICIAN", approverRole: "STATION_MANAGER", createdAt: addMin(nowIso(), -300), dueAt: addMin(nowIso(), 1440) } as Init, { code: "PERSONAL" });
  p.autoApproveEligible = awaiting && swapCheck(st, p)?.outcome === "PASS";
  if (awaiting) return;
  p.counterpartyResponse = { decision: "ACCEPTED", at: addMin(nowIso(), -120) };
  Object.assign(m.stageAt, { CHECKED: addMin(nowIso(), -120), AWAITING_APPROVAL: addMin(nowIso(), -120) });
  move(m, "AWAITING_APPROVAL");
}

function seed() {
  const d = today();
  const now = nowIso();
  const bkk = staffOf("BKK");
  const me = tech();

  // 501: the open shift the Work Schedule shows
  const open = openOf({ stationCode: "BKK", date: addDays(d, 2), shiftCode: "N", slots: 1, requirement: { role: "B1", aircraftTypeCode: "A320" }, closesAt: addMin(now, 26 * 60) }, "AUTOROSTER_GAP", { origin: "SYSTEM_AUTOROSTER", requestedBy: null, createdAt: addMin(now, -600) });
  offer(open);
  if (open.r.type === "OPEN_SHIFT") open.r.payload.offeredTo.forEach((o, i) => (o.response = i === 1 || i === 3 ? "INTERESTED" : i === 2 ? "DECLINED" : "NONE"));

  // Leave: read from Human OS
  let leaves = 0;
  for (const st of ["BKK", "HKT"])
    for (const s of staffOf(st)) {
      const dates = datesBetween(d, addDays(d, 40)).filter((x) => S.leaveOf(s, x)).slice(0, 3);
      if (s === me || !dates.length || dates[0] === d || leaves > 2) continue;
      const pending = S.leaveOf(s, dates[0])?.status === "PENDING";
      if (!pending && leaves > 0 && st === "BKK" && leaves > 1) continue;
      leaves++;
      add({
        type: "LEAVE", payload: { leaveRef: `LV-${d.slice(0, 4)}-${1000 + s.staffId}`, staffId: s.staffId, leaveType: "ANNUAL", dates, days: dates.length }, stationCode: st, subjectStaffIds: [s.staffId], stage: pending ? "HUMAN_OS_PENDING" : "HUMAN_OS_APPROVED",
        status: pending ? "PENDING" : "APPROVED", dateFrom: dates[0], dateTo: dates[dates.length - 1], requestedBy: personOf(s.staffId), origin: "HUMAN_OS", source: "HUMAN_OS", sourceRef: `LV-${s.staffId}`, syncedAt: addMin(now, -50), createdAt: addMin(now, -1500),
      } as Init);
    }
  // Sick leave today, not approved yet
  const sick = bkk.find((s) => s !== me && s.position === "CS" && !s.isOjt && S.effective(s, "BKK", addDays(d, 1)) === "D" && !S.leaveOf(s, addDays(d, 1)))!;
  add({ type: "LEAVE", payload: { leaveRef: `LV-${d.slice(0, 4)}-SICK`, staffId: sick.staffId, leaveType: "SICK", dates: [addDays(d, 1)], days: 1 }, stationCode: "BKK", subjectStaffIds: [sick.staffId], stage: "HUMAN_OS_PENDING", priority: "URGENT", dateFrom: addDays(d, 1), dateTo: addDays(d, 1), requestedBy: personOf(sick.staffId), origin: "HUMAN_OS", source: "HUMAN_OS", syncedAt: addMin(now, -20), createdAt: addMin(now, -45) } as Init);

  // Swaps
  const hkt = staffOf("HKT").filter((s) => !s.isOjt);
  const any = (people: MockStaff[], st: string, f: (o: string) => boolean) => people.reduce<T.SwapPayload | null>((found, s) => found ?? findSwap(st, s, f), null);
  const pub = (p: T.SwapPayload | null) => (p ? personOf(p.requester.staffId) : ME);
  const h = any(hkt.slice(0, 12), "HKT", (o) => o !== "BLOCK");
  seedSwap("HKT", h, pub(h), false);
  const b = any(bkk.filter((s) => s.position === "MECH" && !s.isOjt).slice(0, 6), "BKK", (o) => o !== "BLOCK");
  seedSwap("BKK", b, pub(b), false);
  // Someone asks the technician for a swap
  const mine = findSwap("BKK", me, (o) => o !== "BLOCK");
  if (mine) {
    const p = swapOf("BKK", mine.counterparty.staffId, mine.counterparty.date, me.staffId, mine.requester.date);
    seedSwap("BKK", p, personOf(mine.counterparty.staffId), true);
    if (p) note("SWAP_REQUEST", { code: "SWAP_REQUEST", params: { name: personOf(p.requester.staffId).shortName } }, false, seq);
  }

  // OT: planned and actual
  for (const [st, people] of [["HKT", hkt], ["BKK", bkk.filter((s) => s !== me && !s.isOjt)]] as const) {
    const date = addDays(d, 1);
    const planned = people.find((s) => S.codeAt(s, st, date) === "OFF" && S.codeAt(s, st, d) === "OFF" && S.codeAt(s, st, addDays(d, 2)) === "OFF" && !S.leaveOf(s, date)) ?? people[0];
    addOt(planned, makeOt(planned, { kind: "CALL_IN_OFF_DUTY", startAt: local(st, date, "09:00"), minutes: 240, text: "Extra charter flights" }), { requestedBy: LEAD, origin: "DUTY_ENGINEER", createdAt: addMin(now, -200) });
    const worked = people.filter((s) => s !== planned && S.effective(s, st, addDays(d, -1)) === "D").concat(people.filter((s) => s !== planned)).slice(0, 2);
    worked.forEach((s, i) => {
      const p = makeOt(s, { kind: "ACTUAL_OVERRUN", planning: "UNPLANNED", startAt: local(st, addDays(d, -1), "19:00"), minutes: 45 + i * 50, text: "" });
      Object.assign(p, { plannedMinutes: 0, actualMinutes: p.minutes });
      addOt(s, p, { origin: "SYSTEM_ATTENDANCE", requestedBy: null, stage: "CHECKED", createdAt: addMin(now, -400) }, i ? { code: "DELAY" } : null);
    });
  }
  const failed = addOt(hkt[2], makeOt(hkt[2], { kind: "EXTEND_SHIFT", startAt: local("HKT", addDays(d, -2), "19:00"), minutes: 120, text: "AOG support" }), { requestedBy: LEAD, createdAt: addMin(now, -3000) });
  if (failed.r.type === "OT") failed.r.payload.exportStatus = "FAILED";
  move(failed, "APPROVED", "APPROVED");

  // An AOG that called the technician six minutes ago
  const f = flightsOfDay("BKK", d).find((x) => x.registration && ms(x.sta) < Date.now() && ms(x.std) > Date.now() - 7200_000) ?? flightsOfDay("BKK", d).find((x) => x.registration);
  const aog = urgent({ stationCode: "BKK", eventKind: "AOG", flightId: f?.flightId, defectText: "Bleed air fault", needs: [{ role: "B1", aircraftTypeCode: f?.aircraftTypeCodes[0] ?? "A320", count: 1 }], reason: { code: "AOG" } }, addMin(now, -12));
  aog.r.requestedBy = LEAD;
  const shift = windowOf("BKK", d, S.effective(me, "BKK", d));
  const onNow = !!shift && ms(shift.start) <= Date.now() && ms(shift.end) > Date.now();
  if (aog.r.type === "CALLOUT") aog.r.payload.callees.push({ staffId: me.staffId, shortName: me.shortName, ...(onNow ? ({ sourceTier: 1, action: "REASSIGN" } as const) : ({ sourceTier: 3, action: "CALL_IN" } as const)), calledAt: addMin(now, -6), escalation: { phoneDueAt: addMin(now, 4) } });
  aog.stageAt.SELECTING = addMin(now, -10);
  move(aog, "CALLED");
  aog.stageAt.CALLED = addMin(now, -6);

  // The two roster change requests that Draft & Publish counts
  const p = S.periodOn("BKK", d);
  if (p) {
    const cand = bkk.filter((s) => s !== me && !s.isOjt && s.position === "MECH");
    let made = 0;
    for (const s of cand)
      for (const date of datesBetween(addDays(d, 2), p.endDate)) {
        if (made >= 2 || !available(s, "BKK", date) || all.some((m) => m.r.type === "SCHEDULE_CHANGE" && m.r.subjectStaffIds.includes(s.staffId))) continue;
        if (checkChanges("BKK", [{ staffId: s.staffId, date, shiftCode: "D" } as CellChange])?.check.outcome === "BLOCK") continue;
        addChange(p, LEAD, [{ staffId: s.staffId, date, toShiftCode: "D" }], { code: "STAFF_SHORTAGE" }, addMin(now, -90));
        made++;
      }
    const ack = p.acks.get(me.staffId);
    if (ack) ack.status = "PENDING";
  }

  // An open shift the technician can take
  for (const date of datesBetween(addDays(d, 3), addDays(d, 20))) {
    if (!available(me, "BKK", date)) continue;
    if ((checkChanges("BKK", [{ staffId: me.staffId, date, shiftCode: "D" } as CellChange])?.check.outcome ?? "BLOCK") !== "PASS") continue;
    const m = openOf({ stationCode: "BKK", date, shiftCode: "D", slots: 1, requirement: { role: me.licenseCategories.includes("B1") ? "B1" : "B2" }, closesAt: addMin(now, 3000) });
    offer(m);
    break;
  }

  const mineToday = flightsFor(me);
  const fl = mineToday.map((a) => getFlight(a.flightId)!).sort((x, y) => x.sta.localeCompare(y.sta)).pop();
  note("ROSTER_PUBLISHED", { code: "ROSTER_PUBLISHED", params: { month: d.slice(0, 7) } }, false, undefined, addMin(now, -1600));
  if (fl) note("ASSIGNMENT_CHANGE", { code: "ASSIGNMENT_CHANGE", params: { flight: `${fl.arrivalFlightNo}/${fl.departureFlightNo}`, aircraftType: fl.aircraftTypeCodes[0] ?? "" } }, true, undefined, addMin(now, -20));
  note("CALLOUT", { code: "CALLOUT", params: { kind: "AOG", target: aog.r.type === "CALLOUT" ? (aog.r.payload.registration ?? "") : "", bay: aog.r.type === "CALLOUT" ? (aog.r.payload.bay ?? "-") : "-" } }, true, aog.r.requestId, addMin(now, -6));
}
seed();

// ── My Work ────────────────────────────────────────────────

function phase(flightId: number) {
  const f = getFlight(flightId)!;
  const [arr, dep] = [ms(f.sta) + f.arrDelayMin * 60000, ms(f.std) + f.depDelayMin * 60000];
  const now = Date.now();
  return now < arr ? "INCOMING" : now < dep ? "ON_GROUND" : f.thfLagMin !== null && now > dep + f.thfLagMin * 60000 ? "COMPLETED" : "AWAITING_THF";
}
function myFlights(s: MockStaff): T.MyFlight[] {
  const changed = notes.find((n) => n.template === "ASSIGNMENT_CHANGE" && !n.ackAt)?.payload.params.flight;
  return flightsFor(s)
    .map((a): T.MyFlight => {
      const f = getFlight(a.flightId)!;
      const seg = store.segments.get(a.segmentId);
      const mates = (store.segmentsByFlight.get(a.flightId) ?? []).flatMap((id) => (store.bySegment.get(id) ?? []).map((x) => store.assignments.get(x)!)).filter((x) => x.active && x.staffId !== s.staffId);
      return {
        flightId: f.flightId, assignmentId: a.assignmentId, role: a.role, arrivalFlightNo: f.arrivalFlightNo, departureFlightNo: f.departureFlightNo, aircraftTypeCode: f.aircraftTypeCodes[0], registration: f.registration, startAt: seg?.startAt ?? f.sta, endAt: seg?.endAt ?? f.std, bay: f.stand,
        opsStatus: phase(f.flightId), level: a.level as T.MyFlight["level"], changeTag: changed === `${f.arrivalFlightNo}/${f.departureFlightNo}` ? "ASSIGNED_TO_YOU" : null,
        teammates: Array.from(new Map(mates.map((x) => [x.staffId, { shortName: personOf(x.staffId).shortName, role: x.role as string }])).values()),
      };
    })
    .sort((x, y) => x.startAt.localeCompare(y.startAt));
}
function myDay(s: MockStaff, date: string): T.MyDay {
  const code = S.effective(s, s.stationCode, date);
  const shift = S.shiftOf(code);
  const leave = S.leaveOf(s, date)?.status === "APPROVED";
  const b = S.bookings.find((x) => x.staffId === s.staffId && x.status !== "CANCELLED" && x.dates.includes(date));
  return { date, shiftCode: leave ? "LV" : code, type: leave ? "LEAVE" : (shift?.type ?? "OFF"), segments: shift?.segments, netMinutes: shift?.netMinutes, trainingStatus: b ? (b.status === "CONFIRMED" ? "CONFIRMED" : "PENDING_CONFIRM") : undefined } as T.MyDay;
}
const myPeriod = () => S.periodOn("BKK", today());
function myOpenShifts(): T.MyOpenShift[] {
  const me = tech();
  return all.flatMap((m) => {
    if (m.r.type !== "OPEN_SHIFT" || !isOpen(m) || m.r.stationCode !== me.stationCode) return [];
    const p = m.r.payload;
    const o = p.offeredTo.find((x) => x.staffId === me.staffId);
    if (!o) return [];
    return [{ requestId: m.r.requestId, date: p.date, shiftCode: p.shiftCode, segments: segmentsOf(p.shiftCode), requirement: p.requirement, closesAt: p.closesAt, selectionMode: p.selectionMode, myResponse: o.response, myCheck: openCheck(me, p, me.stationCode) }];
  });
}

mockRoute("GET", "/roster/me/work", () => {
  const s = tech();
  const d = today();
  const code = S.effective(s, s.stationCode, d);
  const p = myPeriod();
  const acks: T.PendingAck[] = notes.filter((n) => n.ackRequired && !n.ackAt).map((n) => ({
    kind: n.template as "ASSIGNMENT_CHANGE" | "CALLOUT", notificationId: n.id, summary: n.payload, changedBy: { shortName: LEAD.shortName }, changedAt: n.createdAt, reason: n.template === "ASSIGNMENT_CHANGE" ? { code: "DELAY" } : { code: "AOG" }, ackDueAt: addMin(n.createdAt, n.template === "CALLOUT" ? 10 : 30),
  }));
  acks.sort((a, b) => Number(b.kind === "CALLOUT") - Number(a.kind === "CALLOUT"));
  const ack = p?.acks.get(s.staffId);
  if (p && ack && (ack.status === "PENDING" || ack.status === "VIEWED")) acks.push({ kind: "ROSTER_VERSION", periodId: p.periodId, version: p.currentVersion, periodLabel: p.startDate, dueAt: addMin(nowIso(), 2880), canReportProblem: true });
  const week = S.hoursOf(s, s.stationCode, mondayOf(d), addDays(mondayOf(d), 6));
  const last = S.hoursOf(s, s.stationCode, addDays(d, -6), d);
  const me = s.staffId;
  const view: T.MyWork = {
    me: { staffId: me, nameEn: s.shortName, position: s.position, teamName: TEAM_NAMES[s.teamNo], stationCode: s.stationCode, timezone: tzOf(s.stationCode) },
    today: { date: d, shiftCode: code, segments: segmentsOf(code), isWorking: isWork(code) }, pendingAcks: acks, flightsToday: myFlights(s), next7Days: datesBetween(addDays(d, 1), addDays(d, 7)).map((x) => myDay(s, x)),
    week: { dutyMinutes: week.dutyMinutes, netMinutes: week.netMinutes, ot7dNetOver48: Math.max(0, last.netMinutes - 2880), ot7dCap: 2160 },
    counts: { openShiftsAvailable: myOpenShifts().filter((o) => o.myResponse === "NONE").length, myOpenRequests: all.filter((m) => isOpen(m) && m.r.type !== "CALLOUT" && (m.r.requestedBy?.staffId === me || m.r.subjectStaffIds.includes(me))).length, unreadNotifications: notes.filter((n) => !n.readAt).length },
    links: { humanOsLeaveUrl: HUMAN_OS, calendarSubscription: true }, dataFreshness: { humanOsSyncedAt: addMin(nowIso(), -50) },
  };
  return mockOk(view);
});
mockRoute("GET", "/roster/me/roster", ({ query }) => {
  const s = tech();
  const entries = datesBetween(query.from, query.to).map((date) => {
    const p = S.periodOn(s.stationCode, date);
    const l = S.leaveOf(s, date);
    const day = p && (p.status === "PUBLISHED" || p.status === "CLOSED") ? myDay(s, date) : null;
    return { ...(day ?? { date, shiftCode: "", type: "OFF" as const }), dutyMinutes: S.shiftOf(day?.shiftCode ?? null)?.dutyMinutes ?? 0, leave: l ? { status: l.status as "APPROVED" | "PENDING" } : null, changedInVersion: p?.log.find((x) => x.staffId === s.staffId && x.date === date)?.versionNo };
  });
  const published = entries.some((e) => e.shiftCode);
  const h = S.hoursOf(s, s.stationCode, query.from, query.to);
  const view: T.MyRoster = { entries, totals: published ? { dutyMinutes: h.dutyMinutes, netMinutes: h.netMinutes, otMinutes: h.otMinutes, nightShifts: entries.filter((e) => e.shiftCode === "N").length } : { dutyMinutes: 0, netMinutes: 0, otMinutes: 0, nightShifts: 0 } };
  return mockOk(view);
});
mockRoute("POST", "/roster/me/roster-periods/:id/acknowledge", ({ params, body }) => {
  const p = S.periods.find((x) => x.periodId === Number(params.id));
  if (!p) return notFound();
  if (body.version !== p.currentVersion) return mockError(409, "VERSION_CONFLICT", "A newer roster version was published");
  const a = p.acks.get(tech().staffId);
  if (a) a.status = "ACKNOWLEDGED";
  return mockOk(null);
});
mockRoute("POST", "/roster/me/roster-periods/:id/problems", ({ params, body }) => {
  const p = S.periods.find((x) => x.periodId === Number(params.id));
  if (!p) return notFound();
  if (!body.text?.trim()) return required("text");
  const a = p.acks.get(tech().staffId);
  if (a) Object.assign(a, { status: "PROBLEM_REPORTED", problemText: body.text });
  return mockOk(null);
});
mockRoute("GET", "/roster/me/open-shifts", () => mockOk({ items: myOpenShifts() }));
mockRoute("POST", "/roster/me/notifications/search", () => mockOk({ items: notes.map(({ requestId: _, ...n }) => n) }));
mockRoute("POST", "/roster/me/notifications/:id/read", ({ params }) => {
  const n = notes.find((x) => x.id === Number(params.id));
  if (!n) return notFound();
  n.readAt ??= nowIso();
  return mockOk(null);
});
mockRoute("POST", "/roster/me/notifications/:id/acknowledge", ({ params, body }) => {
  const n = notes.find((x) => x.id === Number(params.id));
  if (!n) return notFound();
  if (!n.ackAt && n.requestId) {
    const m = find(n.requestId);
    if (m) progress(m, tech().staffId, body.response === "DECLINE" ? "DECLINED" : "ACKNOWLEDGED");
  }
  n.ackAt ??= nowIso();
  n.readAt ??= n.ackAt;
  return mockOk(null);
});
let calendar = { icsUrl: "https://sams.example/roster/calendar/demo-1.ics", createdAt: nowIso() };
mockRoute("GET", "/roster/me/calendar-subscription", () => mockOk(calendar));
mockRoute("POST", "/roster/me/calendar-subscription/rotate", () => mockOk((calendar = { icsUrl: `https://sams.example/roster/calendar/demo-${++seq}.ics`, createdAt: nowIso() })));

// ── LINE messages ──────────────────────────────────────────

mockRoute("POST", "/roster/notifications/render-message", ({ body }) => {
  const m = find(body.relatedEntity?.entityId);
  if (!m || m.r.type !== "CALLOUT") return notFound();
  const p = m.r.payload;
  return mockOk({ messages: (body.recipientIds as number[]).map((recipientId) => ({ recipientId, text: `[${p.eventKind}] ${m.r.stationCode} ${p.registration ?? ""}${p.bay ? ` bay ${p.bay}` : ""}\n${p.defectText ?? ""}\n${personOf(recipientId).shortName}: please acknowledge in My Work: /roster/my-work` })) });
});
mockRoute("POST", "/roster/notifications/manual-deliveries", ({ body }) => {
  const m = find(body.relatedEntity?.entityId);
  if (m) log(m, "NOTIFIED_BY_LINE");
  return mockOk(null);
});
