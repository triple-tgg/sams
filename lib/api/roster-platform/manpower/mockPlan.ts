// Mock: plans, summary, workforce plan and permanent transfers (endpoints 1–10, 35–54)
import { mockError, mockOk, mockRoute } from "../common/mockServer";
import type { CheckItem, CheckResult } from "../common/types";
import { addDays, nowIso, staffById, staffOf } from "../flight-roster/mockData";
import * as C from "./mockCore";
import type * as T from "./types";

const { POSITIONS, STATIONS, addMonth, figure, linesAt, lines, monthsOf, notFound, planById, sum } = C;
const NOW = nowIso().slice(0, 7);

// ── Plans ──────────────────────────────────────────────────

const planOut = ({ submittedBy, calcUntil: _c, ...p }: C.MPlan): T.ManpowerPlan => {
  const newest = !C.plans.some((x) => x.planYear === p.planYear && x.version > p.version);
  const allowedActions: T.PlanAction[] = p.status === "DRAFT" ? ["EDIT", "SUBMIT", "RECALCULATE"] : p.status === "PENDING_APPROVAL" ? (submittedBy === C.ME ? [] : ["APPROVE", "REJECT"]) : newest ? ["NEW_DRAFT"] : [];
  return { ...p, allowedActions };
};
mockRoute("POST", "/roster/manpower-plans/search", () => mockOk(C.plans.map((p) => planOut(planById(p.planId)!)).sort((a, b) => a.planYear - b.planYear || b.version - a.version)));
mockRoute("POST", "/roster/manpower-plans", ({ body }) => mockOk(planOut(C.draftFor(body.planYear))));
mockRoute("POST", "/roster/manpower-plans/:id/:action", ({ params, body }) => {
  const p = planById(params.id);
  if (!p) return notFound();
  if (body.rowVersion !== p.rowVersion) return C.conflict();
  const want: Record<string, T.PlanStatus> = { submit: "DRAFT", recalculate: "DRAFT", approve: "PENDING_APPROVAL", reject: "PENDING_APPROVAL" };
  if (p.status !== want[params.action]) return C.wrongState();
  if (params.action === "recalculate") C.recalculate(p);
  else if (params.action === "submit") Object.assign(p, { status: "PENDING_APPROVAL", submittedBy: C.ME });
  else {
    if (p.submittedBy === C.ME) return C.selfApproval();
    if (params.action === "approve") for (const x of C.plans) if (x.planYear === p.planYear && x.status === "APPROVED") x.status = "SUPERSEDED";
    Object.assign(p, params.action === "approve" ? { status: "APPROVED" } : { status: "REJECTED", rejectReason: body.comment });
  }
  p.rowVersion++;
  return mockOk(planOut(p));
});

// ── Summary ────────────────────────────────────────────────

const homeGap = (id: number, s: string, p: T.Position, m: string) => C.noAction(id, s, p, m) - C.derive(s, p, m).required;
mockRoute("GET", "/roster/manpower-plans/:id/summary", ({ params, query }) => {
  const plan = planById(params.id);
  const { stationCode: s, month } = query;
  if (!plan) return notFound();
  if (!STATIONS.includes(s)) return mockError(404, "NOT_FOUND", "Station not in this plan");
  const cards = POSITIONS.map((position): T.SummaryCard => {
    const { required, ...derivation } = C.derive(s, position, month);
    const available = C.noAction(plan.planId, s, position, month);
    return { position, required, available, gap: available - required, status: C.statusOf(available - required), derivation };
  });
  const allStations = STATIONS.map((x): T.StationGap => {
    const required = sum(POSITIONS.map((p) => C.derive(x, p, month).required));
    const available = sum(POSITIONS.map((p) => C.noAction(plan.planId, x, p, month)));
    return { stationCode: x, required, available, gap: available - required, status: C.statusOf(available - required) };
  });
  const required = sum(allStations.map((x) => x.required));
  const available = sum(allStations.map((x) => x.available));
  const out: T.PlanSummary = {
    cards, allStations,
    csAsMech: s === "BKK" ? { month: addMonth(month, -1), hours: 42, fteEquivalent: 0.3 } : null,
    gapSeries: monthsOf(month, addMonth(month, 11)).map((m) => ({ month: m, csGap: homeGap(plan.planId, s, "CS", m), mechGap: homeGap(plan.planId, s, "MECH", m), events: m === "2027-03" && s === "BKK" ? [{ code: "NEW_CONTRACT", params: { airlineCode: "XEA" } }] : m.endsWith("-12") ? [{ code: "PEAK_SEASON" }] : [] })),
    capabilityShortages: s === "BKK" ? [{ aircraftTypeCode: "A320neo", engineCode: "LEAP-1A", category: "B1", requiredMin: 4, capable: 3, gap: -1 }, { aircraftTypeCode: "B737 MAX", engineCode: "LEAP-1B", category: "B2", requiredMin: 1, capable: 0, gap: -1 }, { aircraftTypeCode: "A320neo", engineCode: "PW1100G", category: "B1", requiredMin: 3, capable: 3, gap: 0 }] : [],
    orgTotal: { required, available, gap: available - required, shortageType: available < required ? "ORG_WIDE" : allStations.some((x) => x.gap < 0) ? "STATION_ONLY" : null },
  };
  return mockOk(out);
});
const CURVE = [0.7, 0.6, 0.4, 0.3, 0.3, 0.5, 0.7, 0.8, 0.9, 1, 0.9, 0.8, 0.8, 0.9, 1, 0.9, 0.8, 0.8, 0.9, 1, 1, 1, 0.9, 0.8];
mockRoute("GET", "/roster/manpower-plans/:id/hourly-demand", ({ query }) => {
  const d = C.derive(query.stationCode, query.position as T.Position, query.month);
  const at = (h: number) => d.positionsByShift.find((x) => (x.shiftCode === "D" ? h >= 7 && h < 19 : h < 7 || h >= 19));
  const hours = CURVE.map((c, hour) => {
    const sh = at(hour);
    const shiftCapacity = sh?.positions ?? 0;
    const requiredPeak = Math.round(c * Math.max(...d.positionsByShift.map((x) => x.positions))) + (query.stationCode === "BKK" && hour >= 20 && hour < 23 ? 1 : 0);
    return { hour, requiredPeak: sh ? requiredPeak : hour > 18 && hour < 21 ? 1 : 0, shiftCapacity, shiftCode: sh?.shiftCode ?? "", exceeds: sh ? requiredPeak > shiftCapacity : hour > 18 && hour < 21 };
  });
  const over = hours.filter((h) => h.exceeds);
  const hh = (n: number) => `${String(n).padStart(2, "0")}:00`;
  const groups: (typeof hours)[] = [];
  for (const h of over) {
    const g = groups[groups.length - 1];
    if (g && g[g.length - 1].hour === h.hour - 1 && g[0].shiftCode === h.shiftCode) g.push(h);
    else groups.push([h]);
  }
  return mockOk({ hours, exceedWindows: groups.map((g) => ({ from: hh(g[0].hour), to: hh(g[g.length - 1].hour + 1), requiredPeak: Math.max(...g.map((x) => x.requiredPeak)), shiftCapacity: g[0].shiftCapacity, shiftCode: g[0].shiftCode })) });
});
mockRoute("GET", "/roster/manpower-plans/:id/gap-actions", ({ params, query }) => {
  const id = Number(params.id);
  const s = query.stationCode;
  const [cs, mech] = POSITIONS.map((p) => homeGap(id, s, p, query.month));
  const pipeline = staffOf(s).filter((x) => x.position === "MECH").slice(0, 2);
  const out: T.GapAction[] = [
    ...(cs < 0 ? [{ actionCode: "ISSUE_AUTHORIZATION", position: "CS" as const, effect: { cs: pipeline.length }, staff: pipeline.map((x) => ({ staffId: x.staffId, shortName: x.shortName, detail: "A320neo" })), pendingWith: "QA" }, { actionCode: "ADJUST_SHIFT_POSITIONS", params: { shiftCode: "N", add: 1, window: "20:00–23:00" }, scenarioTemplate: "SHIFT_PATTERN" }] : []),
    ...(mech < 0 ? [{ actionCode: "HIRE", position: "MECH" as const, effect: { mech: -mech }, params: { month: addMonth(NOW, 4) } }] : []),
    ...(cs < 0 || mech < 0 ? [{ actionCode: "REDUCE_ALLOWANCE", params: { pct: 25 }, scenarioTemplate: "ALLOWANCE" }] : []),
  ];
  return mockOk(out);
});

// ── Workforce plan ─────────────────────────────────────────

const lineRows = (planId: number, s: string, ps: T.Position[], months: string[]): T.LineRow[] =>
  ps.flatMap((position) =>
    (["HIRE", "TYPE_COURSE", "ROTATE_IN", "ROTATE_OUT", "TRANSFER"] as const).filter((k) => k !== "TYPE_COURSE" || position === "CS").map((kind): T.LineRow => {
      const mine = linesAt(planId, s, position).filter((l) => (kind === "ROTATE_IN" ? l.kind === "ROTATE" && l.toStationCode === s : kind === "ROTATE_OUT" ? l.kind === "ROTATE" && l.fromStationCode === s : l.kind === kind));
      return {
        position, kind, editable: C.isEditable(planId),
        cells: months.flatMap((month) => {
          const here = mine.filter((l) => (l.kind === "ROTATE" ? l.startMonth <= month && (l.endMonth ?? month) >= month : l.startMonth === month));
          if (!here.length) return [];
          const l = here[0];
          return [{ month, value: sum(here.map((x) => C.effect(x, s, month))), counterpartStationCode: (l.toStationCode === s ? l.fromStationCode : l.toStationCode) ?? undefined, transferStatus: transfers.find((x) => x.transferId === l.transferId)?.status, locked: l.status === "LOCKED", lineIds: here.map((x) => x.lineId) }];
        }),
      };
    }),
  );
mockRoute("GET", "/roster/manpower-plans/:id/overview", ({ params, query }) => {
  const plan = planById(params.id);
  if (!plan) return notFound();
  const id = plan.planId;
  const months = monthsOf(query.from, query.to);
  const pos = query.position as T.PositionFilter;
  const rows: T.PositionFilter[] = pos === "TOTAL" ? ["TOTAL", "CS", "MECH"] : [pos];
  const stations = STATIONS.map((s) => ({ stationCode: s, homeHeadcount: sum((pos === "TOTAL" ? POSITIONS : [pos]).map((p) => C.homeCount(s, p))), rows: rows.map((position) => ({ position, cells: months.map((m) => figure(id, s, position, m)) })), lineRows: lineRows(id, s, pos === "TOTAL" ? POSITIONS : [pos], months) }));
  const orgTotal = { rows: rows.map((position, r) => ({ position, cells: months.map((month, i): T.FigureCell => {
    const all = stations.map((s) => s.rows[r].cells[i]);
    const available = sum(all.map((c) => c.available));
    const required = sum(all.map((c) => c.required));
    return { month, available, required, gap: available - required, status: C.statusOf(available - required), hasNamedNotes: false };
  }) })) };
  return mockOk({ months, stations, orgTotal });
});
mockRoute("GET", "/roster/manpower-plans/:id/stations/:code", ({ params, query }) => {
  const plan = planById(params.id);
  const s = params.code;
  if (!plan) return notFound();
  if (!STATIONS.includes(s)) return mockError(404, "NOT_FOUND", "Station not in this plan");
  const id = plan.planId;
  const ps: T.Position[] = query.position === "TOTAL" ? POSITIONS : [query.position as T.Position];
  const from = query.range === "NEXT_12M" ? addMonth(NOW, 1) : `${query.year}-01`;
  const months = monthsOf(from, query.range === "MULTI_YEAR" ? plan.horizonTo : addMonth(from, 11));
  const required = months.map((month) => ({ month, value: sum(ps.map((p) => C.derive(s, p, month).required)), isForecast: month > "2027-06" }));
  const avail = months.map((month) => ({ month, value: sum(ps.map((p) => C.noAction(id, s, p, month))) }));
  const before = months.map((month, i) => ({ month, value: avail[i].value - required[i].value }));
  const after = months.map((month) => { const f = figure(id, s, query.position as T.PositionFilter, month); return { month, value: f.gap, status: f.status }; });
  const known = months.map((month) => { const k = ps.flatMap((p) => C.knownAt(s, p, month)); return { month, value: sum(k.map((x) => x.n)), items: k.map((x) => ({ code: x.code, params: { count: x.n } })) }; });
  const rowsL = lineRows(id, s, ps, months);
  const total = (k: T.LineRowKind) => sum(rowsL.filter((r) => r.kind === k).flatMap((r) => r.cells.map((c) => c.value)));
  const short = after.filter((x) => x.value < 0).map((x) => x.month);
  const worst = before.reduce((a, b) => (b.value < a.value ? b : a));
  const peak = required.reduce((a, b) => (b.value > a.value ? b : a));
  const orgShort = short.length > 0 && sum(STATIONS.flatMap((x) => ps.map((p) => C.afterPlan(id, x, p, short[0]) - C.derive(x, p, short[0]).required))) < 0;
  const out: T.StationPlan = {
    stationCode: s, months,
    kpis: { peakRequired: { value: peak.value, month: peak.month }, worstGapNoAction: { value: worst.value, month: worst.month }, monthsShortAfterPlan: { count: short.length, months: short }, plannedAdditions: { total: total("HIRE") + total("TYPE_COURSE"), hire: total("HIRE"), typeCourse: total("TYPE_COURSE") } },
    rows: { required, knownChange: known, availableNoAction: avail, gapBeforeAction: before, gapAfterPlan: after },
    lineRows: rowsL,
    totals: { requiredMax: peak.value, knownChangeNet: sum(known.map((x) => x.value)), availableEnd: avail[avail.length - 1].value, gapWorst: worst.value, hire: total("HIRE"), typeCourse: total("TYPE_COURSE"), rotateInPersonMonths: total("ROTATE_IN"), rotateOutPersonMonths: -total("ROTATE_OUT"), transferNet: total("TRANSFER"), monthsShortAfterPlan: short.length },
    shortageReason: !short.length ? null : orgShort ? "ORG_WIDE_SHORTAGE" : "STATION_ONLY",
  };
  return mockOk(out);
});

const lineOut = (l: C.MLine, month?: string): T.PlanLine => {
  const locked = l.status === "LOCKED";
  const canEdit = C.isEditable(l.planId) && !locked && l.kind !== "TRANSFER";
  return { ...l, locked, canEdit, canName: canEdit && l.assignees.length < l.quantity, dependencies: l.kind === "TYPE_COURSE" ? [{ code: "COMPANY_AUTH_REQUIRED" }] : [], ...(month && l.startMonth < month && l.kind !== "ROTATE" ? { relation: "RELATED_PRIOR_MONTH" as const } : {}) };
};
mockRoute("GET", "/roster/manpower-plans/:id/cells", ({ params, query }) => {
  const id = Number(params.id);
  const { stationCode, month } = query;
  const position = query.position as T.Position;
  const here = linesAt(id, stationCode, position).filter((l) => (l.kind === "ROTATE" ? l.startMonth <= month && (l.endMonth ?? month) >= month : l.startMonth === month || l.startMonth === addMonth(month, -1)));
  return mockOk({ stationCode, position, month, figure: figure(id, stationCode, position, month), lines: here.map((l) => lineOut(l, month)), canAdd: C.isEditable(id), canNote: true });
});

const check = (items: CheckItem[]): CheckResult => ({ outcome: items.some((i) => i.severity === "BLOCK") ? "BLOCK" : items.some((i) => i.severity === "WARN") ? "WARN" : "PASS", ruleSetVersion: "MOCK-2026.12-v1", checkedAt: nowIso(), items });
const item = (ruleCode: string, severity: "WARN" | "BLOCK", params: Record<string, unknown> = {}): CheckItem => ({ gate: null, ruleCode, severity, params, canOverrideWithReason: severity === "WARN" });
function checkLine(l: C.MLine, lineId?: number): CheckResult {
  const items: CheckItem[] = [];
  if (l.kind === "ROTATE") {
    if (l.fromStationCode === l.toStationCode) return check([item("SAME_STATION", "BLOCK")]);
    const months = monthsOf(l.startMonth, l.endMonth ?? l.startMonth);
    const list = [...C.lines.filter((x) => x.lineId !== lineId), l];
    const bad = months.find((m) => C.afterPlan(l.planId, l.fromStationCode!, l.position, m, list) < C.derive(l.fromStationCode!, l.position, m).required);
    if (bad) items.push(item("ROTATE_SOURCE_SHORT", "WARN", { station: l.fromStationCode, month: bad }));
    if (months.length > 3) items.push(item("ROTATE_CONTINUOUS_TOO_LONG", "WARN", { max: 3 }));
  } else if (l.startMonth <= addMonth(NOW, 2)) items.push(item("LEAD_TIME_PASSED", "WARN"));
  const staffId = l.assignees[0]?.staffId;
  if (staffId && lines.some((x) => x.planId === l.planId && x.lineId !== lineId && x.assignees.some((a) => a.staffId === staffId) && x.startMonth <= (l.endMonth ?? l.startMonth) && (x.endMonth ?? x.startMonth) >= l.startMonth)) items.push(item("STAFF_DOUBLE_PLANNED", "WARN"));
  return check(items);
}
const person = (staffId: number): T.Assignee => {
  const s = staffById(staffId)!;
  return { assigneeId: C.nextId(), staffId, name: s.nameEn, employeeNo: s.employeeNo };
};
function writeLine(planId: number, body: T.LineWrite, old?: C.MLine) {
  if (!C.isEditable(planId)) return mockError(409, "PLAN_VERSION_NOT_EDITABLE", "This version cannot be changed");
  if (old?.status === "LOCKED") return mockError(409, "PLAN_LINE_LOCKED", "Locked by an HR order");
  if (old && body.rowVersion !== old.rowVersion) return C.conflict();
  const rotate = body.kind === "ROTATE";
  if (!["HIRE", "TYPE_COURSE", "ROTATE"].includes(body.kind)) return C.invalid("kind");
  if (!(body.quantity >= 1) || (rotate ? !body.startDate || !body.endDate || body.endDate < body.startDate || !body.fromStationCode || !body.toStationCode : !body.startMonth || !body.stationCode)) return C.invalid("line");
  const base: C.MLine = old ?? { lineId: 0, planId, stationCode: "", position: body.position, kind: body.kind, quantity: 1, startMonth: "", status: "PLANNED", assignees: [], notes: [], rowVersion: 0 };
  const next: C.MLine = {
    ...base, quantity: body.quantity, stationCode: rotate ? body.toStationCode! : body.stationCode!, startMonth: rotate ? body.startDate!.slice(0, 7) : body.startMonth!, endMonth: rotate ? body.endDate!.slice(0, 7) : null,
    startDate: body.startDate ?? null, endDate: body.endDate ?? null, fromStationCode: body.fromStationCode ?? null, toStationCode: body.toStationCode ?? null, aircraftTypeCode: body.aircraftTypeCode ?? null, licenseCategory: body.licenseCategory ?? null,
    assignees: body.staffId && !base.assignees.some((a) => a.staffId === body.staffId) ? [person(body.staffId)] : base.assignees, rowVersion: base.rowVersion + 1,
  };
  const checkResult = checkLine(next, old?.lineId);
  const list = [...lines.filter((l) => l !== old), next];
  const cells = (rotate ? [body.toStationCode!, body.fromStationCode!] : [body.stationCode!]).map((s) => {
    const m = next.startMonth;
    const required = C.derive(s, next.position, m).required;
    const available = C.afterPlan(planId, s, next.position, m, list);
    return { stationCode: s, position: next.position, month: m, available, required, gap: available - required, status: C.statusOf(available - required), hasNamedNotes: false };
  });
  if (!body.dryRun) {
    if (checkResult.outcome === "BLOCK") return mockError(422, "RULE_BLOCKED", "Blocked", checkResult);
    if (checkResult.items.some((i) => i.severity === "WARN" && !body.overrideReasons?.some((r) => r.ruleCode === i.ruleCode && r.reasonCode))) return mockError(422, "OVERRIDE_REASON_REQUIRED", "A reason is needed", checkResult);
    if (old) Object.assign(old, next);
    else lines.push(Object.assign(next, { lineId: C.nextId() }));
    if (body.suggestionId) used.add(body.suggestionId);
  }
  const out: T.LineResult = { line: lineOut(next), figuresAffected: cells, checkResult };
  return mockOk(out);
}
const findLine = (p: Record<string, string>) => lines.find((l) => l.planId === Number(p.id) && l.lineId === Number(p.lineId));
mockRoute("POST", "/roster/manpower-plans/:id/lines", ({ params, body }) => (planById(params.id) ? writeLine(Number(params.id), body) : notFound()));
mockRoute("PUT", "/roster/manpower-plans/:id/lines/:lineId", ({ params, body }) => {
  const l = findLine(params);
  return l ? writeLine(Number(params.id), body, l) : notFound();
});
const guard = (l: C.MLine | undefined) => (!l ? notFound() : !C.isEditable(l.planId) ? mockError(409, "PLAN_VERSION_NOT_EDITABLE", "Not editable") : l.status === "LOCKED" ? mockError(409, "PLAN_LINE_LOCKED", "Locked") : null);
mockRoute("DELETE", "/roster/manpower-plans/:id/lines/:lineId", ({ params }) => {
  const l = findLine(params);
  const bad = guard(l);
  if (bad) return bad;
  lines.splice(lines.indexOf(l!), 1);
  return mockOk(null);
});
mockRoute("POST", "/roster/manpower-plans/:id/lines/:lineId/assignees", ({ params, body }) => {
  const l = findLine(params);
  const bad = guard(l);
  if (bad) return bad;
  if ((!body.staffId && !body.candidateName?.trim()) || l!.assignees.length >= l!.quantity || (body.staffId && !staffById(body.staffId))) return C.invalid("person");
  const a: T.Assignee = { ...(body.staffId ? person(body.staffId) : { assigneeId: C.nextId(), name: body.candidateName }), expectedStartDate: body.expectedStartDate, detail: body.detail };
  l!.assignees.push(a);
  return mockOk(a);
});
mockRoute("DELETE", "/roster/manpower-plans/:id/lines/:lineId/assignees/:aid", ({ params }) => {
  const l = findLine(params);
  const bad = guard(l);
  if (bad) return bad;
  l!.assignees = l!.assignees.filter((a) => a.assigneeId !== Number(params.aid));
  return mockOk(null);
});
mockRoute("POST", "/roster/manpower-plans/:id/lines/:lineId/notes", ({ params, body }) => {
  const l = findLine(params);
  if (!l) return notFound();
  if (!body.text?.trim()) return C.invalid("text");
  l.notes.push({ noteId: C.nextId(), text: body.text, authorName: C.ME, isMine: true, createdAt: nowIso() });
  return mockOk(null);
});
mockRoute("DELETE", "/roster/manpower-plans/:id/lines/:lineId/notes/:noteId", ({ params }) => {
  const l = findLine(params);
  if (!l) return notFound();
  if (!l.notes.some((n) => n.noteId === Number(params.noteId) && n.isMine)) return mockError(403, "FORBIDDEN", "Not yours");
  l.notes = l.notes.filter((n) => n.noteId !== Number(params.noteId));
  return mockOk(null);
});
mockRoute("GET", "/roster/manpower-plans/:id/stations/:code/lead-times", ({ params }) => {
  const months = (name: string) => {
    const key = `LEAD_TIME.${name}`;
    const v = C.values.find((x) => x.group === "LEAD_TIME" && x.key === key)!;
    return v.unit === "WEEKS" ? { key, weeks: Number(v.value), owner: v.ownerRole } : { key, months: Number(v.value), owner: v.ownerRole };
  };
  const out = lines.filter((l) => l.planId === Number(params.id) && l.stationCode === params.code && (l.kind === "HIRE" || l.kind === "TYPE_COURSE")).sort((a, b) => a.startMonth.localeCompare(b.startMonth)).map((l): T.LeadTimeItem => {
    const steps = (l.kind === "HIRE" ? [l.position === "CS" ? "RECRUIT_CS" : "RECRUIT_MECH", "ORIENTATION", "OJT"] : ["TYPE_COURSE", "OJT", "COMPANY_AUTH"]).map(months);
    const totalMonths = Math.round(sum(steps.map((s) => ("months" in s ? s.months! : s.weeks! / 4.3))) * 10) / 10;
    const mustStartBy = addMonth(l.startMonth, -Math.ceil(totalMonths));
    return { lineId: l.lineId, action: l.kind as "HIRE", quantity: l.quantity, position: l.position, steps, totalMonths, readyMonth: l.startMonth, mustStartBy, alert: mustStartBy < NOW ? "OVERDUE" : mustStartBy <= addMonth(NOW, 1) ? "DUE_SOON" : "NONE" };
  });
  return mockOk(out);
});
const used = new Set<string>();
const dismissed = new Set<string>();
mockRoute("GET", "/roster/manpower-plans/:id/stations/:code/rotate-suggestions", ({ params, query }) => {
  const id = Number(params.id);
  const p = query.position as T.Position;
  const s = params.code;
  const out: T.RotateSuggestion[] = [];
  const months = monthsOf(query.from, query.to);
  for (const m of months.filter((x) => figure(id, s, p, x).gap < 0)) {
    const source = STATIONS.find((x) => x !== s && figure(id, x, p, m).gap >= 1);
    const key = `s-${m}-${source ?? "NONE"}-${s}-${p}`;
    if (dismissed.has(key)) continue;
    if (!source) {
      const none = out.find((x) => x.status === "NOT_POSSIBLE");
      if (none) none.months.push(m);
      else out.push({ suggestionId: key, months: [m], status: "NOT_POSSIBLE", reasonCodes: [{ code: "ORG_WIDE_SHORTAGE" }] });
    } else out.push({ suggestionId: key, fromStationCode: source, months: [m], quantity: 1, status: used.has(key) ? "IN_PLAN" : "NEW", reasonCodes: [{ code: "SOURCE_LOW_SEASON_SURPLUS", params: { surplus: figure(id, source, p, m).gap } }, { code: "HAS_TYPE_AND_CUSTOMER_AUTH" }] });
  }
  return mockOk(out.slice(0, 6));
});
mockRoute("POST", "/roster/manpower-plans/:id/rotate-suggestions/:sid/dismiss", ({ params }) => (dismissed.add(params.sid), mockOk(null)));
mockRoute("GET", "/roster/manpower-plans/:id/export", ({ params }) => mockOk({ fileUrl: "#", fileName: `manpower_plan_${planById(params.id)?.planYear}.xlsx` }));

// ── Permanent transfers ────────────────────────────────────

interface MTransfer extends Omit<T.StaffTransfer, "allowedActions" | "approveAs" | "impact" | "readiness" | "locked"> {
  createdBy: string;
}
const transfers: MTransfer[] = [];
const pendingApprovals = (): T.StaffTransfer["approvals"] => [{ role: "LM_MANAGER", decision: "PENDING" }, { role: "HR", decision: "PENDING" }];
function newTransfer(b: T.TransferWrite, transferId: number, createdBy = C.ME): MTransfer {
  const s = staffById(b.staffId)!;
  return { transferId, staffId: s.staffId, employeeNo: s.employeeNo, name: s.nameEn, position: s.position, licenseSummary: [...s.licenseCategories, s.typeRatings[0]].filter(Boolean).join(" · "), fromStationCode: s.stationCode, toStationCode: b.toStationCode, effectiveDate: b.effectiveDate, planId: b.planId, status: "PLANNED", approvals: pendingApprovals(), reasonText: b.reasonText, createdBy, rowVersion: 1 };
}
const LINE_STATUS: Record<T.TransferStatus, T.PlanLine["status"]> = { PLANNED: "PLANNED", PENDING_APPROVAL: "PENDING_APPROVAL", APPROVED: "CONFIRMED", HR_ORDERED: "LOCKED", EFFECTIVE: "LOCKED", REJECTED: "CANCELLED", CANCELLED: "CANCELLED" };
/** Every open version of the plan shows the transfer */
function syncLine(x: MTransfer) {
  const mine = lines.filter((l) => l.transferId === x.transferId);
  if (!mine.length) mine.push(C.addLine({ planId: x.planId, stationCode: x.toStationCode, position: x.position, kind: "TRANSFER", startMonth: "", transferId: x.transferId, assignees: [person(x.staffId)] }));
  for (const l of mine) Object.assign(l, { stationCode: x.toStationCode, fromStationCode: x.fromStationCode, toStationCode: x.toStationCode, startMonth: x.effectiveDate.slice(0, 7), startDate: x.effectiveDate, status: x.status === "REJECTED" ? "PLANNED" : LINE_STATUS[x.status] });
}
const transferOut = ({ createdBy, ...x }: MTransfer): T.StaffTransfer => {
  const month = x.effectiveDate.slice(0, 7);
  const others = lines.filter((l) => !(l.transferId && l.transferId === x.transferId));
  const impact = [x.fromStationCode, x.toStationCode].map((s, i) => {
    const gapBefore = C.afterPlan(x.planId, s, x.position, month, others) - C.derive(s, x.position, month).required;
    return { stationCode: s, position: x.position, month, gapBefore, gapAfter: gapBefore + (i ? 1 : -1) };
  });
  const mine = createdBy === C.ME;
  const approveAs = x.status === "PENDING_APPROVAL" && !mine && !x.approvals.some((a) => a.byName === C.ME) ? x.approvals.filter((a) => a.decision === "PENDING").map((a) => a.role) : [];
  const A: Record<T.TransferStatus, T.TransferAction[]> = { PLANNED: ["EDIT", "SUBMIT", "CANCEL"], PENDING_APPROVAL: [...(approveAs.length ? (["APPROVE", "REJECT"] as const) : []), "CANCEL"], APPROVED: ["HR_ORDER", "CANCEL"], HR_ORDERED: ["REVOKE_ORDER"], EFFECTIVE: [], REJECTED: ["EDIT", "SUBMIT", "CANCEL"], CANCELLED: [] };
  return { ...x, impact, approveAs, allowedActions: A[x.status], locked: x.status === "HR_ORDERED" || x.status === "EFFECTIVE", readiness: check([item("STATION_AUTH_MISSING", "WARN", { station: x.toStationCode })]) };
};
const seedT = (n: number, pos: T.Position, date: string, status: T.TransferStatus, by: string, approvals?: T.StaffTransfer["approvals"]) => {
  const s = staffOf("BKK").filter((x) => x.position === pos)[n];
  const x = { ...newTransfer({ staffId: s.staffId, toStationCode: "HKT", effectiveDate: date, planId: 32, reasonText: "HKT needs a permanent B1 for B737" }, 44 + transfers.length, by), status, ...(approvals ? { approvals } : {}) };
  transfers.push(x);
  syncLine(x);
};
seedT(5, "CS", "2027-03-01", "PENDING_APPROVAL", C.OTHER);
seedT(6, "MECH", "2027-04-01", "APPROVED", C.ME, [{ role: "LM_MANAGER", decision: "APPROVED", byName: C.OTHER, at: "2026-11-20T03:00:00Z" }, { role: "HR", decision: "APPROVED", byName: "Nattaya K.", at: "2026-11-21T03:00:00Z" }]);

const badTransfer = (b: T.TransferWrite) => (!staffById(b.staffId) ? "staffId" : !STATIONS.includes(b.toStationCode) || staffById(b.staffId)!.stationCode === b.toStationCode ? "toStationCode" : !b.effectiveDate || b.effectiveDate < addDays(nowIso().slice(0, 10), 1) ? "effectiveDate" : null);
mockRoute("GET", "/roster/staff-transfers/:id", ({ params }) => {
  const x = transfers.find((t) => t.transferId === Number(params.id));
  return x ? mockOk(transferOut(x)) : notFound();
});
mockRoute("POST", "/roster/staff-transfers", ({ body }) => {
  const field = badTransfer(body);
  if (field) return C.invalid(field);
  if (!C.isEditable(body.planId)) return mockError(409, "PLAN_VERSION_NOT_EDITABLE", "Not editable");
  const x = newTransfer(body, C.nextId());
  if (!body.dryRun) {
    transfers.push(x);
    syncLine(x);
  }
  return mockOk(transferOut(x));
});
mockRoute("PUT", "/roster/staff-transfers/:id", ({ params, body }) => {
  const x = transfers.find((t) => t.transferId === Number(params.id));
  if (!x) return notFound();
  if (!["PLANNED", "REJECTED"].includes(x.status)) return mockError(409, "TRANSFER_LOCKED", "Locked");
  const field = badTransfer(body);
  if (field) return C.invalid(field);
  const next = { ...x, toStationCode: body.toStationCode, effectiveDate: body.effectiveDate, reasonText: body.reasonText };
  if (body.dryRun) return mockOk(transferOut(next));
  if (body.rowVersion !== x.rowVersion) return C.conflict();
  Object.assign(x, next, { rowVersion: x.rowVersion + 1 });
  syncLine(x);
  return mockOk(transferOut(x));
});
mockRoute("POST", "/roster/staff-transfers/:id/:action", ({ params, body }) => {
  const x = transfers.find((t) => t.transferId === Number(params.id));
  if (!x) return notFound();
  if (body.rowVersion !== x.rowVersion) return C.conflict();
  const act = params.action;
  const from: Record<string, T.TransferStatus[]> = { submit: ["PLANNED", "REJECTED"], cancel: ["PLANNED", "REJECTED", "PENDING_APPROVAL", "APPROVED"], approve: ["PENDING_APPROVAL"], reject: ["PENDING_APPROVAL"], "hr-order": ["APPROVED"], "revoke-order": ["HR_ORDERED"] };
  if (!from[act]) return notFound();
  if (!from[act].includes(x.status)) return x.status === "HR_ORDERED" ? mockError(409, "TRANSFER_LOCKED", "Locked") : C.wrongState();
  if (act === "submit") Object.assign(x, { status: "PENDING_APPROVAL", approvals: pendingApprovals(), createdBy: C.ME });
  else if (act === "cancel") x.status = "CANCELLED";
  else if (act === "approve" || act === "reject") {
    if (x.createdBy === C.ME || x.approvals.some((a) => a.byName === C.ME)) return C.selfApproval();
    const a = x.approvals.find((y) => y.role === body.role && y.decision === "PENDING");
    if (!a) return C.invalid("role");
    if (act === "reject" && !body.comment?.trim()) return C.invalid("comment");
    Object.assign(a, { decision: act === "approve" ? "APPROVED" : "REJECTED", byName: C.ME, at: nowIso(), reason: body.comment });
    if (act === "reject") x.status = "REJECTED";
    else if (x.approvals.every((y) => y.decision === "APPROVED")) x.status = "APPROVED";
  } else if (act === "hr-order") {
    if (!body.orderNo?.trim() || !body.orderDate || !body.effectiveDate) return C.invalid("order");
    Object.assign(x, { status: "HR_ORDERED", effectiveDate: body.effectiveDate, hrOrder: { orderNo: body.orderNo, orderDate: body.orderDate, effectiveDate: body.effectiveDate } });
  } else {
    if (!body.reason?.code) return C.invalid("reason");
    Object.assign(x, { status: "APPROVED", hrOrder: null });
  }
  x.rowVersion++;
  syncLine(x);
  return mockOk(transferOut(x));
});
