// Mock: trend, Production Plan import and assumptions (endpoints 11–22, 55–61)
import { mockError, mockOk, mockRoute } from "../common/mockServer";
import { AIRLINES, STATION_PROFILES, nowIso, rng } from "../flight-roster/mockData";
import * as C from "./mockCore";
import type * as T from "./types";

const { POSITIONS, STATIONS, addMonth, monthsOf, notFound, sum } = C;

// ── Trend ──────────────────────────────────────────────────

const days = (m: string) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate();
const stationsOf = (code: string) => (!code || code === "ALL" ? STATIONS : STATIONS.filter((s) => s === code));
const SEASON = [1.05, 1.02, 1, 0.95, 0.92, 0.92, 0.96, 0.97, 0.98, 1.06, 1.08, 1.12];
function numbers(code: string, m: string, mode: T.CountMode) {
  const perDay = sum(stationsOf(code).map((s) => STATION_PROFILES[s].flightsPerDay));
  const current = Math.round(perDay * days(m) * SEASON[+m.slice(5) - 1] * (1 + (+m.slice(0, 4) - 2027) * 0.12) * (0.98 + rng(`${code}${m}`).next() * 0.04));
  const discussing = m >= "2027-03" ? Math.round(current * (+m.slice(5) >= 10 ? 0.18 : 0.08)) : 0;
  const total = mode === "CURRENT_ONLY" ? current : current + discussing;
  const people = (p: T.Position) => sum(stationsOf(code).map((s) => C.afterPlan(32, s, p, m)));
  const cs = people("CS") || 1;
  const mech = people("MECH") || 1;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return { current, discussing, flights: total, flightsPerDay: r1(total / days(m)), cs, mech, flightsPerCs: r1(total / cs), flightsPerMech: r1(total / mech) };
}
const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 1000) / 10 : null);
mockRoute("GET", "/roster/manpower-trend", ({ query }) => {
  const mode = query.countMode as T.CountMode;
  const at = (m: string) => numbers(query.stationCode, m, mode);
  const months = monthsOf(query.from, query.to).map((month): T.TrendMonth => {
    const n = at(month);
    const prev = at(addMonth(month, -1));
    const year = at(addMonth(month, -12));
    const three = [1, 2, 3].map((i) => at(addMonth(month, -i)));
    const change = Object.fromEntries((["flights", "flightsPerDay", "cs", "mech", "flightsPerCs", "flightsPerMech"] as const).map((k) => [k, { prevMonthPct: pct(n[k], prev[k]), prevYearPct: pct(n[k], year[k]), avg3mPct: pct(n[k], sum(three.map((x) => x[k])) / 3) }])) as T.TrendMonth["change"];
    const ls = C.lines.filter((l) => l.planId === 32 && l.startMonth === month && stationsOf(query.stationCode).some((s) => C.touches(l, s)));
    return {
      month, flights: { current: n.current, discussing: mode === "CURRENT_ONLY" ? 0 : n.discussing, total: n.flights, source: month <= nowIso().slice(0, 7) ? "AOG" : "PRODUCTION_PLAN" }, flightsPerDay: n.flightsPerDay, cs: { value: n.cs, isEstimated: month > nowIso().slice(0, 7) }, mech: { value: n.mech, isEstimated: month > nowIso().slice(0, 7) }, flightsPerCs: n.flightsPerCs, flightsPerMech: n.flightsPerMech,
      required: { cs: sum(stationsOf(query.stationCode).map((s) => C.derive(s, "CS", month).required)), mech: sum(stationsOf(query.stationCode).map((s) => C.derive(s, "MECH", month).required)) },
      plannedActions: { hire: sum(ls.filter((l) => l.kind === "HIRE").map((l) => l.quantity)), typeCourse: sum(ls.filter((l) => l.kind === "TYPE_COURSE").map((l) => l.quantity)), rotateNet: sum(ls.filter((l) => l.kind === "ROTATE").flatMap((l) => stationsOf(query.stationCode).map((s) => C.effect(l, s, month)))) },
      change,
    };
  });
  const flights = sum(months.map((m) => m.flights.total));
  const prevYearFlights = sum(months.map((m) => at(addMonth(m.month, -12)).flights));
  const peak = months.reduce((a, b) => (Math.abs(b.change.flights.prevMonthPct ?? 0) > Math.abs(a.change.flights.prevMonthPct ?? 0) ? b : a), months[0]);
  const out: T.Trend = {
    productionPlan: active() ? { versionId: active()!.versionId, effectiveLabel: active()!.effectiveLabel } : null, highlightPct: Number(C.values.find((v) => v.key === "ALERT.TREND_CHANGE_PCT")!.value), months,
    yearTotal: { flights, prevYearFlights, changePct: pct(flights, prevYearFlights) ?? 0 },
    insights: peak ? [{ code: "BIGGEST_CHANGE", params: { month: peak.month, pct: peak.change.flights.prevMonthPct ?? 0, csPct: peak.change.cs.prevMonthPct ?? 0 }, linkMonth: peak.month }, ...(mode === "CURRENT_ONLY" ? [] : [{ code: "DISCUSSING_SHARE", params: { pct: Math.round((sum(months.map((m) => m.flights.discussing)) / flights) * 100) } }]), { code: "DAYS_IN_MONTH_EFFECT" }] : [],
  };
  return mockOk(out);
});
mockRoute("GET", "/roster/manpower-trend/customers", ({ query }) => {
  const months = query.month ? [query.month] : monthsOf(query.from, query.to);
  const codes = new Set(stationsOf(query.stationCode).flatMap((s) => STATION_PROFILES[s].airlines));
  const total = sum(months.map((m) => numbers(query.stationCode, m, "CURRENT_ONLY").current));
  const weight = sum(AIRLINES.map((a) => a.weight));
  const out: T.TrendCustomer[] = AIRLINES.filter((a) => codes.has(a.code)).map((a) => {
    const counted = a.status === "CURRENT" || (a.status === "DISCUSSING" && query.countMode !== "CURRENT_ONLY");
    return { airlineCode: a.code, airlineName: a.name, airlineStatus: a.status, aircraftTypeCodes: a.fleet, startMonth: a.status === "CURRENT" ? null : "2027-03", flightsInRange: counted ? Math.round((total * a.weight) / weight) : 0, changeCode: a.status === "CURRENT" ? "VOLUME" : a.status === "DISCUSSING" ? "NEW_CUSTOMER" : "NOT_COUNTED", counted };
  });
  return mockOk(out.sort((a, b) => b.flightsInRange - a.flightsInRange));
});

// ── Production Plan ────────────────────────────────────────

const DAY = 86400000;
const ago = (n: number) => new Date(Date.now() - n * DAY).toISOString().replace(/\.\d{3}Z$/, "Z");
const diff: T.PlanDiff[] = [
  { kind: "NEW_CUSTOMER", airlineCode: "XHA", airlineName: "Highland Air", stationCode: "BKK", toStatus: "DISCUSSING", aircraftTypeCode: "B737", monthFrom: "2027-08", after: 178, unit: "FLIGHTS_PER_YEAR", deltaFlights: 178 },
  { kind: "STATUS_CHANGE", airlineCode: "XEA", airlineName: "Emerald Atoll Air", stationCode: "BKK", fromStatus: "PLANNING", toStatus: "CURRENT", monthFrom: "2027-03", unit: "FLIGHTS_PER_YEAR", deltaFlights: 0 },
  { kind: "VOLUME_CHANGE", airlineCode: "XCL", airlineName: "Coral Link", stationCode: "BKK", monthFrom: "2027-01", before: 62, after: 49, unit: "FLIGHTS_PER_MONTH", deltaFlights: -13, aogMismatch: true },
];
const files: (T.PlanFileDetail & { isMine?: boolean })[] = [
  { versionId: 12, effectiveLabel: ago(10).slice(0, 10), fileName: `Production_Plan_${ago(10).slice(0, 10)}.xlsx`, rowCount: 47, status: "ACTIVE", importedByName: C.ME, importedAt: ago(9), note: "", changeSummary: { newCustomers: 1, statusChanges: 1, volumeChanges: 3, removed: 0 }, diff },
  { versionId: 11, effectiveLabel: ago(17).slice(0, 10), fileName: `Production_Plan_${ago(17).slice(0, 10)}.xlsx`, rowCount: 46, status: "SUPERSEDED", importedByName: C.OTHER, importedAt: ago(16), changeSummary: { newCustomers: 0, statusChanges: 0, volumeChanges: 2, removed: 1 }, diff: diff.slice(2) },
];
const active = () => files.find((f) => f.status === "ACTIVE");
interface MImport extends T.PlanImport {
  readyAt: number;
}
const imports: MImport[] = [];
const root = "/roster/production-plans";
mockRoute("GET", `${root}/:id`, ({ params }) => {
  const f = files.find((x) => x.versionId === Number(params.id));
  return f ? mockOk(f) : notFound();
});
mockRoute("GET", `${root}/template`, () => mockOk({ fileUrl: "#", fileName: "production_plan_template.xlsx" }));
mockRoute("GET", `${root}/:id/file`, () => mockOk({ fileUrl: "#", fileName: "production_plan.xlsx" }));
mockRoute("GET", `${root}/status`, () => {
  const a = active();
  const n = a ? Math.floor((Date.now() - Date.parse(a.importedAt)) / DAY) : null;
  const limit = Number(C.values.find((v) => v.key === "ALERT.PRODUCTION_PLAN_STALE_DAYS")!.value);
  const out: T.PlanFileStatus = { activeVersion: a ? { versionId: a.versionId, effectiveLabel: a.effectiveLabel, importedAt: a.importedAt } : null, daysSinceLastImport: n, staleThresholdDays: limit, isStale: n === null || n > limit, aogMismatchCount: 1, unfinishedImportId: imports.find((i) => i.status === "VALIDATED" || i.status === "INVALID" || i.status === "VALIDATING")?.importId ?? null, canImport: true };
  return mockOk(out);
});
mockRoute("POST", `${root}/search`, () => mockOk([...files].sort((a, b) => b.versionId - a.versionId)));
mockRoute("POST", `${root}/imports`, ({ body }) => {
  const file = body instanceof FormData ? (body.get("file") as File | null) : null;
  const name = file?.name ?? "";
  if (!/\.xlsx$/i.test(name) || (file?.size ?? 0) > 10 * 1024 * 1024) return mockError(422, "IMPORT_INVALID_FORMAT", "The file must be .xlsx, 10 MB at most");
  if (files.some((f) => f.fileName === name && f.status === "ACTIVE")) return mockError(409, "IMPORT_DUPLICATE_FILE", "Same file");
  for (const i of imports) if (i.status !== "CONFIRMED") i.status = "CANCELLED";
  const bad = /bad/i.test(name); // mock trigger: a file name with "bad" fails the checks
  const a = active();
  const i: MImport = {
    importId: C.nextId(), status: "VALIDATING", readyAt: Date.now() + 2500, fileName: name, rowCount: 47, stationCodes: ["BKK", "DMK"], effectiveLabel: String((body as FormData).get("effectiveLabel") || nowIso().slice(0, 10)), baseVersion: a ? { versionId: a.versionId, effectiveLabel: a.effectiveLabel } : null,
    validation: [{ code: "SHEET_LAYOUT", severity: "PASS" }, bad ? { code: "AIRLINE_CODE", severity: "ERROR", params: { matched: 45, total: 47 } } : { code: "AIRLINE_CODE", severity: "PASS", params: { matched: 47, total: 47 } }, { code: "STATUS_VALUE", severity: "PASS" }, { code: "AIRCRAFT_TYPE", severity: "WARN", params: { from: "A321Neo", to: "A321neo", count: 2 } }, { code: "REMARK_OUTSIDE_COLUMN", severity: "WARN", params: { count: 6 } }],
    canConfirm: !bad, diff, aogComparison: [{ airlineCode: "XCL", stationCode: "BKK", month: "2027-01", planFlights: 49, aogFlights: 62, diffPct: 21, exceedsThreshold: true }, { airlineCode: "XLA", stationCode: "BKK", month: "2027-01", planFlights: 186, aogFlights: 186, diffPct: 0, exceedsThreshold: false }], aogThresholdPct: 10,
    impact: [{ stationCode: "BKK", position: "CS", month: "2027-08", aircraftTypeCode: "B737", category: "B1", delta: 1 }],
  };
  imports.push(i);
  return mockOk({ importId: i.importId, status: i.status });
});
const findImport = (id: string) => {
  const i = imports.find((x) => x.importId === Number(id));
  if (i?.status === "VALIDATING" && Date.now() > i.readyAt) i.status = i.canConfirm ? "VALIDATED" : "INVALID";
  return i;
};
mockRoute("GET", `${root}/imports/:id`, ({ params }) => {
  const i = findImport(params.id);
  return i ? mockOk(i) : notFound();
});
mockRoute("POST", `${root}/imports/:id/rows/search`, ({ body }) => {
  const rows: T.PlanRow[] = AIRLINES.slice(0, 4).flatMap((a, k) => monthsOf("2027-01", "2027-12").map((month, j) => ({ rowNo: k * 12 + j + 2, airlineCode: a.code, airlineName: a.name, stationCode: "BKK", aircraftTypeCode: a.fleet[0], airlineStatus: a.status, month, flights: a.weight * 15 + j })));
  return mockOk(rows.filter((r) => (!body.airlineCode || r.airlineCode === body.airlineCode) && (!body.month || r.month === body.month)));
});
mockRoute("POST", `${root}/imports/:id/confirm`, ({ params, body }) => {
  const i = findImport(params.id);
  if (!i) return notFound();
  if (i.status !== "VALIDATED") return mockError(409, "IMPORT_NOT_READY", "Not ready");
  if (i.baseVersion?.versionId !== active()?.versionId) return mockError(409, "IMPORT_BASE_CHANGED", "Another version was imported");
  if (i.validation.some((v) => v.severity === "WARN") && !body.acknowledgeWarnings) return mockError(422, "IMPORT_WARNINGS_NOT_ACKNOWLEDGED", "Review the warnings");
  for (const f of files) f.status = "SUPERSEDED";
  files.push({ versionId: C.nextId(), effectiveLabel: i.effectiveLabel, fileName: i.fileName, rowCount: i.rowCount, status: "ACTIVE", importedByName: C.ME, importedAt: nowIso(), note: body.note, changeSummary: { newCustomers: 1, statusChanges: 1, volumeChanges: 1, removed: 0 }, diff: i.diff });
  i.status = "CONFIRMED";
  C.draftFor(2027);
  return mockOk({ versionId: files[files.length - 1].versionId });
});
mockRoute("DELETE", `${root}/imports/:id`, ({ params }) => {
  const i = findImport(params.id);
  if (!i) return notFound();
  if (i.status === "CONFIRMED") return C.wrongState();
  i.status = "CANCELLED";
  return mockOk(null);
});

// ── Assumptions ────────────────────────────────────────────

const OWNER_OF_ME: T.Owner[] = ["PLANNING"];
const sets = new Map<number, number>([[2027, 5]]);
const reviewed = new Map<T.AssumptionGroup, string>([["SHIFT_PATTERN", ago(40)], ["DEMAND_DRIVER", ago(30)], ["ALLOWANCE", ago(60)], ["LEAD_TIME", ago(90)], ["COUNTING_RULE", ago(120)], ["ALERT_THRESHOLD", ago(425)]]);
interface MChange extends Omit<T.AssumptionChange, "canConfirm"> {
  group: T.AssumptionGroup;
}
const changes: MChange[] = [];
const record = (items: { v: C.MValue; newValue: T.AssumptionRaw; reason?: string }[], by: string, ownerRole: T.Owner, status: T.AssumptionChange["status"]) => {
  const c: MChange = { changeId: C.nextId(), group: items[0].v.group, items: items.map(({ v, newValue, reason }) => ({ valueId: v.valueId, key: v.key, scope: v.scope, oldValue: v.value, newValue, reason })), proposedByName: by, proposedAt: nowIso(), ownerRole, status, rowVersion: 1 };
  changes.unshift(c);
  for (const { v, newValue } of items) {
    if (status === "CONFIRMED") v.value = newValue;
    else Object.assign(v, { status: "PENDING_OWNER_CONFIRMATION", pending: { changeId: c.changeId, newValue } });
  }
  return c;
};
const training = C.values.find((v) => v.key === "ALLOWANCE.RECURRENT_TRAINING" && v.scope.position === "CS")!;
record([{ v: training, newValue: 26, reason: "Recurrent and neo differences fall in the same year" }], C.ME, "TRAINING", "PENDING_OWNER_CONFIRMATION");
const margin = C.values.find((v) => v.key === "ALERT.ROTATE_CONTINUOUS_MONTHS")!;
record([{ v: margin, newValue: 2, reason: "Shorter rotations" }], C.OTHER, "PLANNING", "PENDING_OWNER_CONFIRMATION");
const changeOut = ({ group: _g, ...c }: MChange): T.AssumptionChange => ({ ...c, canConfirm: c.status === "PENDING_OWNER_CONFIRMATION" && c.proposedByName !== C.ME && OWNER_OF_ME.includes(c.ownerRole) });

const ownersOf = (g: T.AssumptionGroup) => [...new Set(C.values.filter((v) => v.group === g).map((v) => v.ownerRole))];
const of = (g: T.AssumptionGroup) => C.values.filter((v) => v.group === g);
mockRoute("GET", "/roster/manpower-assumptions", ({ query }) => {
  const year = Number(query.planYear);
  const id = sets.get(year);
  if (!id) return notFound();
  const plan = C.plans.filter((p) => p.planYear === year).sort((a, b) => b.version - a.version)[0];
  const badges: Record<T.AssumptionGroup, T.CodeText[]> = {
    SHIFT_PATTERN: [{ code: "SINGLE_SHIFT_STATIONS", params: { stations: of("SHIFT_PATTERN").filter((v) => v.note?.code === "SINGLE_SHIFT").map((v) => v.scope.stationCode).join(", ") } }],
    DEMAND_DRIVER: [{ code: "FORECAST_MONTHS", params: { from: "2027-07", to: "2027-12" } }],
    ALLOWANCE: [], LEAD_TIME: [], COUNTING_RULE: [], ALERT_THRESHOLD: [],
  };
  const groups = (["SHIFT_PATTERN", "DEMAND_DRIVER", "ALLOWANCE", "LEAD_TIME", "COUNTING_RULE", "ALERT_THRESHOLD"] as const).map((group) => {
    const vs = of(group);
    const pending = vs.filter((v) => v.pending).length;
    const off = vs.filter((v) => v.deviationExceeded).length;
    const months = Math.floor((Date.now() - Date.parse(reviewed.get(group)!)) / DAY / 30.4);
    return { group, itemCount: new Set(vs.map((v) => (v.key === "DEMAND.SEASONALITY" ? v.key : group === "SHIFT_PATTERN" ? v.scope.stationCode : v.key))).size, ownerRoles: ownersOf(group), badges: [...badges[group], ...(pending ? [{ code: "PENDING_CONFIRMATION", params: { count: pending } }] : []), ...(off ? [{ code: group === "LEAD_TIME" ? "ACTUAL_LONGER" : "ACTUAL_DEVIATES", params: { count: off } }] : []), ...(months > 12 ? [{ code: "NOT_REVIEWED", params: { months } }] : [])] };
  });
  const out: T.AssumptionOverview = { set: { assumptionSetId: id, planYear: year, version: 2, status: "ACTIVE", usedByPlan: plan ? { planId: plan.planId, version: plan.version, status: plan.status } : null }, groups, canCreateNextYear: !sets.has(year + 1) };
  return mockOk(out);
});
mockRoute("GET", "/roster/manpower-assumptions/groups/:group", ({ params }) => {
  const group = params.group as T.AssumptionGroup;
  const vs = of(group);
  if (!vs.length) return notFound();
  const extras: T.AssumptionGroupDetail["extras"] =
    group === "ALLOWANCE" ? { baseShiftsPerYear: C.SHIFTS_PER_YEAR, longAbsences: [{ type: "MATERNITY", countInYear: 2 }, { type: "ORDINATION", countInYear: 1 }, { type: "MILITARY", countInYear: 1 }, { type: "TYPE_COURSE", countInYear: 4 }] }
    : group === "LEAD_TIME" ? { courseRounds: [{ course: "A320neo", rounds: ["2027-03", "2027-09"], seats: 4 }, { course: "B737 MAX", rounds: ["2027-10"], seats: 2 }], totalLeadTimeNewCs: { setMonths: 3.7, actualMonths: 4.2 } } : {};
  const out: T.AssumptionGroupDetail = {
    group, ownerRoles: ownersOf(group), lastReviewedAt: reviewed.get(group)!, canReview: ownersOf(group).some((o) => OWNER_OF_ME.includes(o)), extras,
    values: vs.map(({ group: _g, ...v }) => ({ ...v, ...(group === "ALLOWANCE" && typeof v.value === "number" ? { derived: { percentOfBase: Math.round((v.value / C.SHIFTS_PER_YEAR) * 1000) / 10 } } : {}) })),
    usage: ({ SHIFT_PATTERN: ["SUMMARY", "SCENARIOS"], DEMAND_DRIVER: ["SUMMARY", "PLAN"], ALLOWANCE: ["SUMMARY", "PLAN"], LEAD_TIME: ["PLAN"], COUNTING_RULE: ["SUMMARY", "PLAN", "TREND"], ALERT_THRESHOLD: ["SUMMARY", "PLAN", "TREND"] } as Record<T.AssumptionGroup, string[]>)[group],
    history: changes.filter((c) => c.group === group).map(changeOut),
  };
  return mockOk(out);
});
mockRoute("POST", "/roster/manpower-assumptions/changes", ({ body }) => {
  const items = (body.items as { valueId: number; newValue: T.AssumptionRaw; reason?: string }[]).map((i) => ({ ...i, v: C.values.find((v) => v.valueId === i.valueId)! }));
  if (!items.length || items.some((i) => !i.v)) return C.invalid("items");
  if (items.some((i) => !i.v.editable)) return mockError(409, "READ_ONLY_SOURCE", "Read-only");
  if (items.some((i) => i.v.pending)) return mockError(409, "ASSUMPTION_CHANGE_PENDING", "A change is already waiting");
  if (items.some((i) => i.v.valueType === "NUMBER" && !(typeof i.newValue === "number" && i.newValue >= 0))) return C.invalid("value");
  const owners = new Set(items.map((i) => i.v.ownerRole));
  if (owners.size > 1) return mockError(400, "VALIDATION_FAILED", "MIXED_OWNERS");
  const ownerRole = items[0].v.ownerRole;
  const needs = !OWNER_OF_ME.includes(ownerRole);
  const over = new Map(items.map((i) => [i.valueId, i.newValue]));
  const month = "2027-01";
  const derived = POSITIONS.flatMap((position) => {
    const [before, after] = [C.allowanceDays(position), C.allowanceDays(position, over)];
    const p = (n: number) => Math.round((n / C.SHIFTS_PER_YEAR) * 1000) / 10;
    return before === after ? [] : [{ key: "ALLOWANCE.TOTAL", position, before, after, beforePct: p(before), afterPct: p(after) }];
  });
  const impact = POSITIONS.flatMap((position) => STATIONS.flatMap((stationCode) => {
    const [a, b] = [C.derive(stationCode, position, month).required, C.derive(stationCode, position, month, over).required];
    return a === b ? [] : [{ stationCode, position, requiredBefore: a, requiredAfter: b, delta: b - a }];
  }));
  const newest = C.plans.filter((p) => p.planYear === 2027).sort((a, b) => b.version - a.version)[0];
  const status: T.ChangePreview["status"] = body.dryRun ? "PREVIEW" : needs ? "PENDING_OWNER_CONFIRMATION" : "CONFIRMED";
  if (!body.dryRun) {
    record(items, C.ME, ownerRole, needs ? "PENDING_OWNER_CONFIRMATION" : "CONFIRMED");
    if (!needs) C.draftFor(2027);
  }
  const out: T.ChangePreview = { status, derived, impact, requiresOwnerConfirmation: needs, ownerRole, willCreatePlanVersion: newest.status === "DRAFT" ? null : newest.version + 1 };
  return mockOk(out);
});
for (const action of ["confirm", "reject"])
  mockRoute("POST", `/roster/manpower-assumption-changes/:id/${action}`, ({ params, body }) => {
    const c = changes.find((x) => x.changeId === Number(params.id));
    if (!c) return notFound();
    if (c.status !== "PENDING_OWNER_CONFIRMATION") return C.wrongState();
    if (c.proposedByName === C.ME) return C.selfApproval();
    if (!OWNER_OF_ME.includes(c.ownerRole)) return mockError(403, "FORBIDDEN", "Not yours to confirm");
    if (action === "reject" && !body.comment?.trim()) return C.invalid("comment");
    for (const i of c.items) {
      const v = C.values.find((x) => x.valueId === i.valueId)!;
      Object.assign(v, { status: "CONFIRMED", pending: null }, action === "confirm" ? { value: i.newValue } : {});
    }
    Object.assign(c, { status: action === "confirm" ? "CONFIRMED" : "REJECTED", decidedByName: C.ME, rejectReason: body.comment, rowVersion: c.rowVersion + 1 });
    if (action === "confirm") C.draftFor(2027);
    return mockOk(changeOut(c));
  });
mockRoute("POST", "/roster/manpower-assumptions/groups/:group/review", ({ params }) => {
  const g = params.group as T.AssumptionGroup;
  if (!ownersOf(g).some((o) => OWNER_OF_ME.includes(o))) return mockError(403, "FORBIDDEN", "Not the owner");
  reviewed.set(g, nowIso());
  return mockOk(null);
});
mockRoute("POST", "/roster/manpower-assumption-sets", ({ body }) => {
  if (sets.has(body.planYear)) return C.invalid("planYear");
  sets.set(body.planYear, C.nextId());
  return mockOk(null);
});
