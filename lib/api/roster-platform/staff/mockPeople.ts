// Mock qualifications of the mock people. Fixed by staffId, so every screen shows the same thing.
import { addDays, AIRCRAFT_TYPES, AIRLINES, MOCK_STATIONS, STATION_PROFILES, allStaff, rng, todayAt, type MockStaff } from "../flight-roster/mockData";
import { scheduleMock } from "../schedule/mock";
import type * as T from "./types";

export const today = () => todayAt("BKK");
export const WARN_DAYS = 90;
export const statusOf = (validTo: string | null): T.QualCellStatus => (!validTo ? "VALID" : validTo < today() ? "EXPIRED" : validTo <= addDays(today(), WARN_DAYS) ? "EXPIRING" : "VALID");
export const usable = (s: T.QualCellStatus) => s === "VALID" || s === "EXPIRING";
export const synced = () => new Date(Date.now() - 3 * 3_600_000).toISOString().replace(/\.\d{3}Z$/, "Z");
export const sources = (...list: T.SyncStamp["source"][]): T.SyncStamp[] => list.map((source) => ({ source, syncedAt: synced(), isStale: false }));

// ── Aircraft ───────────────────────────────────────────────

export const GROUPS = [
  { code: "A320_FAMILY", name: "A320 family", sortOrder: 1 },
  { code: "B737_FAMILY", name: "Boeing 737", sortOrder: 2 },
  { code: "WIDEBODY", name: "Widebody", sortOrder: 3 },
  { code: "ATR_FAMILY", name: "ATR", sortOrder: 4 },
];
export const groupOf = (type: string) => {
  const t = AIRCRAFT_TYPES.find((x) => x.code === type);
  return t?.wide ? "WIDEBODY" : (t?.familyCode ?? "");
};
export const COLS = AIRCRAFT_TYPES.flatMap((t) => t.engines.map((engine) => ({ id: `${t.code}-${engine}`, type: t.code, engine, group: groupOf(t.code) })));

// ── Where people are ───────────────────────────────────────

export const rotationOf = (s: MockStaff, date: string) => scheduleMock.rotationOf(s.staffId, date);
export const currentStation = (s: MockStaff, date = today()) => rotationOf(s, date)?.toStationCode ?? s.stationCode;
export const onLeave = (s: MockStaff, date: string) => scheduleMock.leaveOf(s, date)?.status === "APPROVED";
/** HR has no station for this person */
export const noStation = (s: MockStaff) => s.position === "MECH" && s.staffId % 67 === 0;

export const inScope = (stationCode: string, basis: T.StationBasis, date: string) => (s: MockStaff) =>
  (!stationCode || (basis === "HOME" ? s.stationCode : currentStation(s, date)) === stationCode) && (basis === "HOME" || !onLeave(s, date));
export const people = (position: T.Position | null, stationCode = "", basis: T.StationBasis = "HOME", date = today()) => allStaff().filter((s) => (!position || s.position === position) && inScope(stationCode, basis, date)(s));
export const knownStation = (code: string | undefined) => !code || MOCK_STATIONS.some((s) => s.code === code);

export const jobTitle = (s: MockStaff) => (s.position === "CS" ? ["ACS", "SE", "ACS", "MM", "ACI"][s.staffId % 5] : ["LM004", "LM005", "LM006"][s.staffId % 3]);
export const ref = (s: MockStaff): T.StaffRef => ({
  staffId: s.staffId, employeeNo: s.employeeNo, displayName: s.nameEn, shortName: s.shortName, position: s.position as T.Position, jobTitleCode: jobTitle(s),
  licenseCategories: s.licenseCategories, licenseSubcategory: mechAmel(s)?.subcategory, homeStationCode: noStation(s) ? null : s.stationCode, currentStationCode: currentStation(s), isRotating: !!rotationOf(s, today()), status: "ACTIVE",
});
export const tracked = (s: MockStaff): T.TrackedStaff => ({ staffId: s.staffId, shortName: s.shortName, employeeNo: s.employeeNo, position: s.position as T.Position, currentStationCode: currentStation(s) });

// ── Qualifications ─────────────────────────────────────────

const days = (s: MockStaff, key: string, min: number, max: number) => addDays(today(), rng(`${key}|${s.staffId}`).int(min, max));

export const TRAININGS = ["HF", "EWIS", "FTS"] as const;
export function trainings(s: MockStaff) {
  // HF +10 days is the same person and date the Work Schedule warns about
  const hf = s.staffId % 23 === 0 ? addDays(today(), 10) : s.staffId % 31 === 0 ? addDays(today(), -12) : days(s, "HF", 120, 700);
  const ewis = s.staffId % 29 === 0 ? addDays(today(), 55) : days(s, "EWIS", 120, 700);
  const fts = s.staffId % 37 === 0 ? addDays(today(), 24) : days(s, "FTS", 120, 700);
  return [hf, ewis, fts].map((validTo, i) => ({ id: s.staffId * 1000 + i + 1, code: TRAININGS[i], validTo, status: statusOf(validTo) }));
}
export const trainingOk = (s: MockStaff) => trainings(s).every((t) => t.status !== "EXPIRED");
export const renewal = (s: MockStaff): T.RenewalStatus => (["NOT_REGISTERED", "REGISTERED", "NOT_REGISTERED", "SUBMITTED"] as const)[s.staffId % 4];

/** Mech with an AMEL: may not sign CRS until QA issues the company authorization */
export function mechAmel(s: MockStaff): { subcategory: string; category: string; promotionStatus: T.PromotionStatus } | null {
  if (s.position !== "MECH" || s.isOjt || s.staffId % 3 !== 0) return null;
  const promotionStatus = (["READY_FOR_CS", "NEEDS_TRAINING", "PENDING_QA_ASSESSMENT", "NO_TYPE_RATING", "CAT_A"] as const)[(s.staffId / 3) % 5];
  const b2 = s.staffId % 4 === 0;
  return { promotionStatus, subcategory: promotionStatus === "CAT_A" ? "CAT_A" : b2 ? "B2" : "B1.1", category: b2 ? "B2" : "B1" };
}

const cellCache = new Map<number, Record<string, T.AmelCell>>();
/** Type × engine cells of the AMEL matrix */
export function cells(s: MockStaff): Record<string, T.AmelCell> {
  const hit = cellCache.get(s.staffId);
  if (hit) return hit;
  const out: Record<string, T.AmelCell> = {};
  const amel = mechAmel(s);
  const rated = s.position === "CS" ? COLS.filter((c) => s.typeRatings.includes(c.type)) : amel && !["NO_TYPE_RATING", "CAT_A"].includes(amel.promotionStatus) ? COLS.filter((c) => c.group === (s.staffId % 2 ? "A320_FAMILY" : "B737_FAMILY")) : [];
  rated.forEach((c, i) => {
    const validTo = i === 0 && s.staffId % 11 === 0 ? addDays(today(), 40) : i === 1 && s.staffId % 47 === 0 ? addDays(today(), -20) : days(s, c.id, 120, 1400);
    out[c.id] = { category: amel ? amel.category : s.licenseCategories.join("+"), status: statusOf(validTo), validTo, authorized: s.position === "CS" };
  });
  cellCache.set(s.staffId, out);
  return out;
}
export const colIndex = (id: string) => COLS.findIndex((c) => c.id === id);
export const authId = (s: MockStaff, colId: string) => s.staffId * 1000 + 100 + colIndex(colId);

export interface CustomerAuth {
  id: number;
  airline: string;
  type: string;
  engine: string;
  status: T.QualCellStatus;
  validTo: string | null;
}
const custCache = new Map<number, CustomerAuth[]>();
export function customerAuths(s: MockStaff): CustomerAuth[] {
  const hit = custCache.get(s.staffId);
  if (hit) return hit;
  const out: CustomerAuth[] = [];
  if (s.position === "CS")
    for (const a of AIRLINES.filter((x) => x.status === "CURRENT" && STATION_PROFILES[s.stationCode].airlines.includes(x.code))) {
      if (s.customerAuths && !s.customerAuths.includes(a.code)) continue;
      const r = rng(`cust|${s.staffId}|${a.code}`);
      if (!r.chance(a.approvalRequired ? 0.15 : 0.55)) continue;
      for (const c of COLS.filter((x) => a.fleet.includes(x.type))) {
        const id = s.staffId * 1000 + 200 + AIRLINES.indexOf(a) * COLS.length + colIndex(c.id);
        const cell = cells(s)[c.id];
        if (!cell) {
          if (s.staffId % 19 === 0 && r.chance(0.3)) out.push({ id, airline: a.code, type: c.type, engine: c.engine, status: "NO_TYPE_RATING", validTo: addDays(today(), 400) });
          continue;
        }
        const first = !out.length;
        if (s.staffId % 14 === 0 && first) out.push({ id, airline: a.code, type: c.type, engine: c.engine, status: "PENDING", validTo: null });
        else {
          const validTo = first && s.staffId % 9 === 0 ? addDays(today(), (s.staffId % 5) * 16 + 12) : first && s.staffId % 41 === 0 ? addDays(today(), -8) : days(s, `${a.code}${c.id}`, 130, 700);
          out.push({ id, airline: a.code, type: c.type, engine: c.engine, status: statusOf(validTo), validTo });
        }
      }
    }
  custCache.set(s.staffId, out);
  return out;
}

export const canUse = (s: MockStaff, colId: string, category?: string) => {
  const c = cells(s)[colId];
  return !!c && c.authorized && usable(c.status) && trainingOk(s) && (!category || c.category.split("+").includes(category));
};
export const fullyQualified = (s: MockStaff) => COLS.some((c) => canUse(s, c.id));

/** Everything of a person that has expired or expires soon */
export function expiries(s: MockStaff): (Pick<T.Qualification, "id" | "kind"> & { validTo: string; status: T.QualCellStatus; code: string; trainingCode?: string; airlineCode?: string; aircraftTypeCode?: string; engineCode?: string })[] {
  const soon = (x: { status: T.QualCellStatus; validTo: string | null }) => x.status === "EXPIRING" || x.status === "EXPIRED";
  return [
    ...trainings(s).filter(soon).map((t) => ({ id: t.id, kind: "TRAINING" as const, validTo: t.validTo, status: t.status, code: t.code, trainingCode: t.code })),
    ...customerAuths(s).filter(soon).map((c) => ({ id: c.id, kind: "CUSTOMER_AUTH" as const, validTo: c.validTo!, status: c.status, code: `${c.airline} ${c.type}`, airlineCode: c.airline, aircraftTypeCode: c.type, engineCode: c.engine })),
    ...(s.position === "CS" ? Object.entries(cells(s)).filter(([, c]) => soon(c)).map(([id, c]) => ({ id: authId(s, id), kind: "COMPANY_AUTH" as const, validTo: c.validTo!, status: c.status, code: COLS[colIndex(id)].type, aircraftTypeCode: COLS[colIndex(id)].type, engineCode: COLS[colIndex(id)].engine })) : []),
  ].sort((a, b) => a.validTo.localeCompare(b.validTo));
}

export const compare = (actual: number, minimum: number | null): T.ComparisonStatus => (minimum === null ? "NO_MINIMUM" : actual < minimum ? "SHORT" : actual - minimum <= 1 ? "TIGHT" : "ENOUGH");

// ── Capability per type × engine ───────────────────────────

export function capability(colId: string, cs: MockStaff[], mech: MockStaff[]): { capability: T.EngineCapability["capability"]; minimum: T.EngineCapability["minimum"]; comparison: T.EngineCapability["comparison"] } {
  const has = (cat: string) => cs.filter((s) => canUse(s, colId, cat));
  const b1 = has("B1");
  const b2 = has("B2");
  const unique = cs.filter((s) => canUse(s, colId));
  const col = COLS[colIndex(colId)];
  // Minimum near the real number, so that every state can be seen
  const f = [0.6, 0.75, 0.95, 1.12, 0.7, 0][colIndex(colId) % 6];
  const minimum = !f || !unique.length ? null : { b1: Math.max(1, Math.round(b1.length * f)), b2: Math.max(1, Math.round(b2.length * f)), combined: Math.max(1, Math.round(unique.length * f)) };
  return {
    capability: {
      b1: b1.length, b2: b2.length, both: b1.length + b2.length - unique.length, unique: unique.length,
      customerAuth: unique.filter((s) => customerAuths(s).some((c) => c.type === col.type && c.engine === col.engine && usable(c.status))).length,
      mechWithAmel: mech.filter((s) => cells(s)[colId]).length,
      expiring: unique.filter((s) => expiries(s).some((e) => e.status === "EXPIRING")).length,
    },
    minimum,
    comparison: { b1: compare(b1.length, minimum?.b1 ?? null), b2: compare(b2.length, minimum?.b2 ?? null), combined: compare(unique.length, minimum?.combined ?? null) },
  };
}

