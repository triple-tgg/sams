// Mock: rules and weights (S-03–S-19)
import { mockError, mockOk, mockRoute } from "../common/mockServer";
import { canDo } from "@/lib/roster/access";
import { MOCK_ME, nowIso } from "../flight-roster/mockData";
import type * as T from "./types";

export const ME = { userId: MOCK_ME.user.userId, shortName: MOCK_ME.user.nameEn };
const OTHER = { userId: 502, shortName: "Siriporn P." };
export const conflict = () => mockError(409, "VERSION_CONFLICT", "Changed by someone else");
export const notFound = () => mockError(404, "NOT_FOUND", "Not found");
export const invalidState = () => mockError(409, "INVALID_STATE", "Not possible in this state");
export const invalid = (field: string) => mockError(400, "VALIDATION_FAILED", `Check ${field}`, { field });
let seq = 9000;
export const nextId = () => ++seq;

const p = (name: string, unit: T.ParamSpec["unit"], strictness: T.ParamSpec["strictness"] = "LOWER_IS_STRICTER", extra: Partial<T.ParamSpec> = {}): T.ParamSpec => ({ name, type: "INT", unit, strictness, required: true, ...extra });
const H: T.ParamSpec["strictness"] = "HIGHER_IS_STRICTER";
const basis = (...options: string[]) => p("basis", undefined, "NONE", { type: "ENUM", options });
const tpl = (code: string, paramsSchema: T.ParamSpec[], allowedActions: T.RuleAction[] = ["BLOCK", "WARN", "APPROVAL_REQUIRED"]): T.RuleTemplate => ({ code, kind: "HARD", paramsSchema, allowedActions, isAvailable: true });
const TEMPLATES: T.RuleTemplate[] = [
  tpl("MAX_SHIFT_HOURS", [p("maxMinutes", "MIN"), basis("DUTY", "NET")]),
  tpl("MAX_HOURS_ROLLING", [p("maxMinutes", "MIN"), p("windowDays", "DAY", "NONE"), basis("DUTY", "NET", "OT")]),
  tpl("MIN_REST", [p("minMinutes", "MIN", H)]),
  tpl("MAX_CONSECUTIVE", [p("max", "NIGHT")]),
  tpl("MIN_DAYS_OFF_PER_PERIOD", [p("minDaysOff", "DAY", H), p("minContinuousRestMin", "MIN", H), p("periodDays", "DAY", "NONE")]),
  tpl("MAX_CONTINUOUS_WORK_BEFORE_BREAK", [p("maxMinutes", "MIN")]),
  tpl("NO_TASK_AFTER_HOURS", [p("afterMinutes", "MIN")]),
  tpl("REQUIRE_QUALIFICATION_OR_MANNING", []),
  tpl("BLOCK_WHEN_STATUS", []),
  tpl("OVERLAP_LIMIT", [p("maxMinutes", "MIN")]),
  tpl("NORMAL_HOURS_OT_THRESHOLD", [p("dailyMin", "MIN"), p("weeklyMin", "MIN")], ["CALCULATE"]),
  { ...tpl("TIERED_BREAK", []), isAvailable: false },
];
export const SETS: T.RuleSet[] = [
  { ruleSetId: 1, code: "ORG", layer: "ORG", name: "Company (IFA)", status: "ACTIVE" },
  { ruleSetId: 2, code: "TH", layer: "COUNTRY", name: "Thailand", status: "ACTIVE" },
  { ruleSetId: 3, code: "JP", layer: "COUNTRY", name: "Japan", status: "DRAFT" },
];

interface M {
  versions: T.Rule[]; // newest first
}
const rules: M[] = [];
/** Number in the active rule of a set, or null */
export const mockRuleValue = (ruleSetId: number, code: string, param: string) => {
  const v = rules.find((m) => m.versions[0].ruleSetId === ruleSetId && m.versions[0].code === code)?.versions.find((x) => x.status === "ACTIVE")?.params[param];
  return typeof v === "number" ? v : null;
};
let ruleSeq = 0;
const add = (ruleSetId: number, code: string, template: string, params: T.Params, refs: [string, T.Params][], ownerRole: T.RuleOwner, extra: Partial<T.Rule> = {}) => {
  const r: T.Rule = { ruleId: 20 + ruleSeq++, code, name: code, template, kind: "HARD", params, action: "BLOCK", ruleSetId, sourceRef: refs[0][0], references: refs.map(([ref, q]) => ({ ref, params: q })), ownerRole, effectiveFrom: "2026-12-01", version: 1, status: "ACTIVE", isEnabled: true, approvedBy: OTHER, approvedAt: "2026-11-19T04:00:00Z", rowVersion: 1, ...extra };
  rules.push({ versions: [r] });
  return rules[rules.length - 1];
};
add(1, "MAX_SHIFT_LENGTH", "MAX_SHIFT_HOURS", { maxMinutes: 720, basis: "DUTY" }, [["IFA C.6.1", { maxMinutes: 720 }]], "HR");
add(1, "SHIFT_EXTENSION", "MAX_SHIFT_HOURS", { maxMinutes: 960, basis: "DUTY" }, [["IFA C.6.2", { maxMinutes: 960 }]], "HR", { action: "APPROVAL_REQUIRED" });
add(1, "DUTY_HOURS_7D", "MAX_HOURS_ROLLING", { maxMinutes: 4320, windowDays: 7, basis: "DUTY" }, [["IFA C.6.3", { maxMinutes: 4320 }]], "HR");
add(1, "CONTINUOUS_WORK", "MAX_CONTINUOUS_WORK_BEFORE_BREAK", { maxMinutes: 240 }, [["IFA C.6.4", { maxMinutes: 240 }]], "HR", { action: "WARN" });
add(1, "REST_BETWEEN_SHIFTS", "MIN_REST", { minMinutes: 540 }, [["IFA C.6.7", { minMinutes: 540 }], ["AMO 8", { minMinutes: 480 }]], "QA");
const nights = add(1, "CONSECUTIVE_NIGHTS_12H", "MAX_CONSECUTIVE", { max: 4 }, [["IFA C.6.6", { max: 4 }], ["AMO 7", { max: 7 }]], "QA");
nights.versions.unshift({ ...nights.versions[0], version: 2, status: "PENDING_APPROVAL", params: { max: 3 }, effectiveFrom: "2027-01-01", changeReason: "Fewer nights in a row on 12 h shifts", proposedBy: ME, approvedBy: null, approvedAt: null });
add(1, "CONSECUTIVE_NIGHTS_8H", "MAX_CONSECUTIVE", { max: 6 }, [["IFA C.6.6", { max: 6 }], ["AMO 7", { max: 7 }]], "QA");
add(1, "WEEKLY_DAY_OFF", "MIN_DAYS_OFF_PER_PERIOD", { minDaysOff: 1, minContinuousRestMin: 2880, periodDays: 7 }, [["IFA C.7", { minContinuousRestMin: 2880 }]], "HR");
add(1, "COMPLEX_TASK", "NO_TASK_AFTER_HOURS", { afterMinutes: 480 }, [["Human Factors", { afterMinutes: 480 }]], "QA", { pendingInterpretation: true });
add(1, "MANNING_MET", "REQUIRE_QUALIFICATION_OR_MANNING", {}, [["TCAR Part-145", {}], ["Customer contract", {}]], "PLANNING");
add(1, "THREE_LAYER_AUTH", "REQUIRE_QUALIFICATION_OR_MANNING", {}, [["TCAR 145.A.30(e)", {}]], "QA");
add(1, "UNAVAILABLE_STAFF", "BLOCK_WHEN_STATUS", {}, [["Policy", {}]], "PLANNING");
const overlap = add(1, "FLIGHT_OVERLAP", "OVERLAP_LIMIT", { maxMinutes: 15 }, [["Station policy", { maxMinutes: 20 }]], "PLANNING", { action: "APPROVAL_REQUIRED", pendingInterpretation: true });
overlap.versions.unshift({ ...overlap.versions[0], version: 2, status: "PENDING_APPROVAL", params: { maxMinutes: 10 }, effectiveFrom: "2027-01-01", changeReason: "Less overlap in high season", proposedBy: OTHER, approvedBy: null, approvedAt: null });
add(1, "HAZARDOUS_WORK", "MAX_SHIFT_HOURS", { maxMinutes: 420, basis: "NET" }, [["Ministerial regulation", { maxMinutes: 420 }]], "HR", { isEnabled: false, pendingInterpretation: true });
add(2, "NORMAL_HOURS", "NORMAL_HOURS_OT_THRESHOLD", { dailyMin: 480, weeklyMin: 2880 }, [["LPA s.23", { dailyMin: 480, weeklyMin: 2880 }]], "HR", { action: "CALCULATE" });
add(2, "OT_7D", "MAX_HOURS_ROLLING", { maxMinutes: 2160, windowDays: 7, basis: "OT" }, [["LPA s.24–26", { maxMinutes: 2160 }]], "HR");
add(2, "BREAK_IN_SHIFT", "MIN_REST", { minMinutes: 60 }, [["LPA s.27", { minMinutes: 60 }]], "HR", { action: "WARN" });
add(2, "BREAK_BEFORE_OT", "MIN_REST", { minMinutes: 20 }, [["LPA s.27", { minMinutes: 20 }]], "HR", { action: "WARN" });
add(3, "NORMAL_HOURS", "NORMAL_HOURS_OT_THRESHOLD", { dailyMin: 480, weeklyMin: 2400 }, [["LSA Art. 32", { dailyMin: 480, weeklyMin: 2400 }]], "HR", { action: "CALCULATE", status: "DRAFT", proposedBy: OTHER, approvedBy: null, effectiveFrom: "2027-04-01", pendingInterpretation: true });

const active = (m: M) => m.versions.find((v) => v.status === "ACTIVE") ?? m.versions[0];
const draft = (m: M) => m.versions.find((v) => ["DRAFT", "PENDING_APPROVAL", "REJECTED"].includes(v.status));
const find = (id: string) => rules.find((m) => m.versions[0].ruleId === Number(id));
const mine = (r?: T.Rule) => r?.proposedBy?.userId === ME.userId;
const canApprove = (r?: T.Rule) => !!r && r.status === "PENDING_APPROVAL" && !mine(r) && canDo(MOCK_ME, "RULE_APPROVE", null, r.ownerRole);
const item = (m: M): T.RuleItem => {
  const a = active(m);
  const d = draft(m);
  return { ...a, pendingDraft: d && d !== a ? d : null, canPropose: canDo(MOCK_ME, "RULE_PROPOSE") && (!d || (mine(d) && d.status !== "PENDING_APPROVAL")), canApprove: canApprove(d) };
};
const schemaOf = (code: string) => TEMPLATES.find((x) => x.code === code)?.paramsSchema ?? [];

function looser(r: Pick<T.Rule, "template" | "references">, params: T.Params): T.LooserThanSource | null {
  for (const s of schemaOf(r.template)) {
    if (s.strictness === "NONE") continue;
    const refs = r.references.filter((x) => typeof x.params[s.name] === "number").sort((a, b) => (Number(a.params[s.name]) - Number(b.params[s.name])) * (s.strictness === H ? -1 : 1));
    const value = Number(params[s.name]);
    const strict = refs[0] && Number(refs[0].params[s.name]);
    if (strict !== undefined && (s.strictness === H ? value < strict : value > strict)) return { param: s.name, value, strictestRef: refs[0].ref, strictestValue: strict };
  }
  return null;
}

// Registered first: later routes win, so /impact and /submit below keep their own handlers
mockRoute("POST", "/roster/rules/:id/:action", ({ params }) => {
  const m = find(params.id);
  const d = m && draft(m);
  if (!m || !["approve", "reject", "retire"].includes(params.action)) return notFound();
  if (params.action === "retire") {
    if (d) return invalidState();
    m.versions.unshift({ ...active(m), version: m.versions[0].version + 1, status: "PENDING_APPROVAL", isEnabled: false, changeReason: "Retire", proposedBy: ME, approvedBy: null, approvedAt: null });
    return mockOk(m.versions[0]);
  }
  if (!d || d.status !== "PENDING_APPROVAL") return invalidState();
  if (mine(d)) return mockError(403, "SELF_APPROVAL_NOT_ALLOWED", "You proposed this");
  if (!canApprove(d)) return mockError(403, "RULE_OWNER_ONLY", "Not your rule");
  if (params.action === "approve") {
    active(m).status = "RETIRED";
    Object.assign(d, { status: "ACTIVE", approvedBy: ME, approvedAt: nowIso(), rowVersion: d.rowVersion + 1 });
  } else d.status = "REJECTED";
  return mockOk(d);
});
mockRoute("GET", "/roster/rule-templates", () => mockOk(TEMPLATES));
mockRoute("POST", "/roster/rule-template-requests", () => mockOk({ templateRequestId: nextId(), status: "SUBMITTED" }));
mockRoute("GET", "/roster/rule-sets", () => mockOk(SETS));
mockRoute("POST", "/roster/rules/search", ({ body }) => mockOk(rules.filter((m) => body.ruleSetIds.includes(m.versions[0].ruleSetId) && active(m).status !== "RETIRED").map(item)));
mockRoute("GET", "/roster/rules/:id", ({ params }) => {
  const m = find(params.id);
  return m ? mockOk({ rule: active(m), versions: m.versions, usedByStations: m.versions[0].ruleSetId === 3 ? [] : ["BKK", "DMK", "HKT", "CNX", "HDY", "KBV", "CEI"] }) : notFound();
});
mockRoute("POST", "/roster/rules", ({ body }) => {
  if (!body.code || !body.changeReason) return invalid("code");
  if (rules.some((m) => m.versions[0].code === body.code && m.versions[0].ruleSetId === body.ruleSetId)) return invalid("code");
  const m = add(body.ruleSetId, body.code, body.template, body.params, body.references.map((x: T.Rule["references"][number]) => [x.ref, x.params]), body.ownerRole, { action: body.action, effectiveFrom: body.effectiveFrom, changeReason: body.changeReason, status: "DRAFT", proposedBy: ME, approvedBy: null, approvedAt: null, sourceRef: body.sourceRef });
  return mockOk(m.versions[0]);
});
mockRoute("PUT", "/roster/rules/:id", ({ params, body }) => {
  const m = find(params.id);
  if (!m) return notFound();
  const d = draft(m);
  if (d && (!mine(d) || d.status === "PENDING_APPROVAL")) return invalidState();
  const bad = looser(m.versions[0], body.params);
  if (bad) return mockError(422, "RULE_LOOSER_THAN_SOURCE", "Looser than the source", bad);
  if (body.dryRun) return mockOk(active(m));
  if (body.rowVersion !== active(m).rowVersion) return conflict();
  const next: T.Rule = { ...(d ?? { ...active(m), version: m.versions[0].version + 1 }), params: body.params, action: body.action, effectiveFrom: body.effectiveFrom, changeReason: body.changeReason, status: "DRAFT", proposedBy: ME, approvedBy: null, approvedAt: null };
  if (d) m.versions[m.versions.indexOf(d)] = next;
  else m.versions.unshift(next);
  return mockOk(next);
});
mockRoute("DELETE", "/roster/rules/:id/draft", ({ params }) => {
  const m = find(params.id);
  const d = m && draft(m);
  if (!m || !d || !mine(d) || d.status === "PENDING_APPROVAL") return invalidState();
  m.versions.splice(m.versions.indexOf(d), 1);
  if (!m.versions.length) rules.splice(rules.indexOf(m), 1);
  return mockOk(null);
});
mockRoute("POST", "/roster/rules/:id/impact", ({ params, body }) => {
  const m = find(params.id);
  if (!m) return notFound();
  const changed = JSON.stringify(body.params) !== JSON.stringify(active(m).params);
  const impact: T.RuleImpact = {
    draftRosters: changed ? [{ periodId: 301, stationCode: "BKK", month: "2027-01", newViolations: 4 }, { periodId: 305, stationCode: "HKT", month: "2027-01", newViolations: 2 }] : [],
    publishedRosters: { affected: false, reasonCode: "EFFECTIVE_NEXT_PERIOD" },
    manpower: changed ? [{ stationCode: "BKK", csDelta: 1, mechDelta: 1 }] : [],
    computedAt: nowIso(),
  };
  return mockOk(impact);
});
mockRoute("POST", "/roster/rules/:id/submit", ({ params }) => {
  const d = find(params.id) && draft(find(params.id)!);
  if (!d || !mine(d) || d.status === "PENDING_APPROVAL") return invalidState();
  d.status = "PENDING_APPROVAL";
  return mockOk(d);
});
mockRoute("POST", "/roster/rules/effective", ({ body }) => {
  const list = rules.filter((m) => m.versions[0].ruleSetId !== 3 && active(m).isEnabled && active(m).status === "ACTIVE").map((m) => active(m));
  const out: T.EffectiveRules = {
    ruleSetVersion: `${body.stationCode}-2026.12-v1`,
    rules: list.map((r) => {
      const layer = r.ruleSetId === 1 ? ("ORG" as const) : ("COUNTRY" as const);
      return { code: r.code, template: r.template, applied: { ruleId: r.ruleId, version: r.version, layer, params: r.params, action: r.action, ownerRole: r.ownerRole }, candidates: r.references.map((x) => ({ source: x.ref, layer, params: x.params, isApplied: x.ref === r.sourceRef })), resolution: layer === "ORG" ? ("STRICTEST" as const) : ("EMPLOYMENT_GROUP" as const) };
    }),
  };
  return mockOk(out);
});

const org: Record<string, number> = { BALANCE_NIGHTS: 8, ROTATE_PUBLIC_HOLIDAYS: 6, MINIMIZE_OT: 7, KEEP_PATTERN: 5, HONOUR_REQUESTS: 6, SPREAD_CAPABILITY: 7 };
const stationWeights: Record<string, Record<string, number>> = { HKT: { MINIMIZE_OT: 9 } };
let weightsVersion = 4;
const weights = (station: string): T.SoftWeights => ({ rowVersion: weightsVersion, items: Object.entries(org).map(([ruleCode, orgWeight]) => ({ ruleCode, orgWeight, stationWeight: stationWeights[station]?.[ruleCode] ?? null, effectiveWeight: stationWeights[station]?.[ruleCode] ?? orgWeight })) });
mockRoute("GET", "/roster/soft-weights", ({ query }) => mockOk(weights(query.stationCode)));
mockRoute("PUT", "/roster/soft-weights", ({ body }) => {
  if (body.rowVersion !== weightsVersion) return conflict();
  for (const i of body.items as { ruleCode: string; weight: number | null }[]) {
    if (i.weight !== null && (i.weight < 0 || i.weight > 10)) return invalid("weight");
    if (!body.stationCode) org[i.ruleCode] = i.weight ?? org[i.ruleCode];
    else if (i.weight === null) delete stationWeights[body.stationCode]?.[i.ruleCode];
    else (stationWeights[body.stationCode] ??= {})[i.ruleCode] = i.weight;
  }
  weightsVersion++;
  return mockOk(weights(body.stationCode ?? ""));
});
