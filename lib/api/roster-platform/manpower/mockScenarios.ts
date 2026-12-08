// Mock: what-if scenarios (endpoints 23–34)
import { mockError, mockOk, mockRoute } from "../common/mockServer";
import { nowIso } from "../flight-roster/mockData";
import * as C from "./mockCore";
import type * as T from "./types";

const { addMonth, notFound } = C;

interface MScenario extends Omit<T.Scenario, "allowedActions"> {
  proposedByMe?: boolean;
  evalUntil?: number;
}
const D: T.OptionShift = { code: "D", type: "DAY", segments: [{ start: "08:00", end: "20:00" }] };
const N: T.OptionShift = { code: "N", type: "NIGHT", segments: [{ start: "20:00", end: "08:00" }] };
const LATE: T.OptionShift = { code: "D", type: "DAY", segments: [{ start: "12:00", end: "00:00" }] };
const SPLIT: T.OptionShift = { code: "S", type: "SPLIT", segments: [{ start: "13:00", end: "16:00" }, { start: "19:00", end: "01:00" }] };
const opt = (label: string, title: string, kind: T.OptionKind, shifts: T.OptionShift[], cs = 0, mech = 0): T.ScenarioOption => ({ optionId: C.nextId(), label, title, kind, shifts, extraHeadcount: { cs, mech } });
const seed = () => [opt("A", "Keep one shift, use OT", "KEEP_PLUS_OT", [D]), opt("B", "Two shifts", "SHIFT_PATTERN", [D, N], 2, 1), opt("C", "Start the shift later", "SHIFT_TIME_CHANGE", [LATE]), opt("D", "Day shift and split shift", "SPLIT_SHIFT", [D, SPLIT], 1, 0)];

// 1 = an aircraft is on the ground that hour; 2 of them are the new flights
const GROUND = [1, 0, 0, 0, 0, 0, 0, 1, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1, 1, 2, 2, 1];
const NEW_HOURS = [21, 22, 23, 0];
const min = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const covers = (shifts: T.OptionShift[], h: number) => shifts.some((s) => s.segments.some(({ start, end }) => (min(end) > min(start) ? h * 60 >= min(start) && h * 60 < min(end) : h * 60 >= min(start) || h * 60 < min(end))));

function evaluate(x: MScenario) {
  const s = x.stationCodes[0];
  const base = { cs: C.derive(s, "CS", x.periodFrom).required, mech: C.derive(s, "MECH", x.periodFrom).required };
  const busy = GROUND.map((n, h) => ({ h, n })).filter((g) => g.n);
  for (const o of x.options) {
    const shifts = o.kind === "COMBINED" ? (x.options.find((y) => y.optionId === o.phases?.[o.phases.length - 1]?.optionId)?.shifts ?? [D]) : o.shifts;
    const out = busy.filter((g) => !covers(shifts, g.h)).length;
    const extra = o.extraHeadcount;
    const hire = extra.cs + extra.mech > 0;
    const gap = shifts.find((y) => y.segments.length > 1)?.segments;
    o.result = {
      required: { cs: base.cs + extra.cs, mech: base.mech + extra.mech }, deltaFromCurrent: { ...extra, total: extra.cs + extra.mech }, flightsOutsideShiftPerWeek: out, otHoursPerMonth: out * 7,
      fatigueNearMissPerMonth: out > 3 ? 3 : 0, fatigueOutcome: out > 3 ? "WARN" : "PASS", coveragePct: Math.round((1 - out / busy.length) * 100), ...(gap ? { splitShiftGapMin: min(gap[1].start) - min(gap[0].end) } : {}),
      earliestStart: hire ? addMonth(x.periodFrom, 3) : x.periodFrom, insightCodes: out > 3 ? [{ code: "HIGH_OT_IF_LONG_TERM" }] : hire ? [{ code: "NEEDS_HIRING" }] : [],
    };
  }
  const best = [...x.options].sort((a, b) => Number(b.result!.fatigueOutcome === "PASS") - Number(a.result!.fatigueOutcome === "PASS") || b.result!.coveragePct - a.result!.coveragePct || a.result!.deltaFromCurrent.total - b.result!.deltaFromCurrent.total)[0];
  x.recommendedOptionId = best?.optionId ?? null;
  x.evaluation = { status: "DONE", evaluatedAt: nowIso() };
}
const list: MScenario[] = [];
const add = (p: Partial<MScenario> & Pick<MScenario, "title" | "stationCodes" | "periodFrom" | "trigger">): MScenario => {
  const x: MScenario = { scenarioId: 7 + list.length, options: [], recommendedOptionId: null, evaluation: { status: "NONE" }, decision: null, status: "SAVED", rowVersion: 1, ...p };
  list.push(x);
  return x;
};
const night = { kind: "DEMAND_CHANGE" as const, demandDelta: { flightsPerWeek: 6, timeWindow: { from: "20:00", to: "06:00" } }, sourceText: "Commercial forecast" };
evaluate(add({ title: "More night flights at HDY", stationCodes: ["HDY"], periodFrom: "2027-07", trigger: night, options: seed() }));
const pending = add({ title: "New customer at BKK", stationCodes: ["BKK"], periodFrom: "2027-03", trigger: { kind: "NEW_CUSTOMER", demandDelta: { flightsPerWeek: 14 }, sourceText: "Contract with XEA" }, options: seed(), status: "PENDING_APPROVAL" });
evaluate(pending);
pending.decision = { optionId: pending.options[0].optionId, followsRecommendation: false, reason: { code: "AWAITING_SCHEDULE", text: "Commercial confirms the schedule in February" }, proposerName: C.OTHER, approverRole: "LM_MANAGER", reviewConditions: [{ metric: "OT_HOURS_PER_MONTH", stationCode: "BKK", operator: "GT", threshold: 35 }], reviewDate: "2027-06-01" };
const due = add({ title: "One shift at KBV", stationCodes: ["KBV"], periodFrom: "2026-10", trigger: { kind: "SHIFT_PATTERN" }, options: seed(), status: "REVIEW_DUE", appliedToPlanVersion: 1 });
evaluate(due);
due.decision = { optionId: due.options[0].optionId, followsRecommendation: false, reason: { code: "BUDGET" }, proposerName: C.ME, approverRole: "LM_MANAGER", approverName: C.OTHER, reviewConditions: [{ metric: "OT_HOURS_PER_MONTH", stationCode: "KBV", operator: "GT", threshold: 35, lastValue: 38, triggeredAt: "2026-12-02T01:00:00Z" }], reviewDate: null };

const EDITABLE: T.ScenarioStatus[] = ["DRAFT", "SAVED", "REJECTED", "REVIEW_DUE"];
const out = ({ proposedByMe, evalUntil: _e, ...x }: MScenario): T.Scenario => {
  const a: T.ScenarioAction[] = ["EXPORT"];
  if (EDITABLE.includes(x.status)) a.push("EDIT", "EVALUATE", "DECIDE");
  if (x.status === "PENDING_APPROVAL" && !proposedByMe) a.push("APPROVE", "REJECT");
  if (x.status === "APPROVED") a.push("APPLY");
  if (x.status === "DRAFT" || x.status === "SAVED") a.push("DELETE");
  else if (x.status !== "APPLIED") a.push("ARCHIVE");
  return { ...x, allowedActions: a };
};
const find = (id: string) => {
  const x = list.find((s) => s.scenarioId === Number(id) && s.status !== "ARCHIVED");
  if (x?.evalUntil && Date.now() > x.evalUntil) {
    x.evalUntil = undefined;
    evaluate(x);
  }
  return x;
};
const touched = (x: MScenario) => {
  for (const o of x.options) delete o.result;
  Object.assign(x, { evaluation: { status: "NONE" }, recommendedOptionId: null, rowVersion: x.rowVersion + 1 });
  return mockOk(out(x));
};
const badScenario = (b: T.ScenarioWrite) => (!b.title?.trim() ? "title" : !b.stationCodes?.length || !b.stationCodes.every((s) => C.STATIONS.includes(s)) ? "stationCodes" : !b.periodFrom ? "periodFrom" : null);
const base = "/roster/manpower-scenarios";
mockRoute("POST", `${base}/search`, ({ body }) => mockOk(list.filter((x) => x.status !== "ARCHIVED" && (!body.stationCodes.length || x.stationCodes.some((s) => body.stationCodes.includes(s)))).map(out)));
mockRoute("GET", `${base}/:id`, ({ params }) => {
  const x = find(params.id);
  return x ? mockOk(out(x)) : notFound();
});
mockRoute("POST", base, ({ body }) => {
  const field = badScenario(body);
  if (field) return C.invalid(field);
  return mockOk(out(add({ title: body.title, stationCodes: body.stationCodes, periodFrom: body.periodFrom, periodTo: body.periodTo, trigger: body.trigger, options: body.seedOptions ? seed() : [], status: "SAVED" })));
});
mockRoute("PUT", `${base}/:id`, ({ params, body }) => {
  const x = find(params.id);
  if (!x) return notFound();
  if (!EDITABLE.includes(x.status)) return C.wrongState();
  if (body.rowVersion !== x.rowVersion) return C.conflict();
  const field = badScenario(body);
  if (field) return C.invalid(field);
  Object.assign(x, { title: body.title, stationCodes: body.stationCodes, periodFrom: body.periodFrom, periodTo: body.periodTo, trigger: body.trigger });
  return touched(x);
});
mockRoute("DELETE", `${base}/:id`, ({ params }) => {
  const x = find(params.id);
  if (!x) return notFound();
  if (x.status !== "DRAFT" && x.status !== "SAVED") return C.wrongState();
  x.status = "ARCHIVED";
  return mockOk(null);
});
mockRoute("POST", `${base}/:id/archive`, ({ params }) => {
  const x = find(params.id);
  if (!x) return notFound();
  if (x.status === "APPLIED") return C.wrongState();
  x.status = "ARCHIVED";
  return mockOk(null);
});
const badOption = (o: T.OptionWrite) => !o.title?.trim() || (o.kind === "COMBINED" ? !o.phases?.length : !o.shifts?.length || o.shifts.some((s) => !s.segments.length || s.segments.some((g) => !g.start || !g.end || g.start === g.end)));
mockRoute("POST", `${base}/:id/options`, ({ params, body }) => {
  const x = find(params.id);
  if (!x) return notFound();
  if (!EDITABLE.includes(x.status)) return C.wrongState();
  if (x.options.length >= 4) return mockError(422, "SCENARIO_OPTION_LIMIT", "At most 4 options");
  if (badOption(body)) return C.invalid("option");
  x.options.push({ ...body, optionId: C.nextId(), label: "" });
  x.options.forEach((o, i) => (o.label = "ABCD"[i]));
  return touched(x);
});
mockRoute("PUT", `${base}/:id/options/:oid`, ({ params, body }) => {
  const x = find(params.id);
  const o = x?.options.find((y) => y.optionId === Number(params.oid));
  if (!x || !o) return notFound();
  if (!EDITABLE.includes(x.status)) return C.wrongState();
  if (badOption(body)) return C.invalid("option");
  Object.assign(o, body);
  return touched(x);
});
mockRoute("DELETE", `${base}/:id/options/:oid`, ({ params }) => {
  const x = find(params.id);
  if (!x) return notFound();
  if (!EDITABLE.includes(x.status)) return C.wrongState();
  const oid = Number(params.oid);
  if (x.options.some((o) => o.phases?.some((p) => p.optionId === oid))) return mockError(409, "IN_USE", "Used by a combined option");
  x.options = x.options.filter((o) => o.optionId !== oid);
  x.options.forEach((o, i) => (o.label = "ABCD"[i]));
  return touched(x);
});
mockRoute("POST", `${base}/:id/evaluate`, ({ params }) => {
  const x = find(params.id);
  if (!x) return notFound();
  if (!x.options.length) return C.invalid("options");
  Object.assign(x, { evaluation: { status: "RUNNING" }, evalUntil: Date.now() + 3000 });
  return mockOk({ jobId: `job_${x.scenarioId}` });
});
mockRoute("GET", `${base}/:id/timeline`, ({ params }) => {
  const x = find(params.id);
  if (!x) return notFound();
  const t: T.ScenarioTimeline = {
    groundAircraft: GROUND.map((count, hour) => ({ hour, count, newFlights: NEW_HOURS.includes(hour) ? Math.min(1, count) : 0 })),
    options: x.options.filter((o) => o.kind !== "COMBINED").map((o) => ({ optionId: o.optionId, label: o.label, bands: [...o.shifts.flatMap((s) => s.segments.map((g) => ({ ...g, kind: "SHIFT" as const, shiftCode: s.code }))), ...(o.kind === "KEEP_PLUS_OT" ? [{ start: "20:00", end: "01:00", kind: "OT_CALLOUT" as const }] : [])] })),
  };
  return mockOk(t);
});
mockRoute("POST", `${base}/:id/decide`, ({ params, body }) => {
  const x = find(params.id);
  if (!x) return notFound();
  if (body.rowVersion !== x.rowVersion) return C.conflict();
  if (!EDITABLE.includes(x.status)) return C.wrongState();
  if (x.evaluation.status !== "DONE") return mockError(409, "SCENARIO_NOT_EVALUATED", "Evaluate first");
  const follows = body.optionId === x.recommendedOptionId;
  if (!follows && !body.reason?.code) return mockError(422, "DECISION_REASON_REQUIRED", "A reason is needed");
  if (!body.reviewConditions.length && !body.reviewDate) return C.invalid("review");
  x.decision = { optionId: body.optionId, followsRecommendation: follows, reason: body.reason, proposerName: C.ME, approverRole: "LM_MANAGER", reviewConditions: body.reviewConditions, reviewDate: body.reviewDate };
  Object.assign(x, { status: "PENDING_APPROVAL", proposedByMe: true, rowVersion: x.rowVersion + 1 });
  return mockOk(out(x));
});
for (const action of ["approve", "reject"])
  mockRoute("POST", `${base}/:id/${action}`, ({ params, body }) => {
    const x = find(params.id);
    if (!x?.decision) return notFound();
    if (body.rowVersion !== x.rowVersion) return C.conflict();
    if (x.status !== "PENDING_APPROVAL") return C.wrongState();
    if (x.proposedByMe) return C.selfApproval();
    if (action === "reject" && !body.comment?.trim()) return C.invalid("comment");
    Object.assign(x, { status: action === "approve" ? "APPROVED" : "REJECTED", rowVersion: x.rowVersion + 1 });
    Object.assign(x.decision, action === "approve" ? { approverName: C.ME } : { rejectReason: body.comment });
    return mockOk(out(x));
  });
mockRoute("POST", `${base}/:id/apply`, ({ params, body }) => {
  const x = find(params.id);
  if (!x?.decision) return notFound();
  if (x.status !== "APPROVED") return C.wrongState();
  if (body.rowVersion !== x.rowVersion) return C.conflict();
  const p = C.draftFor(body.targetPlanYear);
  const o = x.options.find((y) => y.optionId === x.decision!.optionId)!;
  for (const position of C.POSITIONS) {
    const quantity = position === "CS" ? o.extraHeadcount.cs : o.extraHeadcount.mech;
    if (quantity > 0) C.addLine({ planId: p.planId, stationCode: x.stationCodes[0], position, kind: "HIRE", quantity, startMonth: o.result?.earliestStart ?? x.periodFrom });
  }
  if ((o.result?.otHoursPerMonth ?? 0) > 20) for (let i = 0; i < 6; i++) C.riskTags.set(`${x.stationCodes[0]}|${addMonth(x.periodFrom, i)}`, ["HIGH_OT"]);
  Object.assign(x, { status: "APPLIED", appliedToPlanVersion: p.version, rowVersion: x.rowVersion + 1 });
  return mockOk({ planId: p.planId, planVersion: p.version });
});
mockRoute("GET", `${base}/:id/export`, () => mockOk({ fileUrl: "#", fileName: "scenario.xlsx" }));
