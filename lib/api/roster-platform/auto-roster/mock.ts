/**
 * Mock of Auto-roster (api-spec/02 §9), mock mode only. The "solver" only evens out nights with same-day
 * swaps that keep the mock rules, so the review screen has real differences to show.
 */
import { mockError, mockOk, mockRoute } from "../common/mockServer";
import type { CheckItem } from "../common/types";
import { datesBetween } from "@/lib/roster/schedule/grid";
import { MOCK_ME, MOCK_STATIONS, flightsOfDay, nowIso, rng, staffById, staffOf, type MockStaff } from "../flight-roster/mockData";
import { autoRosterMock as S, type MockPeriod } from "../schedule/mock";
import type * as T from "./types";

interface MRun extends T.AutoRosterRun {
  startedMs?: number;
  codes?: Map<string, string>;
  changes?: T.RunChange[];
  result?: T.RunResult;
}
const SECONDS = 8;
const runs: MRun[] = [];
const notFound = () => mockError(404, "NOT_FOUND", "Not found");
const wrongState = () => mockError(409, "INVALID_STATE", "Not possible in this state");

const HARD = ["MAX_SHIFT_LENGTH", "REST_BETWEEN_SHIFTS", "CONSECUTIVE_NIGHTS_12H", "DUTY_HOURS_7D", "WEEKLY_DAY_OFF", "MANNING_MET"];
const SOFT: [string, number][] = [["BALANCE_NIGHTS", 8], ["ROTATE_PUBLIC_HOLIDAYS", 7], ["MINIMIZE_OT", 6], ["KEEP_PATTERN", 5], ["HONOUR_REQUESTS", 4], ["SPREAD_CAPABILITY", 6]];

function inputs(p: MockPeriod, dates: string[]): T.InputCheckItem[] {
  const people = staffOf(p.stationCode);
  const flights = dates.slice(0, 7).flatMap((d) => flightsOfDay(p.stationCode, d));
  const pending = people.filter((s) => dates.some((d) => S.leaveOf(s, d)?.status === "PENDING")).length;
  return [
    { code: "FLIGHT_SCHEDULE", level: flights.length ? "OK" : "BLOCK", params: { customers: new Set(flights.map((f) => f.airlineCode)).size } },
    { code: "MANNING_STANDARD", level: "OK", params: { ruleCount: 38 } },
    { code: "QUALIFICATIONS", level: "OK", params: { staffCount: people.length, expiringCount: people.filter((s) => s.staffId % 23 === 0).length } },
    { code: "AUTHORIZATION_TIERS", level: "OK", params: {} },
    { code: "LEAVE_TRAINING_AVAILABILITY", level: pending ? "WARN" : "OK", params: { pendingLeaveCount: pending } },
    { code: "SHIFT_PATTERNS_EXCEPTIONS", level: "OK", params: { exceptionCount: people.filter(S.noNight).length } },
    { code: "ROTATION_PLAN", level: "OK", params: { out: people.filter((s) => dates.some((d) => S.rotationOf(s.staffId, d))).length } },
    { code: "FAIRNESS_BALANCE", level: "OK", params: { lookbackPeriods: 3 } },
    { code: "LOCKED_CELLS", level: "OK", params: { count: p.locks.size } },
  ];
}

function newRun(p: MockPeriod, startDate: string, endDate: string): MRun {
  const dates = datesBetween(startDate, endDate);
  const inputCheck = inputs(p, dates);
  const r: MRun = {
    runId: 18 + runs.length, runNo: 18 + runs.length, stationCode: p.stationCode, startDate, endDate, basePeriodId: p.periodId, baseVersionNo: p.currentVersion,
    status: inputCheck.some((i) => i.level === "BLOCK") ? "INPUT_CHECK" : "READY", inputCheck, inputCheckedAt: nowIso(),
    hardRules: HARD.map((code, i) => ({ ruleId: 20 + i, code, version: 1, sourceRef: "IFA" })),
    softWeights: SOFT.map(([code, w], i) => ({ ruleId: 41 + i, code, defaultWeight: w, weight: w })),
    lockedCellCount: p.locks.size, staffCount: staffOf(p.stationCode).length, turnaroundCount: dates.reduce((n, d) => n + flightsOfDay(p.stationCode, d).length, 0),
    createdByName: MOCK_ME.user.nameEn, createdAt: nowIso(), rowVersion: 1,
  };
  runs.push(r);
  return r;
}

function solve(r: MRun) {
  const p = S.periodById(String(r.basePeriodId))!;
  const dates = datesBetween(r.startDate, r.endDate);
  const people = staffOf(r.stationCode).filter((s) => !s.isOjt && !S.noNight(s));
  const extra = new Map<string, string>();
  const st = r.stationCode;
  const at = (s: MockStaff, d: string) => S.codeAt(s, st, d, undefined, extra);
  const nights = (s: MockStaff) => dates.filter((d) => at(s, d) === "N").length;
  const free = (s: MockStaff, d: string) => !p.locks.has(S.key(s.staffId, d)) && !S.leaveOf(s, d);
  const broken = (s: MockStaff, map: Map<string, string>) => dates.reduce((n, d) => n + S.checkDay(s, st, d, undefined, map).filter((c) => c.severity === "BLOCK").length, 0);
  const limit = Math.max(1, r.softWeights.find((w) => w.code === "BALANCE_NIGHTS")!.weight) * 3;
  for (const position of ["CS", "MECH"]) {
    const group = people.filter((s) => s.position === position);
    const dead = new Set<string>();
    for (let done = 0, tries = 0; done < limit && tries < 80 && group.length > 1; tries++) {
      const sorted = group.map((s) => ({ s, n: nights(s) })).sort((a, b) => b.n - a.n);
      const pairs = sorted.flatMap((a) => sorted.slice().reverse().map((b) => [a, b] as const)).filter(([a, b]) => a.n - b.n >= 2 && !dead.has(`${a.s.staffId}|${b.s.staffId}`));
      if (!pairs.length) break;
      const [{ s: a }, { s: b }] = pairs[0];
      const day = dates.find((d) => {
        const cb = at(b, d);
        if (at(a, d) !== "N" || !cb || cb === "N" || cb === "T" || !free(a, d) || !free(b, d)) return false;
        const test = new Map(extra).set(S.key(a.staffId, d), cb).set(S.key(b.staffId, d), "N");
        return broken(a, test) <= broken(a, extra) && broken(b, test) <= broken(b, extra);
      });
      if (!day) { dead.add(`${a.staffId}|${b.staffId}`); continue; }
      const cb = at(b, day);
      extra.set(S.key(a.staffId, day), cb).set(S.key(b.staffId, day), "N");
      done++;
    }
  }
  const changes: T.RunChange[] = [];
  extra.forEach((after, k) => {
    const [id, date] = k.split("|");
    const s = staffById(Number(id))!;
    const before = S.codeAt(s, st, date) || "OFF";
    if (before !== after) changes.push({ staffId: s.staffId, shortName: s.shortName, date, before, after, reasonCodes: ["FAIRNESS"] });
  });
  changes.sort((a, b) => a.date.localeCompare(b.date) || a.shortName.localeCompare(b.shortName));
  const base = S.metrics(p, "WORKING");
  const v = S.working(p);
  const old = v.codes;
  v.codes = new Map([...old, ...extra]);
  const solver = S.metrics(p, "WORKING");
  v.codes = old;

  const dist = people.map((s) => ({ staffId: s.staffId, shortName: s.shortName, employeeNo: s.employeeNo, cumulativePrevious: rng(`nights|${s.staffId}`).int(14, 22), thisRun: nights(s) }));
  const date = dates[Math.min(dates.length - 1, 21)];
  const cs = people.filter((s) => s.position === "CS" && S.effective(s, st, date) === "OFF" && free(s, date)).slice(0, 3);
  const [c1, c2] = cs;
  const pass = S.result([]);
  const warn: CheckItem = S.item("TYPE_RATING_MISSING", "WARN", c2 ?? null, date, { aircraftTypeCode: "A350" });
  const block: CheckItem = S.item("SEASONAL_BLOCK", "BLOCK", null, date, {});
  r.codes = extra;
  r.changes = changes;
  r.result = {
    runId: r.runId, baseVersionNo: r.baseVersionNo, metrics: { base, solver }, changedCellCount: changes.length,
    unresolvedSlots: c1 && c2 ? [{
      slotId: "u-1", date, startAt: `${date}T12:00:00Z`, endAt: `${date}T16:00:00Z`, requirement: { category: "B1", aircraftTypeCode: "A350", crs: true, airlineCode: "XDW" },
      eligibleStaff: cs.map((s, i) => ({ staffId: s.staffId, shortName: s.shortName, blockedBy: [i ? "REST_BETWEEN_SHIFTS" : "TRAINING_OVERLAP"] })),
      alternatives: [
        { alternativeId: "a-1", kind: "OT", staffId: c1.staffId, shortName: c1.shortName, otMinutes: 240, checkResult: pass },
        { alternativeId: "a-2", kind: "CALL_IN", staffId: c2.staffId, shortName: c2.shortName, checkResult: S.result([warn]) },
        { alternativeId: "a-3", kind: "ROTATE_IN", fromStationCode: st === "HKT" ? "BKK" : "HKT", checkResult: S.result([block]) },
      ],
    }] : [],
    nightDistribution: dist, teamNightAverage: Math.round((dist.reduce((n, x) => n + x.cumulativePrevious + x.thisRun, 0) / Math.max(1, dist.length)) * 10) / 10,
  };
  Object.assign(r, { status: "COMPLETED", computedAt: nowIso(), durationSec: SECONDS, progress: undefined, baseVersionNo: p.currentVersion });
}

const find = (id: string) => runs.find((r) => r.runId === Number(id));
function view(r: MRun): T.AutoRosterRun {
  if (r.status === "COMPUTING" && r.startedMs) {
    const sec = (Date.now() - r.startedMs) / 1000;
    if (sec >= SECONDS) solve(r);
    else r.progress = { pct: Math.round((sec / SECONDS) * 100), phase: sec < 2 ? "LOADING" : sec < 6 ? "SOLVING" : "CHECKING", startedAt: new Date(r.startedMs).toISOString(), etaSec: Math.ceil(SECONDS - sec) };
  }
  const { startedMs, codes, changes, result, ...run } = r;
  return structuredClone(run);
}
const mayEdit = (r: { stationCode: string }) => S.can("ROSTER_EDIT", r.stationCode);
const forbidden = () => mockError(403, "FORBIDDEN", "Only the planner can do this");

mockRoute("POST", "/roster/auto-roster/runs", ({ body }) => {
  const p = S.periodById(String(body.periodId));
  if (!p) return notFound();
  if (!mayEdit(p)) return forbidden();
  if (!S.isDraft(p)) return mockError(409, "PERIOD_NOT_EDITABLE", "Only a draft roster can be calculated");
  if (body.startDate < p.startDate || body.endDate > p.endDate || body.startDate > body.endDate) return mockError(400, "VALIDATION_FAILED", "The dates must be in the roster period");
  if (runs.some((r) => r.basePeriodId === p.periodId && view(r).status === "COMPUTING")) return mockError(409, "RUN_IN_PROGRESS", "A run is already being calculated");
  return mockOk(view(newRun(p, body.startDate, body.endDate)));
});
mockRoute("POST", "/roster/auto-roster/runs/search", ({ body }) => {
  const list = runs.filter((r) => !body.stationCode || r.stationCode === body.stationCode).map(view).reverse();
  return mockOk(list, { page: 1, perPage: 100, total: list.length });
});
mockRoute("GET", "/roster/auto-roster/runs/:id", ({ params }) => {
  const r = find(params.id);
  return r ? mockOk(view(r)) : notFound();
});
mockRoute("POST", "/roster/auto-roster/runs/:id/validate", ({ params }) => {
  const r = find(params.id);
  if (!r) return notFound();
  if (!mayEdit(r)) return forbidden();
  const p = S.periodById(String(r.basePeriodId))!;
  r.inputCheck = inputs(p, datesBetween(r.startDate, r.endDate));
  r.inputCheckedAt = nowIso();
  r.lockedCellCount = p.locks.size;
  r.rowVersion++;
  return mockOk(view(r));
});
mockRoute("PUT", "/roster/auto-roster/runs/:id/weights", ({ params, body }) => {
  const r = find(params.id);
  if (!r) return notFound();
  if (!mayEdit(r)) return forbidden();
  if (r.rowVersion !== body.rowVersion) return mockError(409, "VERSION_CONFLICT", "Changed by someone else");
  if (["COMPUTING", "ACCEPTED"].includes(view(r).status)) return wrongState();
  for (const w of body.softWeights as { ruleId: number; weight: number }[]) {
    const mine = r.softWeights.find((x) => x.ruleId === w.ruleId);
    if (!mine || !(w.weight >= 0 && w.weight <= 10)) return mockError(400, "VALIDATION_FAILED", "Weights go from 0 to 10");
    mine.weight = w.weight;
  }
  if (r.status === "COMPLETED") r.status = "STALE";
  r.rowVersion++;
  return mockOk(view(r));
});
mockRoute("POST", "/roster/auto-roster/runs/:id/compute", ({ params, body }) => {
  const r = find(params.id);
  if (!r) return notFound();
  if (!mayEdit(r)) return forbidden();
  if (r.rowVersion !== body.rowVersion) return mockError(409, "VERSION_CONFLICT", "Changed by someone else");
  if (r.inputCheck.some((i) => i.level === "BLOCK")) return mockError(422, "INPUT_CHECK_BLOCKED", "Data is missing");
  if (!["READY", "COMPLETED", "STALE", "CANCELLED", "FAILED"].includes(view(r).status)) return wrongState();
  if (!S.isDraft(S.periodById(String(r.basePeriodId))!)) return mockError(409, "PERIOD_NOT_EDITABLE", "Only a draft roster can be calculated");
  if (runs.some((x) => x !== r && x.basePeriodId === r.basePeriodId && view(x).status === "COMPUTING")) return mockError(409, "RUN_IN_PROGRESS", "A run is already being calculated");
  Object.assign(r, { status: "COMPUTING", startedMs: Date.now(), computedAt: undefined, result: undefined, changes: undefined, rowVersion: r.rowVersion + 1 });
  return mockOk(view(r));
});
mockRoute("POST", "/roster/auto-roster/runs/:id/cancel", ({ params }) => {
  const r = find(params.id);
  if (!r) return notFound();
  if (!mayEdit(r)) return forbidden();
  if (view(r).status !== "COMPUTING") return wrongState();
  Object.assign(r, { status: "CANCELLED", progress: undefined, rowVersion: r.rowVersion + 1 });
  return mockOk(view(r));
});
mockRoute("GET", "/roster/auto-roster/runs/:id/result", ({ params }) => {
  const r = find(params.id);
  return r?.result ? mockOk(r.result) : notFound();
});
mockRoute("POST", "/roster/auto-roster/runs/:id/changes/search", ({ params }) => {
  const r = find(params.id);
  return r?.changes ? mockOk(r.changes, { page: 1, perPage: 1000, total: r.changes.length }) : notFound();
});
mockRoute("POST", "/roster/auto-roster/runs/:id/accept", ({ params, body }) => {
  const r = find(params.id);
  const q = body as T.AcceptRun;
  if (!r) return notFound();
  if (!mayEdit(r)) return forbidden();
  if (r.status !== "COMPLETED" || !r.changes || !r.result) return wrongState();
  const p = S.periodById(String(r.basePeriodId))!;
  if (!S.isDraft(p)) return mockError(409, "PERIOD_NOT_EDITABLE", "The roster is no longer a draft");
  if (q.expectedVersionNo !== p.currentVersion) return mockError(409, "VERSION_CONFLICT", "The draft changed", { currentVersion: p.currentVersion });
  const take = r.changes.filter((c) => q.mode === "ALL" || q.include?.staffIds.includes(c.staffId));
  const extra = new Map(take.map((c) => [S.key(c.staffId, c.date), c.after]));
  const items: CheckItem[] = [];
  for (const d of q.unresolvedDecisions) {
    const slot = r.result.unresolvedSlots.find((s) => s.slotId === d.slotId);
    const alt = slot?.alternatives.find((a) => a.alternativeId === d.alternativeId);
    if (!slot || !alt) return mockError(400, "VALIDATION_FAILED", "Unknown choice");
    if (alt.checkResult.outcome === "BLOCK") return mockError(422, "RULE_BLOCKED", "A rule blocks this choice", alt.checkResult);
    if (alt.checkResult.items.some((i) => i.severity === "WARN" && !q.overrideReasons.some((o) => o.ruleCode === i.ruleCode && o.reasonCode))) return mockError(422, "OVERRIDE_REASON_REQUIRED", "Give a reason for every warning", alt.checkResult);
    if (alt.kind === "CALL_IN" && alt.staffId) extra.set(S.key(alt.staffId, slot.date), "D");
  }
  // Only problems these changes cause
  for (const id of new Set([...extra.keys()].map((k) => Number(k.split("|")[0])))) {
    const s = staffById(id)!;
    for (const d of datesBetween(p.startDate, p.endDate)) {
      const was = S.checkDay(s, r.stationCode, d).map((c) => c.ruleCode);
      items.push(...S.checkDay(s, r.stationCode, d, undefined, extra).filter((c) => c.severity === "BLOCK" && !was.includes(c.ruleCode)));
    }
  }
  if (items.length) return mockError(422, "RULE_BLOCKED", "A rule blocks this choice", S.result(items));
  const v = S.pushVersion(p, "AUTO_ROSTER", S.ME);
  extra.forEach((code, k) => v.codes.set(k, code));
  Object.assign(r, { status: "ACCEPTED", acceptedVersionNo: v.meta.versionNo, rowVersion: r.rowVersion + 1 });
  return mockOk<T.AcceptResult>({ versionNo: v.meta.versionNo, appliedCellCount: extra.size, skippedCellCount: r.changes.length - take.length, checkResult: S.result([]) });
});

const draft = S.periods.find((p) => p.stationCode === "BKK" && p.status === "DRAFT");
if (draft && MOCK_STATIONS.length) newRun(draft, draft.startDate, draft.endDate);
