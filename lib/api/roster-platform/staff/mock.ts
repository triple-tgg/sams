/**
 * Mock of the staff and qualification endpoints (api-spec/04), mock mode only. Names and values are made up.
 * The checks are simple stand-ins; the server owns the real ones.
 */
import { mockError, mockOk, mockRoute } from "../common/mockServer";
import type { CheckItem, CheckOutcome } from "../common/types";
import { addMonths, datesBetween, monthEnd } from "@/lib/roster/schedule/grid";
import { AIRCRAFT_TYPES, AIRLINES, RULE_SET_VERSION, STATION_PROFILES, TEAM_NAMES, activeAssignmentsOfStaff, addDays, ensureDay, getFlight, nowIso, nowMs, rng, staffById, type MockStaff } from "../flight-roster/mockData";
import { scheduleMock } from "../schedule/mock";
import * as P from "./mockPeople";
import type * as T from "./types";

const FORBIDDEN = () => mockError(403, "FORBIDDEN", "No access to this station");
const NOT_FOUND = () => mockError(404, "NOT_FOUND", "Not found");
const INVALID = (text: string) => mockError(400, "VALIDATION_FAILED", text);
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const pageOf = <R>(list: R[], page: number, size: number) => list.slice((page - 1) * size, page * size);
const pagination = (total: number, page: number, pageSize: number) => ({ page, pageSize, totalRecords: total, totalPages: Math.max(1, Math.ceil(total / pageSize)) });

// ── Notices (§4.15) ────────────────────────────────────────

let seq = 900;
const notices = new Map<string, T.NoticeState>();
const noticeKey = (refType: string, id: number | string | undefined) => `${refType}|${id}`;
const targetKey = (t: T.NoticeTarget) => noticeKey(t.refType, t.refId ?? t.staffId);
const noticeOf = (refType: string, id: number | string) => notices.get(noticeKey(refType, id)) ?? null;
const OWNER_OF: Partial<Record<T.NoticeTopic, T.OwnerRole>> = { PROPOSE_COMPANY_AUTH: "QA", REQUEST_TRAINING_ENROLMENT: "TRAINING", TRAINING_SESSION_CLASH: "TRAINING" };

mockRoute("POST", "/roster/qualification-notices", ({ body }) => {
  const b = body as T.NoticeRequest;
  if (!b.targets?.length || b.targets.length > 50) return INVALID("Choose 1 to 50 items");
  if (OWNER_OF[b.topic] && OWNER_OF[b.topic] !== b.ownerRole) return INVALID("This topic has another owner");
  const recent = b.targets.map((t) => notices.get(targetKey(t))).filter((n): n is T.NoticeState => !!n && nowMs() - Date.parse(n.lastNotifiedAt) < 86_400_000);
  const already = recent.length === b.targets.length && !b.force;
  const recipients = { ownerRole: b.ownerRole, channel: ["EMAIL", "WEB"], count: 2 };
  if (already || b.dryRun) return mockOk<T.NoticeResult>({ noticeId: null, status: already ? "ALREADY_NOTIFIED" : "PREVIEW", alreadyNotifiedAt: recent[0]?.lastNotifiedAt ?? null, recipients });
  const noticeId = ++seq;
  for (const t of b.targets) notices.set(targetKey(t), { lastNoticeId: noticeId, lastNotifiedAt: nowIso(), ownerRole: b.ownerRole });
  if (b.topic === "PROPOSE_COMPANY_AUTH") notices.set("PROPOSAL", { lastNoticeId: noticeId, lastNotifiedAt: nowIso(), ownerRole: "QA" });
  return mockOk<T.NoticeResult>({ noticeId, status: "SENT", alreadyNotifiedAt: null, recipients });
});
for (const method of ["POST", "PUT", "DELETE"] as const) mockRoute(method, "/roster/qualifications", () => mockError(409, "READ_ONLY_SOURCE", "Qualification is owned by QA"));

// ── 13B overview (§4.1–4.3) ────────────────────────────────

mockRoute("GET", "/roster/certifying-staff-summary", ({ query }) => {
  const { stationCode = "", stationBasis = "ACTUAL", date = P.today() } = query as Record<string, string> & { stationBasis: T.StationBasis };
  if (!P.knownStation(stationCode)) return FORBIDDEN();
  const home = P.people("CS", stationCode, "HOME", date);
  const actual = P.people("CS", stationCode, "ACTUAL", date);
  const scope = stationBasis === "HOME" ? home : actual;
  const out = stationCode ? home.filter((s) => P.currentStation(s, date) !== stationCode) : home.filter((s) => P.rotationOf(s, date));
  return mockOk<T.CsSummary>({
    headcount: {
      home: home.length, actual: actual.length, rotatedOut: out.length, rotatedIn: stationCode ? actual.filter((s) => s.stationCode !== stationCode).length : 0, onLeave: home.filter((s) => P.onLeave(s, date) && !out.includes(s)).length,
      fullyQualified: scope.filter(P.fullyQualified).length, fullyQualifiedOf: scope.length, expiring: scope.filter((s) => P.expiries(s).some((e) => e.status === "EXPIRING")).length,
    },
    rotatedOut: out.map((s) => ({ staff: P.ref(s), toStationCode: P.currentStation(s, date), until: P.rotationOf(s, date)?.endDate ?? null, typeLabels: Object.keys(P.cells(s)).slice(0, 3).map((id) => ({ aircraftTypeCode: P.COLS[P.colIndex(id)].type, engineCode: P.COLS[P.colIndex(id)].engine })) })),
    tabCounts: { amelHolders: home.length, customerAuthHolders: home.filter((s) => P.customerAuths(s).length).length, dataIssues: 5 },
    sources: P.sources("QA", "HUMAN_OS", "TRAINING"),
  });
});

const gapsOf = (station: string, basis: T.StationBasis, date: string) => {
  const cs = P.people("CS", station, basis, date);
  const mech = P.people("MECH", station, basis, date);
  return P.COLS.map((col) => ({ col, mech, ...P.capability(col.id, cs, mech) }));
};
mockRoute("POST", "/roster/engine-summary", ({ body }) => {
  const { station = "", stationBasis = "ACTUAL", date = P.today() } = body;
  if (!P.knownStation(station)) return FORBIDDEN();
  if (!["HOME", "ACTUAL"].includes(stationBasis)) return INVALID("stationBasis");
  const rows = gapsOf(station, stationBasis, date);
  const actionItems: T.ActionItem[] = [];
  for (const { col, capability: c, minimum: m, comparison, mech } of rows) {
    if (!m) continue;
    const base = { aircraftTypeCode: col.type, engineCode: col.engine };
    const holders = mech.filter((s) => P.cells(s)[col.id]);
    if (comparison.combined === "SHORT") actionItems.push({ ...base, code: "TYPE_SHORT", params: { actual: c.unique, minimum: m.combined, mechWithAmel: c.mechWithAmel }, relatedStaff: P.people("CS", station, "HOME", date).filter((s) => P.cells(s)[col.id] && P.rotationOf(s, date)).map((s) => ({ staffId: s.staffId, shortName: s.shortName, reason: "ROTATED_OUT", toStationCode: P.currentStation(s, date), until: P.rotationOf(s, date)!.endDate })) });
    else if (comparison.combined === "TIGHT") actionItems.push({ ...base, code: "TYPE_TIGHT", params: { actual: c.unique, minimum: m.combined } });
    if (c.b2 < m.b2 && holders.length) actionItems.push({ ...base, code: "NO_B2", params: { b2: c.b2, minimumB2: m.b2 }, relatedStaff: holders.slice(0, 3).map((s) => ({ staffId: s.staffId, shortName: s.shortName, reason: "MECH_HAS_TYPE_RATING" })), suggestedNotice: { ownerRole: "QA", topic: "PROPOSE_COMPANY_AUTH" } });
  }
  return mockOk<T.EngineSummary>({
    familyGroups: P.GROUPS,
    families: AIRCRAFT_TYPES.map((t) => ({ familyCode: t.code, familyName: t.code, familyGroupCode: P.groupOf(t.code), engines: rows.filter((r) => r.col.type === t.code).map(({ col, capability, minimum, comparison }) => ({ engineCode: col.engine, capability, minimum, comparison })) })),
    actionItems,
    sources: P.sources("QA", "HUMAN_OS", "TRAINING"),
  });
});
mockRoute("POST", "/roster/engine-summary/export", ({ body }) => mockOk<T.ExportFile>({ fileUrl: "/mock-files/type-rating.xlsx", fileName: `type-rating-${body.station || "ALL"}-${body.date}.xlsx` }));

// ── 14 / 18 AMEL matrix (§4.4) ─────────────────────────────

const licenceNo = (s: MockStaff) => (s.position === "CS" ? `TCAR-66.${s.licenseCategories[0] ?? "B1"}.1-${1000 + (s.staffId % 1000)}` : P.mechAmel(s) ? `TCAR-66.${P.mechAmel(s)!.subcategory}-${1000 + (s.staffId % 1000)}` : null);
const matchesText = (s: MockStaff, q: string) => !norm(q) || [s.nameEn, s.shortName, s.employeeNo, licenceNo(s) ?? ""].some((v) => norm(v).includes(norm(q)));
const alertsOf = (s: MockStaff): T.StaffAlert[] => [
  ...P.trainings(s).filter((t) => t.status !== "VALID").map((t) => ({ code: t.status === "EXPIRED" ? "TRAINING_EXPIRED" : "TRAINING_EXPIRING", trainingCode: t.code, validTo: t.validTo })),
  ...(s.staffId % 53 === 0 ? [{ code: "DUPLICATE_SOURCE_ROWS", params: { rows: 2 } }] : []),
];
const amel = (position: T.Position) => ({ body }: { body: T.AmelRequest }) => {
  if (!P.knownStation(body.station)) return FORBIDDEN();
  const cols = P.COLS.filter((c) => (!body.familyGroupCodes?.length || body.familyGroupCodes.includes(c.group)) && (!body.aircraftType || c.type === body.aircraftType));
  const cat = body.licenseCategory ?? "ALL";
  const list = P.people(position, body.station).filter((s) => {
    const m = P.mechAmel(s);
    if (position === "MECH" && !m) return false;
    if (body.promotionStatus && m?.promotionStatus !== body.promotionStatus) return false;
    if (cat !== "ALL" && !(position === "CS" ? s.licenseCategories : [m!.category]).some((c) => c === cat)) return false;
    if (body.onlyWithTypeRating && !cols.some((c) => P.cells(s)[c.id])) return false;
    return matchesText(s, body.search ?? "");
  });
  const count = (id: string, c: string) => list.filter((s) => P.cells(s)[id] && P.usable(P.cells(s)[id].status) && P.cells(s)[id].category.split("+").includes(c)).length;
  const types = Array.from(new Set(cols.map((c) => c.type)));
  return mockOk<T.AmelData>({
    columns: { groups: types.map((t) => ({ id: t, aircraft: t, familyGroupCode: P.groupOf(t), columns: cols.filter((c) => c.type === t).map((c) => ({ id: c.id, aircraftTypeCode: c.type, engineCode: c.engine, b1Count: count(c.id, "B1"), b2Count: count(c.id, "B2") })) })) },
    rows: pageOf(list, body.page, body.pageSize).map((s) => ({ staffId: s.staffId, staffNo: s.employeeNo, name: s.nameEn, position: P.jobTitle(s), licenseCategories: position === "CS" ? s.licenseCategories : [P.mechAmel(s)!.subcategory], homeStationCode: s.stationCode, alerts: alertsOf(s), promotionStatus: P.mechAmel(s)?.promotionStatus ?? null, qualifications: P.cells(s) })),
    pagination: pagination(list.length, body.page, body.pageSize),
    sources: P.sources("QA"),
  });
};
mockRoute("POST", "/roster/certifying-staff/amel", amel("CS"));
mockRoute("POST", "/roster/mech-staff/amel", amel("MECH"));

// ── 14a list and column sets (§4.5–4.6) ────────────────────

type Col = T.ColumnSet["available"][number];
const col = (key: string, source: Col["source"], isDefault = true, restricted = false, permitted = true): Col => ({ key, source, restricted, permitted, default: isDefault });
const AVAILABLE: Record<T.ScreenKey, Col[]> = {
  CS_LIST: [
    col("employeeNo", "HUMAN_OS"), col("name", "HUMAN_OS"), col("position", "HUMAN_OS"), col("stationCode", "HUMAN_OS"),
    col("amelNo", "QA", true, true), col("easaNo", "QA", false, true), col("faaNo", "QA", false, true, false), col("samsAuthNo", "QA", true, true),
    col("typeRatings", "QA"), col("customerAuths", "QA", false), col("nearestExpiry", "QA"),
  ],
  MECH_SKILLS: [col("amel", "QA"), ...["A320", "B737", "A350", "B787", "A330", "ATR72"].map((t, i) => col(`fam:${t}`, "TRAINING", i < 4)), col("basicSkills", "TRAINING"), col("mandatoryTraining", "TRAINING")],
};
const sets = new Map<T.ScreenKey, { selected: string[]; rowVersion: number }>();
const setOf = (key: T.ScreenKey): T.ColumnSet => {
  const saved = sets.get(key);
  return { screenKey: key, available: AVAILABLE[key], selected: saved?.selected ?? AVAILABLE[key].filter((c) => c.default).map((c) => c.key), isDefault: !saved, rowVersion: saved?.rowVersion ?? 0 };
};
const SET = "/roster/me/column-sets/:key";
const asKey = (p: Record<string, string>) => (p.key in AVAILABLE ? (p.key as T.ScreenKey) : null);
mockRoute("GET", SET, ({ params }) => (asKey(params) ? mockOk(setOf(asKey(params)!)) : NOT_FOUND()));
mockRoute("PUT", SET, ({ params, body }) => {
  const key = asKey(params);
  if (!key) return NOT_FOUND();
  if (!body.selected.length || body.selected.some((k: string) => !AVAILABLE[key].some((c) => c.key === k))) return INVALID("Unknown column");
  if (body.rowVersion !== setOf(key).rowVersion) return mockError(409, "VERSION_CONFLICT", "Saved in another tab");
  sets.set(key, { selected: body.selected, rowVersion: body.rowVersion + 1 });
  return mockOk(setOf(key));
});
mockRoute("DELETE", SET, ({ params }) => {
  const key = asKey(params);
  if (!key) return NOT_FOUND();
  sets.delete(key);
  return mockOk(setOf(key));
});

const samsNo = (s: MockStaff): T.NumberValue => (s.staffId % 21 === 0 ? { value: null, status: "PENDING" } : { value: `SAMS-CRS-${String(s.staffId).slice(-4)}`, validTo: addDays(P.today(), 400), status: "VALID" });
const easaNo = (s: MockStaff): T.NumberValue | null => (s.staffId % 3 === 0 ? { value: `EASA.66.${7000 + s.staffId}`, validTo: addDays(P.today(), 900), status: "VALID" } : null);
mockRoute("POST", "/roster/staff/search", ({ body }) => {
  const b = body as T.StaffSearchRequest;
  if (!P.knownStation(b.stationCode)) return FORBIDDEN();
  const defs = b.columns.map((k) => AVAILABLE.CS_LIST.find((c) => c.key === k)).filter((c): c is Col => !!c);
  const masked = defs.filter((c) => !c.permitted).map((c) => c.key);
  const base = P.people(null, b.stationCode, b.stationBasis).filter((s) => b.positions.includes(s.position as T.Position));
  const q = norm(b.q ?? "");
  const rows = base.map((s) => {
    const values: T.StaffListValues = {
      amelNo: licenceNo(s) ? { value: licenceNo(s), validTo: addDays(P.today(), 800), status: "VALID" } : null, easaNo: easaNo(s), faaNo: null, samsAuthNo: samsNo(s),
      typeRatings: Object.entries(P.cells(s)).map(([id, c]) => ({ aircraftTypeCode: P.COLS[P.colIndex(id)].type, engineCode: P.COLS[P.colIndex(id)].engine, category: c.category })),
      customerAuths: P.customerAuths(s).filter((c) => P.usable(c.status)).map((c) => ({ airlineCode: c.airline, aircraftTypeCode: c.type })),
      nearestExpiry: P.expiries(s).map((e) => ({ date: e.validTo, kind: e.kind, code: e.code }))[0] ?? null,
    };
    const fields: Record<string, string | null | undefined> = { employeeNo: s.employeeNo, name: s.nameEn, amelNo: values.amelNo?.value, easaNo: values.easaNo?.value, samsAuthNo: values.samsAuthNo?.value };
    return { staff: P.ref(s), values, matchedOn: q ? Object.keys(fields).filter((k) => fields[k] && norm(fields[k]!).includes(q)) : [] };
  }).filter((r) => !q || r.matchedOn.length);
  const res = mockOk<T.StaffSearchData>({ columns: defs.map(({ key, source, restricted }) => ({ key, source, restricted })), rows: pageOf(rows, b.page, b.perPage), maskedColumns: masked, sources: P.sources("HUMAN_OS", "QA", "TRAINING") }, { page: b.page, perPage: b.perPage, total: rows.length });
  return { ...res, body: { ...res.body, totalAll: base.length } };
});

// ── Waiting for the owner (§4.14.5) ────────────────────────

type Pend = Omit<T.PendingRow, "noticeState">;
let pendCache: Pend[] | null = null;
const pendings = (): Pend[] => {
  if (pendCache) return pendCache;
  const cs = P.people("CS");
  const mech = P.people("MECH");
  const make = (n: number, s: MockStaff | null, kind: string, code: string | undefined, origin: T.PendingOrigin, ownerRole: T.OwnerRole, waitingDays: number, effect: T.PendingEffect): Pend => ({ pendingId: 410 + n, refType: origin === "EXCEL_IMPORT" ? "DATA_ISSUE" : "QUALIFICATION", staff: s && P.tracked(s), employeeNo: s?.employeeNo ?? "0010", stationCode: s?.stationCode ?? null, item: { kind, stationCode: s?.stationCode, code }, origin, ownerRole, waitingDays, since: addDays(P.today(), -waitingDays), effectWhilePending: effect });
  pendCache = [
    make(1, cs[0], "AIRSIDE_PASS", undefined, "EXCEL_IMPORT", "HR", 21, "USES_PREVIOUS_DATA"),
    make(2, cs[3], "AIRSIDE_DRIVING", undefined, "EXCEL_IMPORT", "HR", 12, "VALID_UNTIL_EXPIRY"),
    make(3, cs[6], "TRAINING", "EWIS", "LMS", "TRAINING", 4, "TREATED_AS_NOT_PASSED"),
    make(4, mech[2], "COMPANY_AUTH", "A320", "QA", "QA", 9, "COUNTED_AS_MECH"),
    make(5, null, "STAFF_NAME", undefined, "EXCEL_IMPORT", "HR", 30, "CANNOT_SCHEDULE"),
    make(6, cs[45], "CUSTOMER_AUTH", "XRV", "EXCEL_IMPORT", "QA", 6, "NOT_COUNTED"),
    make(7, mech[33], "TRAINING", "HF", "LMS", "TRAINING", 2, "TREATED_AS_NOT_PASSED"),
  ];
  return pendCache;
};
const personPending = (s: MockStaff): T.PersonPending[] => pendings().filter((p) => p.staff?.staffId === s.staffId).map((p) => ({ pendingId: p.pendingId, refType: p.refType, label: p.item, origin: p.origin, ownerRole: p.ownerRole, waitingDays: p.waitingDays, effect: p.effectWhilePending }));

// ── One person (§4.7–4.9) ──────────────────────────────────

const recencyOf = (s: MockStaff, type: string) => rng(`recency|${s.staffId}|${type}`).int(s.staffId % 13 === 0 && type === s.typeRatings[s.typeRatings.length - 1] ? 5 : 9, s.staffId % 13 === 0 && type === s.typeRatings[s.typeRatings.length - 1] ? 7 : 20);
function qualificationsOf(s: MockStaff, full: boolean): T.StaffQualifications {
  const q = (x: Partial<T.Qualification> & Pick<T.Qualification, "id" | "kind" | "validTo">): T.Qualification => ({ status: P.statusOf(x.validTo), source: "QA", syncedAt: P.synced(), ...x });
  const families = Array.from(new Set(Object.keys(P.cells(s)).map((id) => P.COLS[P.colIndex(id)].type)));
  const bad = P.trainings(s).find((t) => t.status !== "VALID" && s.position === "CS");
  const airlines = AIRLINES.filter((a) => a.status === "CURRENT" && STATION_PROFILES[s.stationCode].airlines.includes(a.code));
  const cust = P.customerAuths(s);
  const seen = new Set<string>();
  const person: T.LayerItem[] = [
    ...Object.entries(P.cells(s)).filter(([, c]) => c.authorized).map(([id, c]) => ({ qualification: q({ id: P.authId(s, id), kind: "COMPANY_AUTH", aircraftTypeCode: P.COLS[P.colIndex(id)].type, engineCode: P.COLS[P.colIndex(id)].engine, category: c.category, validTo: c.validTo, sourceRef: `SAMS-CRS-${s.staffId}` }) })),
    ...P.trainings(s).map((t) => ({ qualification: q({ id: t.id, kind: "TRAINING", trainingCode: t.code, validTo: t.validTo, source: "TRAINING", sourceRef: `LMS-${t.id}` }), renewal: t.status === "VALID" ? undefined : { status: P.renewal(s) } })),
    ...(s.position === "CS" ? s.typeRatings.map((type, i) => {
      const monthsWorked = recencyOf(s, type);
      return { qualification: q({ id: s.staffId * 1000 + 50 + i, kind: "RECENCY", aircraftTypeCode: type, validTo: null, status: monthsWorked <= 7 ? "EXPIRING" : "VALID", source: "PLATFORM" }), recency: { monthsWorked, windowMonths: 24, thresholdMonths: 6, estimated: true } };
    }) : []),
  ];
  return {
    staff: P.ref(s),
    overall: { status: bad ? "RESTRICTED" : s.position === "CS" && P.fullyQualified(s) ? "FULLY_QUALIFIED" : s.position === "CS" ? "NOT_QUALIFIED" : P.trainingOk(s) ? "FULLY_QUALIFIED" : "RESTRICTED", crsSuspendedFrom: bad ? addDays(bad.validTo, 1) : null },
    licences: [
      { scheme: "AMEL", number: licenceNo(s), category: s.licenseCategories.join(" + "), validTo: licenceNo(s) ? addDays(P.today(), 800) : null, status: licenceNo(s) ? "VALID" : "NONE" },
      { scheme: "EASA", number: easaNo(s)?.value ?? null, validTo: easaNo(s)?.validTo, status: easaNo(s) ? "VALID" : "NONE" },
      { scheme: "FAA", number: null, status: "NONE" },
      { scheme: "SAMS", number: s.position === "CS" ? samsNo(s).value : null, validTo: samsNo(s).validTo, status: s.position === "CS" ? samsNo(s).status : "NONE" },
    ],
    layers: [
      { layer: "ORG_APPROVAL", gate: 3, items: (families.length ? families : ["A320"]).map((type, i) => ({ qualification: q({ id: 3000 + i, kind: "ORG_APPROVAL", aircraftTypeCode: type, validTo: null, sourceRef: `CAAT-145-${s.stationCode}` }), label: { regulator: "CAAT", approval: "Part-145", stationCode: s.stationCode } })) },
      { layer: "CUSTOMER", gate: 5, items: s.position === "MECH" ? [] : [
        ...cust.filter((c) => !seen.has(`${c.airline}${c.type}`) && seen.add(`${c.airline}${c.type}`)).map((c) => ({ qualification: q({ id: c.id, kind: "CUSTOMER_AUTH", airlineCode: c.airline, aircraftTypeCode: c.type, validTo: c.validTo, status: c.status, sourceRef: `${c.airline}-AUTH` }) })),
        ...airlines.filter((a) => !cust.some((c) => c.airline === a.code)).flatMap((a) => a.fleet.filter((t) => s.typeRatings.includes(t)).slice(0, 1).map((t) => ({ qualification: null, missing: { airlineCode: a.code, aircraftTypeCode: t } }))),
      ] },
      { layer: "PERSON", gate: 4, items: person },
    ],
    typeRatings: families.map((type) => {
      const mine = Object.entries(P.cells(s)).filter(([id]) => P.COLS[P.colIndex(id)].type === type);
      return { aircraftTypeCode: type, engines: mine.map(([id]) => P.COLS[P.colIndex(id)].engine), category: mine[0][1].category, since: `${2012 + (s.staffId % 10)}-03-01`, status: mine.some(([, c]) => c.status === "EXPIRED") ? "EXPIRED" : mine.some(([, c]) => c.status === "EXPIRING") ? "EXPIRING" : "VALID" };
    }),
    pending: full ? personPending(s) : undefined,
    confirmations: [{ source: "QA", confirmedAt: P.synced() }, { source: "HUMAN_OS", confirmedAt: P.synced() }],
    history: full ? P.trainings(s).map((t) => ({ qualificationId: t.id, item: t.code, changedAt: `${addDays(t.validTo, -730)}T03:00:00Z`, field: "validTo", oldValue: addDays(t.validTo, -730), newValue: t.validTo, source: "TRAINING" as const })) : undefined,
    ownerLinks: [{ ownerRole: "QA", menuCode: "QA_AUTHORIZATION", href: "/qa/authorization" }, { ownerRole: "TRAINING", menuCode: "QA_TRAINING_MONITORING", href: "/qa/monitoring" }],
    maskedFields: [],
    sources: P.sources("QA", "TRAINING", "HUMAN_OS"),
  };
}
const withStaff = (id: string, fn: (s: MockStaff) => ReturnType<typeof mockOk>) => {
  const s = staffById(Number(id));
  return s ? fn(s) : NOT_FOUND();
};
mockRoute("GET", "/roster/staff/:id/qualifications", ({ params, query }) => withStaff(params.id, (s) => mockOk(qualificationsOf(s, query.view !== "SUMMARY"))));
mockRoute("GET", "/roster/staff/:id/profile", ({ params }) =>
  withStaff(params.id, (s) => {
    const bad = P.trainings(s).find((t) => t.status !== "VALID" && s.position === "CS");
    // One person per 25 is moving station for good
    const to = s.staffId % 25 === 0 && s.stationCode !== "HKT" ? "HKT" : null;
    const effectiveDate = `${addMonths(`${P.today().slice(0, 7)}-01`, 3)}`;
    const ready = (code: string, status: T.ReadinessItem["status"], params: T.Params, ownerRole?: string): T.ReadinessItem => ({ code, status, params, ownerRole });
    return mockOk<T.StaffProfile>({
      staff: { ...P.ref(s), nameTh: s.nameTh, team: { teamId: s.teamId, name: TEAM_NAMES[s.teamNo] }, employmentStart: `${2012 + (s.staffId % 10)}-03`, employmentType: "PERMANENT" },
      alerts: [
        ...(bad ? [{ code: "CRS_SUSPENDED" as const, from: addDays(bad.validTo, 1), qualificationId: bad.id, trainingCode: bad.code, renewal: P.renewal(s) }] : []),
        ...(to ? [{ code: "TRANSFER_PLANNED" as const, toStationCode: to, effectiveDate, status: "PENDING_APPROVAL" }] : []),
      ],
      qualificationSummary: qualificationsOf(s, false),
      pendingConfirmations: personPending(s),
      transferPlan: to ? {
        fromStationCode: s.stationCode, toStationCode: to, effectiveDate, status: "PENDING_APPROVAL", approvers: ["LM_MANAGER", "HR"],
        readiness: [ready("STATION_AUTH", "WAITING_OWNER", { station: to }, "QA"), ready("AIRSIDE_PASS", "SUBMITTED", { station: to }, "HR"), ready("TYPE_RATING", "OK", { type: "A320" }), ready("TRAINING", "MUST_RENEW_BEFORE", { training: "HF" }), ready("TEAM_AND_PATTERN", "WAITING_OWNER", {}, "STATION_MANAGER")],
        onEffect: { futureAssignmentsAfterDate: 0, personalExceptionsToReview: 0 },
      } : null,
      allowedActions: ["NOTIFY_OWNER", "VIEW_AUDIT", "VIEW_HOURS", "VIEW_SCHEDULE"],
      maskedFields: [],
      sources: P.sources("HUMAN_OS", "QA", "TRAINING"),
    });
  }),
);
mockRoute("GET", "/roster/staff/:id/schedule", ({ params, query }) =>
  withStaff(params.id, (s) => {
    const off = P.trainings(s).find((t) => t.status !== "VALID")?.validTo;
    const dates = datesBetween(query.from, query.to);
    const days = dates.map((date) => {
      const stationCode = P.currentStation(s, date);
      return { date, stationCode, shiftCode: scheduleMock.effective(s, stationCode, date), canCertify: s.position !== "CS" || !off || date <= off, isRotate: !!P.rotationOf(s, date) };
    });
    ensureDay(s.stationCode, query.flightsDate);
    const flights = activeAssignmentsOfStaff(s.staffId).flatMap((a) => {
      const f = getFlight(a.flightId);
      return f && f.date === query.flightsDate ? [{ flightId: f.flightId, sta: f.sta, flightNo: `${f.arrivalFlightNo} / ${f.departureFlightNo}`, registration: f.registration ?? null, aircraftTypeCode: f.aircraftTypeCodes.join(" / ") || null, role: a.role, level: a.level }] : [];
    });
    return mockOk<T.StaffSchedule>({ days, pattern: { teamName: TEAM_NAMES[s.teamNo], summary: { D: 2, N: 2, OFF: 4 } }, flights: flights.sort((a, b) => a.sta.localeCompare(b.sta)) });
  }),
);
mockRoute("GET", "/roster/staff/:id/hours", ({ params, query }) =>
  withStaff(params.id, (s) => {
    const from = `${query.month}-01`;
    const now = P.today();
    const h = scheduleMock.hoursOf(s, s.stationCode, from, monthEnd(from));
    const until = query.month < now.slice(0, 7) ? monthEnd(from) : query.month === now.slice(0, 7) ? now : null;
    const done = until ? scheduleMock.hoursOf(s, s.stationCode, from, until) : null;
    const r = rng(`hours|${s.staffId}`);
    return mockOk<T.StaffHours>({
      month: query.month,
      monthTotals: { dutyMin: done?.dutyMinutes ?? 0, netMin: done?.netMinutes ?? 0, plannedDutyMin: h.dutyMinutes, actualUntil: until },
      max7Days: { dutyMin: h.maxRolling7d.dutyMinutes, netMin: Math.round((h.maxRolling7d.dutyMinutes * 11) / 12), limitDutyMin: 4320, limitNetMin: 2880, windowEnd: h.maxRolling7d.to },
      ot6Months: { totalMin: r.int(4, 80) * 60, maxMonth: { month: addMonths(from, -3).slice(0, 7), otMin: r.int(2, 18) * 60 } },
      fairness: { nightShiftsVsStationAvg: r.int(-25, 25) / 10, windowMonths: 6, publicHolidaysWorked: r.int(0, 6), year: Number(query.month.slice(0, 4)) },
      leaveBalance: { annualLeaveDays: r.int(1, 14), syncedAt: P.synced() },
    });
  }),
);
mockRoute("POST", "/roster/staff/:id/history/search", ({ params, body }) =>
  withStaff(params.id, (s) => {
    const at = (d: number) => `${addDays(P.today(), -d)}T02:00:00Z`;
    const bad = P.trainings(s).find((t) => t.status !== "VALID" && s.position === "CS");
    const list: T.HistoryEvent[] = [
      ...(bad ? [{ at: at(1), type: "QUALIFICATION_EFFECT", code: "CRS_SUSPENDED", params: { date: addDays(bad.validTo, 1), training: bad.code }, actor: { kind: "SYSTEM" as const } }] : []),
      { at: at(3), type: "ASSIGNMENT_CHANGE", code: "REASSIGNED_TO", params: { date: addDays(P.today(), 2), name: "Manop P." }, actor: { kind: "USER", role: "PLANNER" }, auditId: 88123 },
      { at: at(15), type: "IMPORT", code: "EXCEL_IMPORTED", params: { count: 2 }, actor: { kind: "SYSTEM" } },
      { at: at(40), type: "TRANSFER", code: "TEAM_CHANGED", params: { team: TEAM_NAMES[s.teamNo] }, actor: { kind: "USER", role: "STATION_MANAGER" } },
    ];
    return mockOk(pageOf(list, body.page, body.perPage), { page: body.page, perPage: body.perPage, total: list.length });
  }),
);

// ── 15 customer authorization (§4.10) ──────────────────────

const served = (station: string) => AIRLINES.filter((a) => a.status === "CURRENT" && (!station || STATION_PROFILES[station]?.airlines.includes(a.code)));
const typeRows = (code: string, cs: MockStaff[]) => {
  const a = AIRLINES.find((x) => x.code === code)!;
  return P.COLS.filter((c) => a.fleet.includes(c.type)).map((c, i) => {
    const authorized = cs.filter((s) => P.customerAuths(s).some((x) => x.airline === code && x.type === c.type && x.engine === c.engine && P.usable(x.status))).length;
    const minimum = i === 2 ? null : Math.max(1, Math.round(authorized * (i === 1 ? 0.95 : 0.6)));
    return { aircraftTypeCode: c.type, engineCode: c.engine, authorized, minimum, comparison: P.compare(authorized, minimum) };
  });
};
mockRoute("POST", "/roster/customer-authorizations/airlines/search", ({ body }) => {
  if (!P.knownStation(body.stationCode)) return FORBIDDEN();
  const cs = P.people("CS", body.stationCode, body.stationBasis, body.date);
  const order: T.ComparisonStatus[] = ["SHORT", "TIGHT", "ENOUGH", "NO_MINIMUM"];
  const cards = served(body.stationCode).map((a): T.AirlineCard => {
    const has = (f: (c: P.CustomerAuth) => boolean) => cs.filter((s) => P.customerAuths(s).some((c) => c.airline === a.code && f(c))).length;
    const authorizedCount = has((c) => P.usable(c.status));
    // Same minimums as the airline drawer, so a card and its drawer always agree.
    const types = typeRows(a.code, cs).filter((r) => r.minimum !== null);
    const minimum = types.length ? Math.max(...types.map((r) => r.minimum!)) : null;
    const comparison = order.find((o) => [P.compare(authorizedCount, minimum), ...types.map((r) => r.comparison)].includes(o))!;
    return { airlineCode: a.code, airlineName: a.name, authorizedCount, minimum, comparison, expiringCount: has((c) => c.status === "EXPIRING"), expiredCount: has((c) => c.status === "EXPIRED"), pendingCount: has((c) => c.status === "PENDING") };
  });
  cards.sort((a, b) => order.indexOf(a.comparison) - order.indexOf(b.comparison) || b.expiringCount - a.expiringCount);
  return mockOk(cards, { page: 1, perPage: 100, total: cards.length });
});
mockRoute("POST", "/roster/certifying-staff/aircraft-licence", ({ body }) => {
  const b = body as T.LicenceRequest;
  if (!P.knownStation(b.station)) return FORBIDDEN();
  const airlines = served(b.station).filter((a) => !b.airlineCodes?.length || b.airlineCodes.includes(a.code));
  const codes = airlines.map((a) => a.code);
  const scope = P.people("CS", b.station, b.stationBasis ?? "HOME");
  const list = scope.filter((s) => matchesText(s, b.search) && (!b.positions?.length || b.positions.includes(P.jobTitle(s))) && (!b.onlyWithAnyAuth || P.customerAuths(s).some((c) => codes.includes(c.airline))));
  return mockOk<T.LicenceData>({
    columns: { airlines: airlines.map((a) => ({ airlineCode: a.code, airlineName: a.name, aircraftTypes: a.fleet.map((t) => ({ typeId: t, typeName: t, subtypes: P.COLS.filter((c) => c.type === t).map((c) => ({ id: `${a.code}_${c.id}`, engineCode: c.engine, authorizedCount: list.filter((s) => P.customerAuths(s).some((x) => x.airline === a.code && x.type === t && x.engine === c.engine && P.usable(x.status))).length })) })) })) },
    rows: pageOf(list, b.page, b.pageSize).map((s) => {
      const authorizations: T.LicenceData["rows"][number]["authorizations"] = {};
      for (const c of P.customerAuths(s)) if (codes.includes(c.airline)) (authorizations[c.airline] ??= {})[`${c.airline}_${c.type}-${c.engine}`] = { statusCode: c.status, expiryDate: c.validTo };
      return { staffId: s.staffId, staffNo: s.employeeNo, name: s.nameEn, jobTitleCode: P.jobTitle(s), licenseCategories: s.licenseCategories, homeStationCode: s.stationCode, authorizations };
    }),
    positionLegend: [{ code: "ACS", name: "Aircraft Certifying Staff" }, { code: "SE", name: "Senior Engineer" }, { code: "MM", name: "Maintenance Manager" }, { code: "ACI", name: "Aircraft Certifying Inspector" }],
    pagination: pagination(list.length, b.page, b.pageSize),
    sources: P.sources("QA"),
  });
});
mockRoute("GET", "/roster/customer-authorizations/airlines/:code", ({ params, query }) => {
  const a = AIRLINES.find((x) => x.code === params.code);
  if (!a) return NOT_FOUND();
  const cs = P.people("CS", query.stationCode ?? "", "ACTUAL", query.date);
  const byType = typeRows(a.code, cs);
  const follow = cs.flatMap((s) => P.customerAuths(s).filter((c) => c.airline === a.code && (["EXPIRED", "PENDING"].includes(c.status) || (c.status === "EXPIRING" && P.renewal(s) !== "REGISTERED"))).map((c) => ({ staff: { staffId: s.staffId, shortName: s.shortName, employeeNo: s.employeeNo }, code: c.status === "PENDING" ? "PENDING_CUSTOMER_APPROVAL" : c.status === "EXPIRED" ? "EXPIRED" : "EXPIRING_NOT_REGISTERED", aircraftTypeCode: c.type, date: c.validTo ?? addDays(P.today(), -14), qualificationId: c.id })));
  const pending = follow.filter((f) => f.code === "PENDING_CUSTOMER_APPROVAL").length;
  return mockOk<T.AirlineDetail>({
    airline: { airlineCode: a.code, airlineName: a.name, serviceScope: "LINE_MAINTENANCE", stationCode: query.stationCode ?? "", contract: { validTo: null } },
    headline: [...byType.filter((t) => t.comparison === "TIGHT" || t.comparison === "SHORT").map((t) => ({ code: `TYPE_${t.comparison}`, params: { type: `${t.aircraftTypeCode} ${t.engineCode}`, actual: t.authorized, minimum: t.minimum! } })), ...(pending ? [{ code: "PENDING_CUSTOMER_APPROVAL", params: { count: pending } }] : [])],
    byType,
    requirements: { prerequisites: [{ code: "TYPE_RATING" }, { code: "COMPANY_CRS" }], training: `${a.name} procedures and MEL familiarization`, assessment: `${a.name} Quality exam, pass mark 80%`, renewalMonths: 24, renewalNoticeDays: 60 },
    followUps: follow,
    lastConfirmedByCustomerAt: addDays(P.today(), -33),
    sources: P.sources("QA", "COMMERCIAL"),
  });
});
mockRoute("POST", "/roster/customer-authorizations/airlines/:code/export", ({ params, body }) => mockOk<T.ExportFile>({ fileUrl: "/mock-files/airline.xlsx", fileName: `${params.code}-${body.stationCode || "ALL"}.${String(body.format).toLowerCase()}` }));

// ── 4 check at a given time (§4.12) ────────────────────────

mockRoute("POST", "/roster/qualifications/check", ({ body }) => {
  const b = body as T.QualificationCheck;
  const c = b.context;
  if (!b.staffIds?.length || b.staffIds.length > 200 || !c?.stationCode || !c.aircraftTypeCodes?.length) return INVALID("context");
  const on = b.at.slice(0, 10);
  const type = c.aircraftTypeCodes[0];
  return mockOk<T.QualificationCheckResult>({
    results: b.staffIds.flatMap((id) => {
      const s = staffById(id);
      if (!s) return [];
      const items: CheckItem[] = [];
      const add = (gate: number, ruleCode: string, severity: CheckItem["severity"], params: T.Params, source = "QA") => items.push({ gate, ruleCode, severity, staffId: id, params, source, canOverrideWithReason: false });
      const airline = AIRLINES.find((a) => a.code === c.airlineCode);
      if (!STATION_PROFILES[c.stationCode]) add(3, "ORG_APPROVAL_STATION_NOT_APPROVED", "BLOCK", { stationCode: c.stationCode });
      else if (airline?.approvalRequired) add(3, "ORG_APPROVAL_REGISTRY_NOT_COVERED", "BLOCK", { country: airline.countryName });
      else add(3, "ORG_APPROVAL_OK", "INFO", { stationCode: c.stationCode, aircraftTypeCode: type });
      const cell = P.cells(s)[`${type}-${c.engineCode}`];
      const expired = P.trainings(s).filter((t) => t.validTo < on);
      const before = items.length;
      if (b.role === "MECH") {
        if (s.isOjt) add(4, "MECH_BASIC_SKILL_MISSING", "BLOCK", {}, "TRAINING");
      } else if (s.position === "MECH") add(4, "COMPANY_AUTH_MISSING", "BLOCK", {});
      else {
        if (!s.licenseCategories.includes(b.role)) add(4, "LICENSE_CATEGORY_MISMATCH", "BLOCK", { category: b.role });
        if (!cell) add(4, s.typeRatings.includes(type) ? "TYPE_RATING_ENGINE_MISSING" : "TYPE_RATING_MISSING", "BLOCK", { aircraftTypeCode: `${type}${s.typeRatings.includes(type) ? ` ${c.engineCode}` : ""}` });
        else if (cell.validTo && cell.validTo < on) add(4, "COMPANY_AUTH_EXPIRED", "BLOCK", { validTo: cell.validTo });
      }
      for (const t of expired) add(4, "MANDATORY_TRAINING_EXPIRED", "BLOCK", { trainingCode: t.code, validTo: t.validTo }, "TRAINING");
      if (items.length === before) add(4, "PERSON_OK", "INFO", {});
      if (airline && b.role !== "MECH") {
        const own = P.customerAuths(s).find((x) => x.airline === airline.code && x.type === type && x.engine === c.engineCode);
        const gone = own?.validTo && own.validTo < on;
        if (own && P.usable(own.status) && !gone) add(5, "CUSTOMER_AUTH_OK", "INFO", { airlineCode: airline.code, validTo: own.validTo ?? "" });
        else add(5, gone ? "CUSTOMER_AUTH_EXPIRED" : own?.status === "PENDING" ? "CUSTOMER_AUTH_PENDING" : "CUSTOMER_AUTH_MISSING", "BLOCK", { airlineCode: airline.code });
      }
      const outcome: CheckOutcome = items.some((i) => i.severity === "BLOCK") ? "BLOCK" : "PASS";
      return [{ staffId: id, checkResult: { outcome, ruleSetVersion: RULE_SET_VERSION, checkedAt: nowIso(), items } }];
    }),
  });
});

// ── 17B / 18 Mech (§4.13) ──────────────────────────────────

const basic = (s: MockStaff): T.MechSkillRow["basicSkills"] => (s.isOjt ? { status: "OJT", missing: [], progress: { done: 3, total: 5 } } : s.staffId % 61 === 0 ? null : s.staffId % 16 === 0 ? { status: "INCOMPLETE", missing: [{ code: "WHEEL_BRAKE" }] } : { status: "COMPLETE", missing: [] });
const soon = (s: MockStaff) => P.trainings(s).some((t) => t.status === "EXPIRING");
const ready = (s: MockStaff) => basic(s)?.status === "COMPLETE" && P.trainingOk(s);
const fam = (s: MockStaff, type: string): T.QualCellStatus => (!s.isOjt && rng(`fam|${s.staffId}|${type}`).chance(({ A320: 0.8, B737: 0.6, A350: 0.25, B787: 0.2, A330: 0.3, ATR72: 0.3 } as Record<string, number>)[type] ?? 0) ? "VALID" : "NONE");

mockRoute("GET", "/roster/mech-staff-summary", ({ query }) => {
  if (!P.knownStation(query.stationCode)) return FORBIDDEN();
  const list = P.people("MECH", query.stationCode);
  const holders = list.filter((s) => P.mechAmel(s));
  return mockOk<T.MechSummary>({ noStation: list.filter(P.noStation).length, total: list.length, ready: list.filter(ready).length, inOjt: list.filter((s) => s.isOjt).length, expiring: list.filter(soon).length, withAmel: holders.length, readyAsCs: holders.filter((s) => P.mechAmel(s)!.promotionStatus === "READY_FOR_CS").length, tabCounts: { skills: list.length, amel: holders.length, dataIssues: 2 }, sources: P.sources("QA", "HUMAN_OS", "TRAINING") });
});
mockRoute("POST", "/roster/mech-staff/skills", ({ body }) => {
  const b = body as T.MechSkillsRequest;
  if (!P.knownStation(b.stationCode)) return FORBIDDEN();
  const list = P.people("MECH", b.stationCode, b.stationBasis).filter((s) =>
    matchesText(s, b.q) && (!b.jobTitleCodes.length || b.jobTitleCodes.includes(P.jobTitle(s))) &&
    b.quickFilters.every((f) => (f === "HAS_AMEL" ? !!P.mechAmel(s) : f === "OJT" ? s.isOjt : soon(s))));
  const row = (s: MockStaff): T.MechSkillRow => {
    const a = P.mechAmel(s);
    const worst = [...P.trainings(s)].sort((x, y) => x.validTo.localeCompare(y.validTo))[0];
    return {
      staff: P.ref(s),
      tags: [
        ...(s.isOjt ? [{ code: "OJT" as const, params: { mentor: staffById(s.mentorId ?? 0)?.shortName ?? "" } }] : []),
        ...(P.noStation(s) ? [{ code: "NO_STATION" as const }] : []),
        ...(P.rotationOf(s, P.today()) && P.currentStation(s) === b.stationCode ? [{ code: "ROTATED_FROM" as const, params: { station: s.stationCode } }] : []),
      ],
      amel: a ? { subcategory: a.subcategory, family: Object.keys(P.cells(s)).length ? (s.staffId % 2 ? "A320" : "B737") : null, promotionStatus: a.promotionStatus } : null,
      familiarization: Object.fromEntries(b.familiarizationTypes.map((t) => [t, { status: fam(s, t) }])),
      basicSkills: basic(s),
      mandatoryTraining: { status: worst.status, earliest: worst.status === "VALID" ? null : { trainingCode: worst.code, validTo: worst.validTo } },
    };
  };
  return mockOk<T.MechSkills>({
    columns: { familiarization: b.familiarizationTypes.map((t) => ({ aircraftTypeCode: t, capableCount: list.filter((s) => fam(s, t) === "VALID").length })), basicSkills: { completeCount: list.filter((s) => basic(s)?.status === "COMPLETE").length }, mandatoryTraining: { completeCount: list.filter(P.trainingOk).length }, amel: { count: list.filter((s) => P.mechAmel(s)).length } },
    rows: pageOf(list, b.page, b.perPage).map(row),
    sources: P.sources("QA", "HUMAN_OS", "TRAINING"),
  }, { page: b.page, perPage: b.perPage, total: list.length });
});
mockRoute("GET", "/roster/mech-staff/shift-coverage", ({ query }) => {
  const prof = STATION_PROFILES[query.stationCode];
  if (!P.knownStation(query.stationCode)) return FORBIDDEN();
  const dates = datesBetween(query.weekStart, addDays(query.weekStart, 6));
  const available = (code: string) => Math.min(...dates.map((d) => P.people("MECH", query.stationCode).filter((s) => scheduleMock.effective(s, query.stationCode, d) === code).length));
  const peak = prof ? Math.max(1, Math.round(prof.flightsPerDay / 9)) : 0;
  const shifts: T.ShiftCoverage["shifts"] = !prof ? [] : (["D", "N"] as const).map((shiftCode) => {
    const a = available(shiftCode);
    const demand = shiftCode === "N" ? peak + 1 : Math.max(1, peak - 1);
    return { shiftCode, available: a, peakConcurrentDemand: demand, status: P.compare(a, demand), ...(shiftCode === "N" ? { peakWindow: { start: "20:00", end: "23:00", date: dates[2] }, breakdown: [{ workType: "TOWING", mech: 2 }, { workType: "FULL_CRS", mech: Math.max(0, demand - 2) }], csAsMechPossible: true } : {}) };
  });
  return mockOk<T.ShiftCoverage>({ stationCode: query.stationCode, weekStart: query.weekStart, shifts });
});
mockRoute("GET", "/roster/mech-staff/cs-candidates", ({ query }) => {
  const station = query.stationCode ?? "";
  if (!P.knownStation(station)) return FORBIDDEN();
  const mech = P.people("MECH", station).filter((s) => P.mechAmel(s));
  const gaps = gapsOf(station, "ACTUAL", query.date).filter((g) => g.minimum && ["SHORT", "TIGHT"].includes(g.comparison.combined)).map((g) => ({
    aircraftTypeCode: g.col.type, engineCode: g.col.engine, csComparison: { actual: g.capability.unique, minimum: g.minimum!.combined, status: g.comparison.combined },
    candidates: mech.filter((s) => P.cells(s)[g.col.id]).map((s) => ({ staffId: s.staffId, shortName: s.shortName, promotionStatus: P.mechAmel(s)!.promotionStatus, missing: P.mechAmel(s)!.promotionStatus === "NEEDS_TRAINING" ? ["HF", "COMPANY_AUTH"] : ["COMPANY_AUTH"] })),
  }));
  const statusCounts = { READY_FOR_CS: 0, NEEDS_TRAINING: 0, PENDING_QA_ASSESSMENT: 0, NO_TYPE_RATING: 0, CAT_A: 0 };
  for (const s of mech) statusCounts[P.mechAmel(s)!.promotionStatus]++;
  return mockOk<T.CsCandidates>({ gaps, statusCounts, noticeState: notices.get("PROPOSAL") ?? null });
});

// ── 35 tracking (§4.14) ────────────────────────────────────

const trackedPeople = (f: T.TrackingFilter) => P.people(null, f.stationCode, "ACTUAL").filter((s) => !f.positions?.length || f.positions.includes(s.position as T.Position));
function expiringRows(f: T.TrackingFilter): T.ExpiringRow[] {
  const order = ["EXPIRED", "WITHIN_30", "WITHIN_31_90"];
  return trackedPeople(f).flatMap((s) => P.expiries(s).map((e): T.ExpiringRow => {
    const ownerRole: T.OwnerRole = e.kind === "TRAINING" ? "TRAINING" : "QA";
    const status = P.renewal(s);
    const bucket = e.status === "EXPIRED" ? "EXPIRED" : e.validTo <= addDays(P.today(), 30) ? "WITHIN_30" : "WITHIN_31_90";
    const start = e.validTo < P.today() ? P.today() : addDays(e.validTo, 1);
    const shifts = e.kind === "TRAINING" && bucket !== "WITHIN_31_90" ? datesBetween(start, addDays(start, 13)).filter((d) => ["D", "N"].includes(scheduleMock.effective(s, P.currentStation(s, d), d))).length : 0;
    return {
      bucket, staff: P.tracked(s),
      qualification: { id: e.id, kind: e.kind, trainingCode: e.trainingCode, airlineCode: e.airlineCode, aircraftTypeCode: e.aircraftTypeCode, engineCode: e.engineCode, validTo: e.validTo, status: e.status, source: ownerRole, syncedAt: P.synced() },
      ownerRoles: [ownerRole], customerOwner: e.airlineCode,
      renewal: { status, sessionDate: status === "REGISTERED" ? addDays(P.today(), 8) : undefined },
      rosterImpact: shifts ? { code: "SHIFTS_AFTER_EXPIRY", params: { shifts } } : e.kind === "CUSTOMER_AUTH" ? { code: "NOT_COUNTED_FOR_CUSTOMER", params: { airline: e.airlineCode! } } : e.kind === "COMPANY_AUTH" ? { code: "TYPE_TIGHT", params: { type: e.aircraftTypeCode! } } : { code: "NONE", params: {} },
      suggestedNotice: status === "REGISTERED" ? null : { ownerRole, topic: e.status === "EXPIRED" ? "EXPIRED_NOT_RENEWED" : ownerRole === "TRAINING" ? "REQUEST_TRAINING_ENROLMENT" : "EXPIRING" },
      noticeState: noticeOf("QUALIFICATION", e.id),
    };
  })).sort((a, b) => order.indexOf(a.bucket) - order.indexOf(b.bucket) || a.qualification.validTo!.localeCompare(b.qualification.validTo!));
}

const boosts: (T.BoostRequest & { boostId: number })[] = [];
const recencyRows = (f: T.TrackingFilter): T.RecencyRow[] => trackedPeople(f).filter((s) => s.position === "CS" && s.staffId % 13 === 0).map((s) => {
  const type = s.typeRatings[s.typeRatings.length - 1];
  const monthsWorked = recencyOf(s, type);
  const boost = boosts.find((b) => b.staffId === s.staffId && b.aircraftTypeCode === type);
  const month = (n: number) => addMonths(`${P.today().slice(0, 7)}-01`, n).slice(0, 7);
  return { staff: P.tracked(s), aircraftTypeCode: type, lastWorkedMonth: month(-(s.staffId % 5) - 1), monthsWorked, windowMonths: 24, thresholdMonths: 6, status: monthsWorked < 6 ? "LAPSED" : monthsWorked === 6 ? "NEAR_LAPSE" : "WATCH", lapseMonth: monthsWorked < 6 ? null : month(monthsWorked - 5), historyStartsAt: s.staffId % 2 ? "2026-03-01" : null, suggestion: { code: "ASSIGN_TYPE_WITHIN_DAYS", params: { days: 30, minShifts: 1 } }, boost: boost ? { boostId: boost.boostId, until: boost.until } : null };
});

function trainingPlan(f: T.TrackingFilter, from: string, to: string): T.TrainingPlan {
  const pool = trackedPeople(f);
  const ny = `${Number(P.today().slice(0, 4))}-12-28`;
  const song = `${Number(P.today().slice(0, 4)) + 1}-04-12`;
  const make = (n: number, courseCode: string, courseKind: T.TrainingRow["session"]["courseKind"], startDate: string, len: number, clash: T.TrainingRow["clash"], suggestion: T.TrainingRow["suggestion"]): T.TrainingRow => {
    const attendees = pool.filter((s) => s.staffId % 9 === n).slice(0, 8).map((s) => ({ staffId: s.staffId, shortName: s.shortName, bookingStatus: s.staffId % 2 ? "CONFIRMED" : "PENDING" }));
    const id = `LMS-S-${2290 + n}`;
    return { session: { sessionId: id, courseCode, courseKind, startDate, endDate: addDays(startDate, len - 1), stationCode: f.stationCode || "BKK" }, attendees, attendeeCount: attendees.length, staffDaysOut: attendees.length * len, clash, suggestion, noticeState: noticeOf("TRAINING_SESSION", id) };
  };
  const items = [
    make(1, "HF", "RECURRENT", ny, 2, { code: "LEAVE_BLACKOUT", params: { name: "New Year" } }, { code: "MOVE_TO_SESSION", params: { date: addDays(ny, 9) } }),
    make(2, "EWIS", "RECURRENT", addDays(P.today(), 45), 1, null, null),
    make(3, "A350", "TYPE", addDays(P.today(), 60), 21, { code: "STATION_SHORTAGE", params: { type: "A350" } }, { code: "AUTH_LEAD_TIME", params: { days: 14 } }),
    make(4, "XRV", "CUSTOMER", song, 2, { code: "LEAVE_BLACKOUT", params: { name: "Songkran" } }, { code: "MOVE_TO_SESSION", params: { date: addDays(song, 10) } }),
    make(5, "FTS", "RECURRENT", addDays(P.today(), 120), 1, null, { code: "REGISTER_BY", params: { date: addDays(P.today(), 90) } }),
    make(6, "HF", "RECURRENT", addDays(P.today(), 150), 2, null, null),
  ].filter((i) => i.session.startDate <= to && i.session.endDate >= from && i.attendeeCount).sort((a, b) => a.session.startDate.localeCompare(b.session.startDate));
  const unregistered = expiringRows(f).filter((r) => r.qualification.kind === "TRAINING" && r.renewal.status === "NOT_REGISTERED").map((r) => ({ staff: r.staff, qualificationId: r.qualification.id, trainingCode: r.qualification.trainingCode!, validTo: r.qualification.validTo!, nextSessionStart: items.find((i) => i.session.courseCode === r.qualification.trainingCode)?.session.startDate ?? null, noticeState: r.noticeState }));
  return { items, unregistered };
}
const pendingRows = (f: T.TrackingFilter): T.PendingRow[] => pendings().filter((p) => (!f.stationCode || p.stationCode === f.stationCode || !p.stationCode) && (!p.staff || !f.positions?.length || f.positions.includes(p.staff.position))).map((p) => ({ ...p, noticeState: noticeOf(p.refType, p.pendingId) })).sort((a, b) => b.waitingDays - a.waitingDays);

const T_PATH = "/roster/qualification-tracking";
mockRoute("POST", `${T_PATH}/summary`, ({ body }) => {
  if (!P.knownStation(body.stationCode)) return FORBIDDEN();
  const e = expiringRows(body);
  const r = recencyRows(body);
  const toDate = addDays(P.today(), 180);
  const t = trainingPlan(body, P.today(), toDate);
  const p = pendingRows(body);
  const inB = (b: T.ExpiringRow["bucket"]) => e.filter((x) => x.bucket === b);
  return mockOk<T.TrackingSummary>({
    tabs: { expiring: e.length, recency: r.length, trainingPlan: t.items.length, pending: p.length },
    expiringCards: { expired: inB("EXPIRED").length, expiredNotRenewed: inB("EXPIRED").filter((x) => x.renewal.status === "NOT_REGISTERED").length, within30: inB("WITHIN_30").length, within30AffectingRoster: inB("WITHIN_30").filter((x) => x.rosterImpact.code !== "NONE").length, within31to90: inB("WITHIN_31_90").length, within31to90Registered: inB("WITHIN_31_90").filter((x) => x.renewal.status === "REGISTERED").length, shiftsAfterExpiry: e.reduce((n, x) => n + Number(x.rosterImpact.params.shifts ?? 0), 0) },
    recencyCards: { nearLapse: r.filter((x) => x.status === "NEAR_LAPSE").length, horizonMonths: 3, lapsed: r.filter((x) => x.status === "LAPSED").length, riskiestType: r[0] ? { aircraftTypeCode: r[0].aircraftTypeCode } : null, boosted: r.filter((x) => x.boost).length, mroConnected: false },
    trainingCards: { sessions: t.items.length, fromDate: P.today(), toDate, staffDaysOut: t.items.reduce((n, i) => n + i.staffDaysOut, 0), clashes: t.items.filter((i) => i.clash).length, notRegistered: t.unregistered.length },
    pendingCards: { total: p.length, over14Days: p.filter((x) => x.waitingDays > 14).length, fromExcel: p.filter((x) => x.origin === "EXCEL_IMPORT").length, fromLms: p.filter((x) => x.origin === "LMS").length },
    registry: { pendingQaConfirmation: p.filter((x) => x.ownerRole === "QA").length, import: { imported: 612, total: 640 } },
    sources: P.sources("QA", "TRAINING", "HUMAN_OS"),
  });
});
const search = <R>(path: string, fn: (b: any) => R) => mockRoute("POST", `${T_PATH}/${path}/search`, ({ body }) => (P.knownStation(body.stationCode) ? mockOk(fn(body)) : FORBIDDEN()));
search("expiring", expiringRows);
search("recency", recencyRows);
search("training-plan", (b) => trainingPlan(b, b.from, b.to));
search("pending", pendingRows);

mockRoute("POST", "/roster/recency-boosts", ({ body }) => {
  const b = body as T.BoostRequest;
  if (!staffById(b.staffId)) return NOT_FOUND();
  const same = boosts.find((x) => x.staffId === b.staffId && x.aircraftTypeCode === b.aircraftTypeCode);
  if (same) return mockError(409, "VERSION_CONFLICT", "Already sent", same);
  boosts.push({ ...b, boostId: ++seq });
  return mockOk({ boostId: seq, until: b.until });
});
mockRoute("DELETE", "/roster/recency-boosts/:id", ({ params }) => {
  const i = boosts.findIndex((b) => b.boostId === Number(params.id));
  if (i < 0) return NOT_FOUND();
  boosts.splice(i, 1);
  return mockOk(null);
});
