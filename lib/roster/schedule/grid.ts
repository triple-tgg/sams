/**
 * Pure helpers for the Work Schedule: date ranges, URL state, cell selection and CSV text.
 * No roster rules here; hours, coverage and checks come from the server.
 */
import type { CellChange, GridDay, GridFilters, GroupBy, Position, ShiftType } from "@/lib/api/roster-platform/schedule/types";

export type ScheduleView = "week" | "month" | "summary";

const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const isDate = (d: string | null | undefined): d is string => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(toDate(d).getTime()) && iso(toDate(d)) === d;

export function addDays(date: string, n: number): string {
  const d = toDate(date);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
export const mondayOf = (date: string) => addDays(date, -((toDate(date).getUTCDay() + 6) % 7));
export const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
export function monthEnd(date: string): string {
  return iso(new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7), 0)));
}
export function addMonths(date: string, n: number): string {
  return iso(new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1 + n, 1)));
}
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export const rangeOf = (view: ScheduleView, anchor: string) =>
  view === "week" ? { from: mondayOf(anchor), to: addDays(mondayOf(anchor), 6) } : { from: monthStart(anchor), to: monthEnd(anchor) };

export const stepRange = (view: ScheduleView, anchor: string, dir: 1 | -1) => (view === "week" ? addDays(mondayOf(anchor), 7 * dir) : addMonths(anchor, dir));

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const dayMonth = (d: string) => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}`;
export const monthLabel = (d: string) => `${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
export const dowLabel = (d: string) => DOW[toDate(d).getUTCDay()];
export const fullDate = (d: string) => `${dowLabel(d)} ${dayMonth(d)} ${d.slice(0, 4)}`;
export const rangeLabel = (from: string, to: string) => `${dayMonth(from)} – ${dayMonth(to)} ${to.slice(0, 4)}`;

/** Minutes → hours with at most one decimal ("60", "7.5") */
export const hours = (minutes: number | null | undefined) => (minutes == null ? "—" : String(Math.round(minutes / 6) / 10));

// ── URL state ──────────────────────────────────────────────

const GROUPS: GroupBy[] = ["PERSON", "TEAM", "SHIFT_PATTERN", "POSITION"];
export interface ScheduleState {
  view: ScheduleView;
  anchor: string;
  groupBy: GroupBy;
  filters: GridFilters;
}

export function parseScheduleState(p: URLSearchParams, today: string): ScheduleState {
  const view = p.get("view");
  const group = p.get("groupBy") as GroupBy;
  const from = p.get("from");
  const onDuty = p.get("onDuty");
  const filters: GridFilters = {};
  const pos = p.get("pos");
  if (pos === "CS" || pos === "MECH") filters.positions = [pos as Position];
  if (pos === "B1" || pos === "B2") {
    filters.positions = ["CS"];
    filters.licenseCategories = [pos];
  }
  const types = p.get("types")?.split(",").filter(Boolean);
  if (types?.length) filters.aircraftTypeCodes = types;
  const q = p.get("q")?.trim();
  if (q) filters.text = q;
  if (isDate(onDuty)) filters.workingOnDate = onDuty;
  return {
    view: view === "month" || view === "summary" ? view : "week",
    anchor: isDate(from) ? from : today,
    groupBy: GROUPS.includes(group) ? group : "PERSON",
    filters,
  };
}

/** URL keys for saved filters (never dates); null clears a key */
export function filterParams(groupBy: GroupBy, f: GridFilters): Record<string, string | null> {
  return {
    groupBy: groupBy === "PERSON" ? null : groupBy,
    pos: f.licenseCategories?.[0] ?? f.positions?.[0] ?? null,
    types: f.aircraftTypeCodes?.join(",") || null,
    q: f.text || null,
    onDuty: null,
  };
}

// ── Cells ──────────────────────────────────────────────────

export const cellKey = (staffId: number, date: string) => `${staffId}|${date}`;
export const parseCellKey = (k: string) => ({ staffId: Number(k.split("|")[0]), date: k.split("|")[1] });

/** Shift + click: every cell of the people × days rectangle between two cells */
export function rectangle(a: string, b: string, staffOrder: number[], dates: string[]): string[] {
  const A = parseCellKey(a);
  const B = parseCellKey(b);
  const [r1, r2] = [staffOrder.indexOf(A.staffId), staffOrder.indexOf(B.staffId)].sort((x, y) => x - y);
  const [c1, c2] = [dates.indexOf(A.date), dates.indexOf(B.date)].sort((x, y) => x - y);
  if (r1 < 0 || c1 < 0) return [b];
  return staffOrder.slice(r1, r2 + 1).flatMap((s) => dates.slice(c1, c2 + 1).map((d) => cellKey(s, d)));
}

/** A save covers one roster period, so changes that cross two are sent separately */
export function splitByPeriod<T extends { date: string }>(items: T[], days: GridDay[]): { periodId: number; versionNo: number; items: T[] }[] {
  const out = new Map<number, { periodId: number; versionNo: number; items: T[] }>();
  for (const item of items) {
    const day = days.find((d) => d.date === item.date);
    if (!day?.periodId) continue;
    const group = out.get(day.periodId) ?? { periodId: day.periodId, versionNo: day.versionNo ?? 1, items: [] };
    group.items.push(item);
    out.set(day.periodId, group);
  }
  return Array.from(out.values());
}

/** "07–19" / "07:30–10:30 · 15:30–21:00" */
export function shiftTimes(segments: { start: string; end: string }[]): string {
  const short = (t: string) => (t.endsWith(":00") ? t.slice(0, 2) : t);
  return segments.map((s) => `${short(s.start)}–${short(s.end)}`).join(" · ");
}

/** Colour by shift type, because codes differ per station */
export const SHIFT_STYLE: Record<ShiftType, string> = {
  DAY: "border-blue-200 bg-blue-100 text-blue-800",
  NIGHT: "border-slate-800 bg-slate-800 text-white",
  OFF: "border-transparent bg-slate-100 text-slate-500",
  LEAVE: "border-orange-200 bg-orange-100 text-orange-800",
  TRAINING: "border-violet-200 bg-violet-100 text-violet-800",
  SPLIT: "border-amber-300 bg-amber-100 text-amber-900",
};

// ── CSV ────────────────────────────────────────────────────

/** Quotes a value and stops a spreadsheet from running it as a formula */
export function csvValue(v: string | number): string {
  const raw = String(v);
  const s = typeof v === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const csvText = (rows: (string | number)[][]) => rows.map((r) => r.map(csvValue).join(",")).join("\r\n");

export const changesOf = (keys: string[], shiftCode: string): CellChange[] => keys.map((k) => ({ ...parseCellKey(k), shiftCode }));
