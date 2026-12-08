/**
 * FlightFilter ↔ URL query for /roster/flights, so every view and every drilldown link
 * (Today numbers, global search) share one filter (screens/01 §1 "state in the URL").
 *
 * Query keys: view, mode, date, airlines, types, families, astatus, svc, work, short, shortRoles,
 * phases, flags, q, flight (open detail panel). The station is ?station= (RosterContext).
 * Default values are left out of the URL so links stay short.
 */
import dayjs from "dayjs";
import "@/lib/dayjs";
import {
  AIRLINE_STATUSES,
  SERVICE_STATUSES,
  WORK_TYPES,
  type AirlineStatus,
  type Drilldown,
  type FlightFilter,
  type FlightFilterFlag,
  type FlightPhase,
  type ServiceStatus,
  type ShortRole,
  type WorkType,
} from "@/lib/api/roster-platform/flight-roster/types";

export type FlightView = "day" | "week" | "table" | "people" | "confirm" | "presentation";
export const FLIGHT_VIEWS: FlightView[] = ["day", "week", "table", "people", "confirm", "presentation"];
export type WeekModeParam = "heatmap" | "timeline";

/** Prototype default: everything ticked except On hold / Suspended */
export const DEFAULT_AIRLINE_STATUSES: AirlineStatus[] = ["CURRENT", "PLANNING", "DISCUSSING", "CANCEL"];
export const DEFAULT_SERVICE_STATUSES: ServiceStatus[] = [...SERVICE_STATUSES];

const PHASES: FlightPhase[] = ["INCOMING", "ON_GROUND", "AWAITING_THF", "COMPLETED"];
const FLAGS: FlightFilterFlag[] = ["DELAYED", "AOG", "OVERNIGHT_ON_GROUND", "DATA_INCOMPLETE", "CS_AS_MECH"];
const SHORT_ROLES: ShortRole[] = ["CS", "MECH"];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// ── Dates ───────────────────────────────────────────────────

export const addDays = (date: string, days: number) => dayjs.utc(date).add(days, "day").format("YYYY-MM-DD");

/** Monday–Sunday week that contains `date` (prototype "This week · 14–20 Dec") */
export function weekRange(date: string): { dateFrom: string; dateTo: string } {
  const d = dayjs.utc(date);
  const offset = (d.day() + 6) % 7; // Monday = 0
  const from = d.subtract(offset, "day");
  return { dateFrom: from.format("YYYY-MM-DD"), dateTo: from.add(6, "day").format("YYYY-MM-DD") };
}

// ── Parse ───────────────────────────────────────────────────

type ParamsLike = Pick<URLSearchParams, "get">;

const list = <T extends string>(params: ParamsLike, key: string, allowed?: readonly T[]): T[] => {
  const raw = params.get(key);
  if (!raw) return [];
  const items = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return (allowed ? items.filter((i) => allowed.includes(i as T)) : items) as T[];
};

/** A list param that has a default: missing = default, "none" = empty */
const listWithDefault = <T extends string>(params: ParamsLike, key: string, allowed: readonly T[], fallback: T[]): T[] => {
  const raw = params.get(key);
  if (raw === null) return [...fallback];
  if (raw === "none") return [];
  return list(params, key, allowed);
};

export function parseView(params: ParamsLike): FlightView {
  const v = params.get("view");
  return FLIGHT_VIEWS.includes(v as FlightView) ? (v as FlightView) : "day";
}

export function parseWeekMode(params: ParamsLike): WeekModeParam {
  return params.get("mode") === "timeline" ? "timeline" : "heatmap";
}

export interface FilterContext {
  /** Selected station; "ALL" or null = every station the user may see */
  stationCode: string | null;
  /** Today at the station, used when ?date= is missing */
  today: string;
  timeBasis: "LT" | "UTC";
  view: FlightView;
}

/** The anchor date of the page (?date=, else today) */
export const parseDate = (params: ParamsLike, today: string) => {
  const d = params.get("date");
  // Round-trip check: dayjs rolls "2026-13-45" over to a real date instead of rejecting it
  return d && DATE_RE.test(d) && dayjs.utc(d).format("YYYY-MM-DD") === d ? d : today;
};

export function filterFromParams(params: ParamsLike, ctx: FilterContext): FlightFilter {
  const date = parseDate(params, ctx.today);
  const range = ctx.view === "week" || ctx.view === "presentation" ? weekRange(date) : { dateFrom: date, dateTo: date };
  return {
    stationCodes: ctx.stationCode && ctx.stationCode !== "ALL" ? [ctx.stationCode] : [],
    dateFrom: range.dateFrom,
    dateTo: range.dateTo,
    timeBasis: ctx.timeBasis,
    airlineCodes: list(params, "airlines"),
    aircraftTypeCodes: list(params, "types"),
    aircraftFamilyCodes: list(params, "families"),
    airlineStatuses: listWithDefault(params, "astatus", AIRLINE_STATUSES, DEFAULT_AIRLINE_STATUSES),
    serviceStatuses: listWithDefault(params, "svc", SERVICE_STATUSES, DEFAULT_SERVICE_STATUSES),
    workTypes: list(params, "work", WORK_TYPES as readonly WorkType[]),
    shortStaffedOnly: params.get("short") === "1",
    shortRoles: list(params, "shortRoles", SHORT_ROLES),
    phases: list(params, "phases", PHASES),
    flags: list(params, "flags", FLAGS),
    q: params.get("q") ?? "",
  };
}

// ── Write ───────────────────────────────────────────────────

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

const setList = (params: URLSearchParams, key: string, values: readonly string[]) => {
  if (values.length) params.set(key, values.join(","));
  else params.delete(key);
};

const setListWithDefault = (params: URLSearchParams, key: string, values: readonly string[], fallback: readonly string[]) => {
  if (sameSet(values, fallback)) params.delete(key);
  else params.set(key, values.length ? values.join(",") : "none");
};

/**
 * Applies a filter patch to a copy of the current query. Only keys in the patch change.
 * `dateFrom` becomes ?date= (the week view derives its range from it); dateTo, timeBasis and
 * stationCodes are not URL state here (station = ?station=, time basis = the header switch).
 */
export function applyFilterPatch(current: URLSearchParams | string, patch: Partial<FlightFilter>): URLSearchParams {
  const params = new URLSearchParams(typeof current === "string" ? current : current.toString());
  if (patch.dateFrom !== undefined) params.set("date", patch.dateFrom);
  if (patch.airlineCodes) setList(params, "airlines", patch.airlineCodes);
  if (patch.aircraftTypeCodes) setList(params, "types", patch.aircraftTypeCodes);
  if (patch.aircraftFamilyCodes) setList(params, "families", patch.aircraftFamilyCodes);
  if (patch.airlineStatuses) setListWithDefault(params, "astatus", patch.airlineStatuses, DEFAULT_AIRLINE_STATUSES);
  if (patch.serviceStatuses) setListWithDefault(params, "svc", patch.serviceStatuses, DEFAULT_SERVICE_STATUSES);
  if (patch.workTypes) setList(params, "work", patch.workTypes);
  if (patch.shortStaffedOnly !== undefined) {
    if (patch.shortStaffedOnly) params.set("short", "1");
    else params.delete("short");
  }
  if (patch.shortRoles) setList(params, "shortRoles", patch.shortRoles);
  if (patch.phases) setList(params, "phases", patch.phases);
  if (patch.flags) setList(params, "flags", patch.flags);
  if (patch.q !== undefined) {
    if (patch.q.trim()) params.set("q", patch.q.trim());
    else params.delete("q");
  }
  return params;
}

/** Keys reset by "Reset filters" (keeps view, mode, station and date) */
export const FILTER_KEYS = ["airlines", "types", "families", "astatus", "svc", "work", "short", "shortRoles", "phases", "flags", "q"];

export function clearFilterParams(current: URLSearchParams | string): URLSearchParams {
  const params = new URLSearchParams(typeof current === "string" ? current : current.toString());
  FILTER_KEYS.forEach((k) => params.delete(k));
  return params;
}

/** Number of non-default filters (for a "Filters (3)" badge) */
export function activeFilterCount(f: FlightFilter): number {
  let n = 0;
  if (f.airlineCodes.length) n++;
  if (f.aircraftTypeCodes.length || f.aircraftFamilyCodes.length) n++;
  if (!sameSet(f.airlineStatuses, DEFAULT_AIRLINE_STATUSES)) n++;
  if (!sameSet(f.serviceStatuses, DEFAULT_SERVICE_STATUSES)) n++;
  if (f.workTypes.length) n++;
  if (f.shortStaffedOnly || f.shortRoles.length) n++;
  if (f.phases.length) n++;
  if (f.flags.length) n++;
  if (f.q) n++;
  return n;
}

// ── Drilldown → link ────────────────────────────────────────

const VIEW_PARAM: Partial<Record<Drilldown["view"], FlightView>> = {
  DAY: "day",
  WEEK: "week",
  TABLE: "table",
  PEOPLE: "people",
  CONFIRM: "confirm",
};

/**
 * Turns an API drilldown into an app path (without locale). The filter is not rebuilt in the
 * browser: it is copied from the drilldown as is (screens/01 §0.3).
 */
export function drilldownToHref(d: Drilldown, opts: { stationCode?: string | null; date?: string } = {}): string {
  const params = new URLSearchParams();
  const p = (d.params ?? {}) as Record<string, unknown>;
  const station = (p.stationCode as string | undefined) ?? opts.stationCode ?? undefined;
  const put = (key: string, value: unknown) => {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  };

  let path: string;
  switch (d.view) {
    case "TODAY":
      path = "/roster/today";
      put("station", station);
      put("panel", p.panel);
      break;
    case "STATIONS":
      path = "/roster/flights";
      params.set("view", "table");
      params.set("station", "ALL");
      break;
    case "REQUESTS":
      path = "/roster/requests";
      put("station", station);
      put("type", p.type);
      break;
    case "QUALIFICATIONS":
      path = "/roster/qualifications";
      put("station", station);
      put("tab", p.tab);
      break;
    case "DATA_ISSUES":
      // TODO(roster): confirm the data issues page; settings "data-sync" (prototype 16) lists them today
      path = "/roster/settings/data-sync";
      put("station", station);
      break;
    default:
      path = "/roster/flights";
      params.set("view", VIEW_PARAM[d.view] ?? "day");
      put("station", station);
  }

  if (path === "/roster/flights") {
    put("date", d.filter?.dateFrom ?? opts.date);
    const withFilter = applyFilterPatch(params, d.filter ?? {});
    const qs = withFilter.toString();
    return qs ? `${path}?${qs}` : path;
  }
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}
