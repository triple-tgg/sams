/**
 * Mock data for the Flight Roster (mock mode only, NEXT_PUBLIC_ROSTER_MOCK=1).
 *
 * Everything is generated from fixed seeds, so the same station + date always gives the same
 * schedule, people and assignments. Flights are placed on real dates around "now", and the
 * phase (incoming / on ground / awaiting THF / completed) is worked out from the current time
 * on every read, so the boards look live.
 *
 * All airlines, registrations and people are made up.
 */
import { MOCK_ME, MOCK_STATIONS } from "../me/mock";
import { stationLocalToUtc, stationToday, toStationDate } from "@/lib/roster/time";
import type { CheckResult, Station } from "../common/types";
import type {
  AirlineStatus,
  Assignment,
  AssignmentChange,
  AssignmentLevel,
  AssignmentRole,
  FlightDayException,
  ForecastRun,
  LicenseCategory,
  OpsOverride,
  SavedView,
  SegmentKind,
  SegmentRequirement,
  ServiceStatus,
  ServiceStatusProposal,
  SolverProposal,
  StaffPosition,
  WorkType,
} from "./types";

export { MOCK_ME, MOCK_STATIONS };

// ── Seeded random ───────────────────────────────────────────

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32: small deterministic PRNG */
export function rng(seed: string) {
  let a = hashString(seed);
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    pick: <T>(items: readonly T[]) => items[Math.floor(next() * items.length)],
    chance: (p: number) => next() < p,
    weighted: <T>(items: readonly { value: T; weight: number }[]) => {
      const total = items.reduce((s, i) => s + i.weight, 0);
      let r = next() * total;
      for (const i of items) {
        r -= i.weight;
        if (r <= 0) return i.value;
      }
      return items[items.length - 1].value;
    },
  };
}

// ── Reference data ─────────────────────────────────────────

export interface MockAircraftType {
  code: string;
  familyCode: string;
  engines: string[];
  wide: boolean;
}

export const AIRCRAFT_TYPES: MockAircraftType[] = [
  { code: "A319", familyCode: "A320_FAMILY", engines: ["CFM56-5B"], wide: false },
  { code: "A320", familyCode: "A320_FAMILY", engines: ["CFM56-5B", "V2500"], wide: false },
  { code: "A321", familyCode: "A320_FAMILY", engines: ["V2500", "PW1100G"], wide: false },
  { code: "B737", familyCode: "B737_FAMILY", engines: ["CFM56-7B"], wide: false },
  { code: "B738", familyCode: "B737_FAMILY", engines: ["CFM56-7B"], wide: false },
  { code: "B38M", familyCode: "B737_FAMILY", engines: ["LEAP-1B"], wide: false },
  { code: "A330", familyCode: "A330_FAMILY", engines: ["Trent 700"], wide: true },
  { code: "A350", familyCode: "A350_FAMILY", engines: ["Trent XWB"], wide: true },
  { code: "B787", familyCode: "B787_FAMILY", engines: ["GEnx-1B", "Trent 1000"], wide: true },
  { code: "ATR72", familyCode: "ATR_FAMILY", engines: ["PW127M"], wide: false },
];

export const typeByCode = (code: string) => AIRCRAFT_TYPES.find((t) => t.code === code);
export const familyOf = (code: string | undefined) => (code ? typeByCode(code)?.familyCode : undefined);

export interface MockAirline {
  code: string;
  /** Flight number prefix */
  prefix: string;
  name: string;
  status: AirlineStatus;
  /** Contract types = the types it flies */
  fleet: string[];
  regPrefix: string;
  countryName: string;
  approvalRequired: boolean;
  weight: number;
}

// Fictional airlines (codes start with X so they never match a real carrier)
export const AIRLINES: MockAirline[] = [
  { code: "XLA", prefix: "XL", name: "Lotus Air", status: "CURRENT", fleet: ["A320", "A321"], regPrefix: "HS", countryName: "Thailand", approvalRequired: false, weight: 12 },
  { code: "XMB", prefix: "XM", name: "Monsoon Bay Airways", status: "CURRENT", fleet: ["B738", "B38M"], regPrefix: "9M", countryName: "Malaysia", approvalRequired: false, weight: 11 },
  { code: "XRV", prefix: "XR", name: "Riverline", status: "CURRENT", fleet: ["A320", "A321", "A350"], regPrefix: "VT", countryName: "India", approvalRequired: false, weight: 10 },
  { code: "XKD", prefix: "XK", name: "Kinnaree Airlines", status: "CURRENT", fleet: ["A320", "A319"], regPrefix: "RP", countryName: "Philippines", approvalRequired: false, weight: 7 },
  { code: "XPN", prefix: "XP", name: "Pacific Nimbus", status: "CURRENT", fleet: ["A321", "B787"], regPrefix: "RP", countryName: "Philippines", approvalRequired: false, weight: 6 },
  { code: "XSG", prefix: "XS", name: "Saffron Gulf Air", status: "CURRENT", fleet: ["B738", "B787", "A330"], regPrefix: "VT", countryName: "India", approvalRequired: false, weight: 6 },
  { code: "XTA", prefix: "XT", name: "Tara Air", status: "CURRENT", fleet: ["A319"], regPrefix: "A5", countryName: "Bhutan", approvalRequired: true, weight: 3 },
  { code: "XBH", prefix: "XB", name: "Bhumi Air", status: "CURRENT", fleet: ["ATR72", "A320"], regPrefix: "HS", countryName: "Thailand", approvalRequired: false, weight: 5 },
  { code: "XCL", prefix: "XC", name: "Coral Link", status: "CURRENT", fleet: ["A320", "A321"], regPrefix: "PK", countryName: "Indonesia", approvalRequired: false, weight: 6 },
  { code: "XDW", prefix: "XD", name: "Dawn Wings", status: "CURRENT", fleet: ["A350", "A330"], regPrefix: "B", countryName: "Taiwan", approvalRequired: false, weight: 3 },
  { code: "XEA", prefix: "XE", name: "Emerald Atoll Air", status: "PLANNING", fleet: ["A320"], regPrefix: "8Q", countryName: "Maldives", approvalRequired: true, weight: 2 },
  { code: "XHA", prefix: "XH", name: "Highland Air", status: "DISCUSSING", fleet: ["B737"], regPrefix: "9N", countryName: "Nepal", approvalRequired: true, weight: 1 },
];

export const airlineByCode = (code: string) => AIRLINES.find((a) => a.code === code);

interface StationProfile {
  /** Turnarounds on an average day */
  flightsPerDay: number;
  airlines: string[];
  /** People per team (4 teams on a D D N N O O O O cycle) */
  cs: number;
  mech: number;
  ojt: number;
  stands: string[];
}

const ALL = AIRLINES.map((a) => a.code);

export const STATION_PROFILES: Record<string, StationProfile> = {
  BKK: { flightsPerDay: 66, airlines: ALL, cs: 10, mech: 8, ojt: 1, stands: ["C1", "C2", "C3", "C5", "D1", "D2", "D4", "E1", "E3", "E5", "112", "114", "116"] },
  HKT: { flightsPerDay: 22, airlines: ["XLA", "XMB", "XRV", "XKD", "XPN", "XBH", "XCL"], cs: 4, mech: 4, ojt: 1, stands: ["1", "2", "3", "5", "7", "9"] },
  CNX: { flightsPerDay: 14, airlines: ["XLA", "XMB", "XBH", "XCL", "XKD"], cs: 3, mech: 3, ojt: 0, stands: ["11", "12", "14", "15"] },
  DMK: { flightsPerDay: 10, airlines: ["XLA", "XBH", "XMB", "XCL"], cs: 2, mech: 1, ojt: 0, stands: ["21", "22", "23", "24"] },
  HDY: { flightsPerDay: 4, airlines: ["XLA", "XBH"], cs: 1, mech: 1, ojt: 0, stands: ["1", "2"] },
  KBV: { flightsPerDay: 5, airlines: ["XLA", "XMB", "XBH"], cs: 1, mech: 1, ojt: 0, stands: ["1", "2", "3"] },
  CEI: { flightsPerDay: 3, airlines: ["XLA", "XBH"], cs: 1, mech: 1, ojt: 0, stands: ["1", "2"] },
  // FUK is SETUP (go-live 2027): no flights, no people
};

const ROUTES = ["SIN", "KUL", "HKG", "MNL", "CGK", "DEL", "BOM", "PBH", "MLE", "KTM", "TPE", "CEB", "PEN", "RGN", "DAC"];

export const stationIndex = (code: string) => MOCK_STATIONS.findIndex((s) => s.code === code);
export const stationByCode = (code: string): Station | undefined => MOCK_STATIONS.find((s) => s.code === code);
export const tzOf = (code: string) => stationByCode(code)?.timezone ?? "Asia/Bangkok";

// ── Dates and shifts ───────────────────────────────────────

export const nowMs = () => Date.now();
export const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
export const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
export const ms = (isoStr: string) => Date.parse(isoStr);
export const addMin = (isoStr: string, minutes: number) => iso(ms(isoStr) + minutes * 60000);

export const dayNumber = (date: string) => Math.floor(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86400000);
export const fromDayNumber = (dn: number) => new Date(dn * 86400000).toISOString().slice(0, 10);
export const addDays = (date: string, days: number) => fromDayNumber(dayNumber(date) + days);
export const todayAt = (stationCode: string) => stationToday(tzOf(stationCode));

/** 8-day team cycle: D D N N O O O O, teams offset by 2 days so one team is on D and one on N every day */
const CYCLE = ["D", "D", "N", "N", "O", "O", "O", "O"] as const;
export type ShiftCode = "D" | "N" | "O";
const mod = (a: number, n: number) => ((a % n) + n) % n;

export const teamShift = (teamNo: number, date: string): ShiftCode => CYCLE[mod(dayNumber(date) + 2 * teamNo, 8)];
export const teamOn = (date: string, code: "D" | "N") => [0, 1, 2, 3].find((t) => teamShift(t, date) === code)!;

export const SHIFT_TIMES = { D: { start: "07:00", end: "19:00" }, N: { start: "19:00", end: "07:00" } } as const;
export const TEAM_NAMES = ["A", "B", "C", "D"];

/** Which shift (station date + D/N) a UTC moment falls in */
export function shiftAt(stationCode: string, utc: string): { date: string; code: "D" | "N" } {
  const tz = tzOf(stationCode);
  const localDate = toStationDate(utc, tz);
  const startD = ms(stationLocalToUtc(localDate, "07:00", tz));
  const startN = ms(stationLocalToUtc(localDate, "19:00", tz));
  const t = ms(utc);
  if (t >= startD && t < startN) return { date: localDate, code: "D" };
  if (t >= startN) return { date: localDate, code: "N" };
  return { date: addDays(localDate, -1), code: "N" };
}

/** UTC start / end of a shift */
export function shiftWindow(stationCode: string, date: string, code: "D" | "N"): { start: string; end: string } {
  const tz = tzOf(stationCode);
  const start = stationLocalToUtc(date, SHIFT_TIMES[code].start, tz);
  return { start, end: addMin(start, 12 * 60) };
}

/** First date of the team's D D N N block that contains `date`, or the next one when the team is off */
export function blockStart(teamNo: number, date: string): string {
  const idx = mod(dayNumber(date) + 2 * teamNo, 8);
  return idx < 4 ? addDays(date, -idx) : addDays(date, 8 - idx);
}

export const blockIdOf = (stationCode: string, teamNo: number, start: string) =>
  (stationIndex(stationCode) + 1) * 10_000_000 + teamNo * 1_000_000 + dayNumber(start);

export function decodeBlockId(blockId: number) {
  const stationCode = MOCK_STATIONS[Math.floor(blockId / 10_000_000) - 1]?.code;
  const teamNo = Math.floor(blockId / 1_000_000) % 10;
  const start = fromDayNumber(blockId % 1_000_000);
  return stationCode ? { stationCode, teamNo, start } : null;
}

// ── People ─────────────────────────────────────────────────

export interface MockStaff {
  staffId: number;
  employeeNo: string;
  shortName: string;
  nameEn: string;
  nameTh: string;
  position: StaffPosition;
  licenseCategories: LicenseCategory[];
  stationCode: string;
  teamNo: number;
  teamId: number;
  isOjt: boolean;
  typeRatings: string[];
  /** null = authorised for every airline */
  customerAuths: string[] | null;
  /** Mock trigger: always fails the rest check (gate 6) */
  restShort: boolean;
  licenseNo: string | null;
  mentorId?: number;
  shiftRestriction?: "D_ONLY";
  /** Mock trigger kind, for the report / tests */
  trigger?: "REST_SHORT" | "NO_TYPE_RATING" | "PARTIAL_TYPE_RATING" | "NO_CUSTOMER_AUTH";
}

const FIRST = [
  ["Anan", "อนันต์"], ["Boonmee", "บุญมี"], ["Chanida", "ชนิดา"], ["Decha", "เดชา"], ["Ekachai", "เอกชัย"],
  ["Fah", "ฟ้า"], ["Ganya", "กัญญา"], ["Harit", "หฤษฎ์"], ["Itsara", "อิสระ"], ["Jirapat", "จิรภัทร"],
  ["Kanok", "กนก"], ["Lamai", "ละไม"], ["Manop", "มานพ"], ["Naree", "นารี"], ["Ornanong", "อรอนงค์"],
  ["Pakorn", "ปกรณ์"], ["Rattana", "รัตนา"], ["Somkiat", "สมเกียรติ"], ["Thida", "ธิดา"], ["Udom", "อุดม"],
  ["Wipa", "วิภา"], ["Yuttana", "ยุทธนา"], ["Kasem", "เกษม"], ["Prapai", "ประไพ"], ["Sakda", "ศักดา"],
  ["Nuan", "นวล"], ["Chalerm", "เฉลิม"], ["Duangjai", "ดวงใจ"], ["Pichit", "พิชิต"], ["Saowalak", "เสาวลักษณ์"],
];
// Invented surnames (not taken from real staff lists)
const LAST = [
  ["Mockhanit", "ม็อกคานิต"], ["Samplechai", "แซมเปิลชัย"], ["Testaree", "เทสต์อารี"], ["Demowong", "เดโมวงศ์"],
  ["Pretendsri", "พรีเทนด์ศรี"], ["Fictakul", "ฟิกตะกุล"], ["Dummyrat", "ดัมมี่รัตน์"], ["Sandboxsuk", "แซนด์บ็อกซ์สุข"],
  ["Placeyot", "เพลซยศ"], ["Imaginon", "อิมาจินนท์"],
];

const STAFF_CACHE = new Map<string, MockStaff[]>();

/** People of a station, generated once per station */
export function staffOf(stationCode: string): MockStaff[] {
  const cached = STAFF_CACHE.get(stationCode);
  if (cached) return cached;
  const prof = STATION_PROFILES[stationCode];
  const out: MockStaff[] = [];
  if (prof) {
    const r = rng(`staff|${stationCode}`);
    const sIdx = stationIndex(stationCode);
    let n = 0;
    const name = () => {
      const f = FIRST[(n * 7 + sIdx * 3) % FIRST.length];
      const l = LAST[(n * 3 + sIdx) % LAST.length];
      return { nameEn: `${f[0]} ${l[0]}`, nameTh: `${f[1]} ${l[1]}`, shortName: `${f[0]} ${l[0][0]}.` };
    };
    for (let t = 0; t < 4; t++) {
      const teamId = (sIdx + 1) * 10 + t + 1;
      const add = (position: StaffPosition, lic: LicenseCategory[], isOjt: boolean) => {
        n++;
        const staffId = 2000 + sIdx * 100 + n;
        const ratings: string[] = [];
        if (position === "CS") {
          if (r.chance(0.9)) ratings.push("A319", "A320", "A321");
          if (r.chance(0.7)) ratings.push("B737", "B738", "B38M");
          if (r.chance(0.4)) ratings.push("ATR72");
          if (r.chance(0.5)) ratings.push("A330");
          if (r.chance(0.5)) ratings.push("A350");
          if (r.chance(0.5)) ratings.push("B787");
          if (!ratings.length) ratings.push("A320", "A321");
        }
        out.push({
          staffId,
          employeeNo: `E${stationCode}${String(n).padStart(3, "0")}`,
          ...name(),
          position,
          licenseCategories: lic,
          stationCode,
          teamNo: t,
          teamId,
          isOjt,
          typeRatings: ratings,
          customerAuths: null,
          restShort: false,
          licenseNo: position === "CS" ? `66-${lic.join("")}-${1000 + staffId % 1000}` : null,
        });
        return out[out.length - 1];
      };
      // CS mix per team: B1, B1+B2, B2
      const csList: MockStaff[] = [];
      for (let i = 0; i < prof.cs; i++) {
        const lic: LicenseCategory[] = i % 3 === 1 ? ["B1", "B2"] : i % 3 === 2 && prof.cs > 2 ? ["B2"] : ["B1"];
        csList.push(add("CS", lic, false));
      }
      for (let i = 0; i < prof.mech; i++) add("MECH", [], false);
      for (let i = 0; i < prof.ojt; i++) {
        const o = add("MECH", [], true);
        o.mentorId = csList[0]?.staffId;
        o.shiftRestriction = "D_ONLY";
      }
      // One rule trigger per team on bigger stations (documented in the mock report)
      const trig = prof.cs >= 3 ? csList[csList.length - 1] : undefined;
      if (trig) {
        const kind = (["REST_SHORT", "NO_TYPE_RATING", "PARTIAL_TYPE_RATING", "NO_CUSTOMER_AUTH"] as const)[t];
        trig.trigger = kind;
        if (kind === "REST_SHORT") trig.restShort = true;
        if (kind === "NO_TYPE_RATING") trig.typeRatings = ["ATR72"];
        if (kind === "PARTIAL_TYPE_RATING") trig.typeRatings = ["A320"];
        if (kind === "NO_CUSTOMER_AUTH") trig.customerAuths = ALL.filter((c) => c !== "XLA" && c !== "XMB");
      }
    }
  }
  STAFF_CACHE.set(stationCode, out);
  return out;
}

export const allStaff = () => Object.keys(STATION_PROFILES).flatMap(staffOf);
export const staffById = (id: number) => allStaff().find((s) => s.staffId === id);

// ── Schedule (repeating series per station) ────────────────

export interface MockSeries {
  idx: number;
  airlineCode: string;
  arrivalFlightNo: string;
  departureFlightNo: string;
  typeCodes: string[];
  localTime: string;
  groundMin: number;
  overnight: boolean;
  departLocalTime?: string;
  workType: WorkType;
  routeFrom: string;
  routeTo: string;
  /** Chance it operates on a given day */
  operates: number;
}

const SERIES_CACHE = new Map<string, MockSeries[]>();

const HOUR_WEIGHTS = [1, 1, 1, 1, 1, 2, 4, 5, 4, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 5, 5, 4, 3, 2].map((weight, value) => ({ value, weight }));

export function seriesOf(stationCode: string): MockSeries[] {
  const cached = SERIES_CACHE.get(stationCode);
  if (cached) return cached;
  const prof = STATION_PROFILES[stationCode];
  const out: MockSeries[] = [];
  if (prof) {
    const r = rng(`series|${stationCode}`);
    const airlines = AIRLINES.filter((a) => prof.airlines.includes(a.code));
    const count = Math.round(prof.flightsPerDay / 0.93);
    const used = new Set<string>();
    for (let idx = 0; idx < count; idx++) {
      const airline = r.weighted(airlines.map((a) => ({ value: a, weight: a.weight })));
      let num = r.int(50, 480) * 2;
      while (used.has(`${airline.prefix}${num}`)) num += 2;
      used.add(`${airline.prefix}${num}`);
      const type = typeByCode(r.pick(airline.fleet))!;
      // Some A320-family flights are planned as "A320 or A321" (partial type match case)
      const typeCodes = type.familyCode === "A320_FAMILY" && r.chance(0.12) ? ["A320", "A321"] : [type.code];
      const hour = r.weighted(HOUR_WEIGHTS);
      const overnight = hour >= 20 && r.chance(0.3);
      const workType: WorkType = overnight
        ? "NIGHTSTOP"
        : r.chance(0.03)
          ? "MARSHALLING"
          : r.chance(0.02)
            ? "TOWING"
            : r.chance(0.02)
              ? "ON_CALL"
              : "FULL_CRS";
      const from = r.pick(ROUTES);
      out.push({
        idx,
        airlineCode: airline.code,
        arrivalFlightNo: `${airline.prefix}${num + 1}`,
        departureFlightNo: `${airline.prefix}${num}`,
        typeCodes,
        localTime: `${String(hour).padStart(2, "0")}:${String(r.int(0, 11) * 5).padStart(2, "0")}`,
        groundMin: type.wide ? r.int(18, 30) * 5 : r.int(9, 18) * 5,
        overnight,
        departLocalTime: overnight ? `0${r.int(5, 7)}:${String(r.int(0, 11) * 5).padStart(2, "0")}` : undefined,
        workType,
        routeFrom: from,
        routeTo: from,
        operates: r.chance(0.85) ? 0.98 : 0.6,
      });
    }
  }
  SERIES_CACHE.set(stationCode, out);
  return out;
}

// ── Store ──────────────────────────────────────────────────

export interface MockFlight {
  flightId: number;
  stationCode: string;
  /** Station date of the STA */
  date: string;
  idx: number;
  airlineCode: string;
  arrivalFlightNo: string;
  departureFlightNo: string;
  aircraftTypeCodes: string[];
  engineCode?: string;
  registration?: string;
  sta: string;
  std: string;
  arrDelayMin: number;
  depDelayMin: number;
  /** Minutes after ATD the THF gets attached; null = still waiting */
  thfLagMin: number | null;
  airlineStatus: AirlineStatus;
  serviceStatus: ServiceStatus;
  workType: WorkType;
  isOvernight: boolean;
  stand?: string;
  routeFrom?: string;
  routeTo?: string;
  aog: boolean;
  aogEventId?: number;
  opsOverride: OpsOverride | null;
  thfManual: { lineMaintenancesId: number; thfNo: string; attachedAt: string; attachedBy: number } | null;
  thfDetached: boolean;
  note?: string;
  rowVersion: number;
  source: "AOG" | "PLATFORM";
  syncedAt: string;
  lastEditedBy?: number;
  lastEditedAt?: string;
}

export interface MockSegment {
  segmentId: number;
  flightId: number;
  kind: SegmentKind;
  startAt: string;
  endAt: string;
  requirement: SegmentRequirement;
}

export interface MockAssignment extends Assignment {
  active: boolean;
}

export interface MockStore {
  days: Set<string>;
  flights: Map<number, MockFlight>;
  flightsByDay: Map<string, number[]>;
  segments: Map<number, MockSegment>;
  segmentsByFlight: Map<number, number[]>;
  assignments: Map<number, MockAssignment>;
  bySegment: Map<number, number[]>;
  byStaff: Map<number, number[]>;
  exceptions: FlightDayException[];
  proposals: Map<number, ServiceStatusProposal>;
  changes: AssignmentChange[];
  solver: Map<number, { proposal: SolverProposal; version: number; createdAt: number }>;
  confirmedBlocks: Map<number, { at: string; by: number; dates: string[] | null }>;
  savedViews: SavedView[];
  forecastRuns: Map<number, { run: ForecastRun; createdAt: number; stationCode: string }>;
  /** Bumped on every write; part of dataVersion */
  version: number;
  seq: number;
  seeded: Set<string>;
}

const newStore = (): MockStore => ({
  days: new Set(),
  flights: new Map(),
  flightsByDay: new Map(),
  segments: new Map(),
  segmentsByFlight: new Map(),
  assignments: new Map(),
  bySegment: new Map(),
  byStaff: new Map(),
  exceptions: [],
  proposals: new Map(),
  changes: [],
  solver: new Map(),
  confirmedBlocks: new Map(),
  savedViews: [
    {
      viewId: 1,
      scope: "FLIGHT_ROSTER",
      name: "Short-staffed A320 family",
      filter: { aircraftFamilyCodes: ["A320_FAMILY"], shortStaffedOnly: true },
      isDefault: false,
      searchAlias: "A320 short",
    },
  ],
  forecastRuns: new Map(),
  version: 1,
  seq: 500_000_000_000,
  seeded: new Set(),
});

export let store: MockStore = newStore();

/** Tests: start again from the seeds */
export function resetMockStore() {
  store = newStore();
}

export const nextId = () => ++store.seq;

const push = <K, V>(map: Map<K, V[]>, key: K, value: V) => {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
};

export function addAssignmentToStore(a: MockAssignment) {
  store.assignments.set(a.assignmentId, a);
  push(store.bySegment, a.segmentId, a.assignmentId);
  push(store.byStaff, a.staffId, a.assignmentId);
}

/** Moves an assignment to another person, keeping the indexes right */
export function setAssignmentStaff(a: MockAssignment, staffId: number) {
  const old = store.byStaff.get(a.staffId);
  if (old) store.byStaff.set(a.staffId, old.filter((id) => id !== a.assignmentId));
  a.staffId = staffId;
  push(store.byStaff, staffId, a.assignmentId);
}

export const activeAssignmentsOfSegment = (segmentId: number) =>
  (store.bySegment.get(segmentId) ?? []).map((id) => store.assignments.get(id)!).filter((a) => a.active);

export const activeAssignmentsOfStaff = (staffId: number) =>
  (store.byStaff.get(staffId) ?? []).map((id) => store.assignments.get(id)!).filter((a) => a.active);

export const segmentsOfFlight = (flightId: number) =>
  (store.segmentsByFlight.get(flightId) ?? []).map((id) => store.segments.get(id)!);

// ── Flight ids ─────────────────────────────────────────────

/** flightId = station(1 digit) · yyMMdd · series idx (3 digits), e.g. 1261207012 */
export const flightIdOf = (stationCode: string, date: string, idx: number) =>
  (stationIndex(stationCode) + 1) * 1_000_000_000 + Number(date.slice(2).replace(/-/g, "")) * 1000 + idx;

export function decodeFlightId(flightId: number) {
  const stationCode = MOCK_STATIONS[Math.floor(flightId / 1_000_000_000) - 1]?.code;
  const yymmdd = String(Math.floor((flightId % 1_000_000_000) / 1000)).padStart(6, "0");
  if (!stationCode) return null;
  return { stationCode, date: `20${yymmdd.slice(0, 2)}-${yymmdd.slice(2, 4)}-${yymmdd.slice(4, 6)}`, idx: flightId % 1000 };
}

/** Assignments are generated up to this many days ahead (the 30-day forecast) */
export const FORECAST_DAYS = 30;

const emptyCheck = (): CheckResult => ({ outcome: "PASS", ruleSetVersion: RULE_SET_VERSION, checkedAt: nowIso(), items: [] });
export const RULE_SET_VERSION = "MOCK-2026.12-v1";

// ── Day generation ─────────────────────────────────────────

export type GenerateHook = (stationCode: string, date: string) => void;
let afterGenerate: GenerateHook | null = null;
/** mock.ts plugs the assignment generator in here (it needs the mock rule check) */
export const setAfterGenerate = (hook: GenerateHook) => {
  afterGenerate = hook;
};

const dayKey = (stationCode: string, date: string) => `${stationCode}|${date}`;

/** Makes sure the flights (and assignments) of a station date exist */
export function ensureDay(stationCode: string, date: string, withPreviousDay = true) {
  const key = dayKey(stationCode, date);
  if (store.days.has(key)) return;
  store.days.add(key);
  // The previous day first (one level only), so overnight releases on this morning are known
  const prev = addDays(date, -1);
  if (withPreviousDay && !store.days.has(dayKey(stationCode, prev))) ensureDay(stationCode, prev, false);
  generateFlights(stationCode, date);
  afterGenerate?.(stationCode, date);
}

export const flightsOfDay = (stationCode: string, date: string) => {
  ensureDay(stationCode, date);
  return (store.flightsByDay.get(dayKey(stationCode, date)) ?? []).map((id) => store.flights.get(id)!);
};

export function getFlight(flightId: number): MockFlight | undefined {
  const d = decodeFlightId(flightId);
  if (d) ensureDay(d.stationCode, d.date);
  return store.flights.get(flightId);
}

function generateFlights(stationCode: string, date: string) {
  const series = seriesOf(stationCode);
  if (!series.length) return;
  const tz = tzOf(stationCode);
  const prof = STATION_PROFILES[stationCode];
  const today = todayAt(stationCode);
  const r = rng(`day|${stationCode}|${date}`);
  const ids: number[] = [];

  for (const s of series) {
    if (!r.chance(s.operates)) continue;
    const airline = airlineByCode(s.airlineCode)!;
    const flightId = flightIdOf(stationCode, date, s.idx);
    const sta = stationLocalToUtc(date, s.localTime, tz);
    const std = s.overnight ? stationLocalToUtc(addDays(date, 1), s.departLocalTime!, tz) : addMin(sta, s.groundMin);
    const typeCode = s.typeCodes[0];
    const type = typeByCode(typeCode)!;
    const late = r.chance(0.14);
    const flight: MockFlight = {
      flightId,
      stationCode,
      date,
      idx: s.idx,
      airlineCode: s.airlineCode,
      arrivalFlightNo: s.arrivalFlightNo,
      departureFlightNo: s.departureFlightNo,
      aircraftTypeCodes: [...s.typeCodes],
      engineCode: r.pick(type.engines),
      sta,
      std,
      arrDelayMin: late ? r.int(3, 12) * 5 : r.chance(0.3) ? r.int(-2, 2) * 5 : 0,
      depDelayMin: late ? r.int(3, 10) * 5 : r.chance(0.1) ? r.int(1, 4) * 5 : 0,
      thfLagMin: r.int(1, 7) * 5,
      airlineStatus: airline.status,
      serviceStatus: r.chance(0.02) ? "AD_HOC" : "SERVICED",
      workType: s.workType,
      isOvernight: s.overnight,
      stand: r.pick(prof.stands),
      routeFrom: s.routeFrom,
      routeTo: s.routeTo,
      aog: false,
      opsOverride: null,
      thfManual: null,
      thfDetached: false,
      rowVersion: 1,
      source: "AOG",
      syncedAt: iso(Math.min(nowMs(), ms(stationLocalToUtc(date, "06:00", tz))) - 30 * 60000),
    };
    store.flights.set(flightId, flight);
    ids.push(flightId);
  }

  // Registrations: reuse an aircraft of the same airline once it has left (+40 min), like a real rotation
  const fleets = new Map<string, { reg: string; freeAt: number }[]>();
  for (const f of ids.map((id) => store.flights.get(id)!).sort((a, b) => a.sta.localeCompare(b.sta))) {
    const airline = airlineByCode(f.airlineCode)!;
    const pool = fleets.get(airline.code) ?? [];
    fleets.set(airline.code, pool);
    let ac = pool.find((p) => p.freeAt <= ms(f.sta));
    if (!ac) {
      const n = pool.length;
      const letters = String.fromCharCode(65 + (hashString(stationCode) + n * 5) % 26, 65 + (n * 7 + 3) % 26);
      ac = { reg: `${airline.regPrefix}-X${letters}`, freeAt: 0 };
      pool.push(ac);
    }
    f.registration = ac.reg;
    ac.freeAt = ms(f.std) + 40 * 60000;
  }

  // Day-level specials (deterministic per station date)
  if (ids.length) {
    const flights = ids.map((id) => store.flights.get(id)!);
    const sr = rng(`specials|${stationCode}|${date}`);
    const pickOne = (pred: (f: MockFlight) => boolean) => {
      const list = flights.filter(pred);
      return list.length ? sr.pick(list) : undefined;
    };
    const plain = (f: MockFlight) => f.airlineStatus === "CURRENT" && f.serviceStatus === "SERVICED" && !f.isOvernight && f.workType === "FULL_CRS";

    // A cancellation and a not-serviced flight on the bigger stations
    if (ids.length >= 10) {
      const c = pickOne(plain);
      if (c) c.airlineStatus = "CANCEL";
      const ns = pickOne(plain);
      if (ns) ns.serviceStatus = "NOT_SERVICED";
    }
    // Missing aircraft type (data issue)
    if (ids.length >= 20) {
      const d = pickOne(plain);
      if (d) d.aircraftTypeCodes = [];
    }
    if (date === today) {
      const now = nowMs();
      // Two departed flights still waiting for a THF (one on small stations)
      const departed = flights.filter((f) => plain(f) && ms(f.std) + f.depDelayMin * 60000 < now - 20 * 60000);
      for (let i = 0; i < (ids.length >= 20 ? 2 : 1) && departed.length; i++) {
        const f = departed.splice(Math.floor(sr.next() * departed.length), 1)[0];
        f.thfLagMin = null;
      }
      // An AOG aircraft on the ground (BKK, HKT)
      if (stationCode === "BKK" || stationCode === "HKT") {
        const onGround = pickOne((f) => plain(f) && ms(f.sta) < now - 30 * 60000 && ms(f.sta) > now - 6 * 3600000);
        if (onGround) {
          onGround.aog = true;
          onGround.aogEventId = 7000 + stationIndex(stationCode);
          onGround.depDelayMin = Math.max(onGround.depDelayMin, Math.round((now - ms(onGround.std)) / 60000) + 240);
        }
      }
    }
  }
  store.flightsByDay.set(dayKey(stationCode, date), ids);

  // Segments: overnight = receive + release, otherwise one full window (−10 / +10 min)
  for (const id of ids) {
    const f = store.flights.get(id)!;
    const type = typeByCode(f.aircraftTypeCodes[0] ?? "");
    const req: SegmentRequirement =
      f.workType === "ON_CALL"
        ? { b1: 0, b2: 0, mech: 0 }
        : f.workType === "MARSHALLING"
          ? { b1: 0, b2: 0, mech: 1 }
          : f.workType === "TOWING"
            ? { b1: 0, b2: 0, mech: 2 }
            : type?.wide
              ? { b1: 1, b2: 1, mech: 2 }
              : { b1: 1, b2: 0, mech: 1 };
    const eta = addMin(f.sta, f.arrDelayMin);
    const etd = addMin(f.std, f.depDelayMin);
    const segs: MockSegment[] = f.isOvernight
      ? [
          { segmentId: id * 10, flightId: id, kind: "RECEIVE", startAt: addMin(eta, -10), endAt: addMin(eta, 50), requirement: req },
          { segmentId: id * 10 + 1, flightId: id, kind: "RELEASE", startAt: addMin(etd, -80), endAt: addMin(etd, 10), requirement: req },
        ]
      : [{ segmentId: id * 10, flightId: id, kind: "FULL", startAt: addMin(eta, -10), endAt: addMin(etd, 10), requirement: req }];
    for (const s of segs) {
      store.segments.set(s.segmentId, s);
      push(store.segmentsByFlight, id, s.segmentId);
    }
  }
}

/** Level of a generated assignment */
export function generatedLevel(stationCode: string, date: string): AssignmentLevel {
  const today = todayAt(stationCode);
  if (date < today) return "ACTUAL";
  if (date === today) return "CONFIRMED";
  return "FORECAST";
}

export const makeAssignment = (
  seg: MockSegment,
  staffId: number,
  role: AssignmentRole,
  level: AssignmentLevel,
  assignmentId: number,
  checkResult: CheckResult = emptyCheck(),
): MockAssignment => ({
  assignmentId,
  segmentId: seg.segmentId,
  flightId: seg.flightId,
  staffId,
  role,
  level,
  checkResult,
  rowVersion: 1,
  active: true,
  createdAt: nowIso(),
  createdBy: "SYSTEM",
});

export const isMe = (staffId: number) => MOCK_ME.user.staffId === staffId;
