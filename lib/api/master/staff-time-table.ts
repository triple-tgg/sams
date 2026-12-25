import axiosConfig from "@/lib/axios.config";

// ──────────────────────────────────────────────────────────────
// Staff time tables (work shifts): Master Data › HR › Time Tables
//   GET  /master/staffTimeTables/listdata   (every row; 77 on staging)
//   POST /master/staffTimeTables/getlist    ({ page, perPage, name?, stationCode? } → total, totalAll)
//   GET  /master/staffTimeTables/{id}       · POST /upsert · POST /delete
// Times are "HH:mm:ss". A shift may end the next day (check-out before check-in).
// stationCode (added by the backend 2026-12) is optional: null = used at every station.
// ──────────────────────────────────────────────────────────────

const BASE = "/master/staffTimeTables";

export const WEEK_DAYS = [
  { key: "isWorkOnMonday", short: "Mon" },
  { key: "isWorkOnTuesday", short: "Tue" },
  { key: "isWorkOnWednesday", short: "Wed" },
  { key: "isWorkOnThursday", short: "Thu" },
  { key: "isWorkOnFriday", short: "Fri" },
  { key: "isWorkOnSaturday", short: "Sat" },
  { key: "isWorkOnSunday", short: "Sun" },
] as const;

export type WorkDayKey = (typeof WEEK_DAYS)[number]["key"];

export interface StaffTimeTableFields extends Record<WorkDayKey, boolean> {
  code: string;
  /** Station code (e.g. "BKK"); null or "" = any station */
  stationCode: string | null;
  name: string;
  /** "HH:mm:ss" */
  validCheckInTime: string;
  validCheckOutTime: string;
  startRestTime: string | null;
  endRestTime: string | null;
  workingHour: number;
  allowLateMin: number;
  allowEarlyMin: number;
  isActive: boolean;
}

export interface StaffTimeTable extends StaffTimeTableFields {
  id: number;
  isdelete?: boolean;
  createddate?: string | null;
  createdby?: string | null;
  updateddate?: string | null;
  updatedby?: string | null;
}

export interface StaffTimeTableUpsertRequest extends StaffTimeTableFields {
  id: number; // 0 = add
}

export interface StaffTimeTableListResponse {
  message: string;
  responseData: StaffTimeTable[] | null;
  error: string;
}

export interface StaffTimeTableResponse {
  message: string;
  responseData: StaffTimeTable | null;
  error: string;
}

// ── Time helpers ──

/** "21:00:00" → "21:00" (for <input type="time"> and display); "" when not set */
export const toTimeInput = (value?: string | null): string => (value ? value.slice(0, 5) : "");

/** "21:00" → "21:00:00"; null when blank */
export const fromTimeInput = (value?: string | null): string | null => {
  const v = value?.trim();
  if (!v) return null;
  return /^\d{2}:\d{2}$/.test(v) ? `${v}:00` : v;
};

const toMinutes = (value?: string | null): number | null => {
  const m = /^(\d{2}):(\d{2})/.exec(value ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** The shift ends on the next day (check-out at or before check-in, e.g. 21:00 → 01:00) */
export const isOvernight = (checkIn?: string | null, checkOut?: string | null): boolean => {
  const a = toMinutes(checkIn);
  const b = toMinutes(checkOut);
  return a !== null && b !== null && b <= a;
};

/** Minutes from start to end, wrapping past midnight */
const span = (start: number, end: number) => (end - start + 1440) % 1440;

/**
 * Hours between check-in and check-out minus the rest break, rounded to 2 decimals.
 * A rest break without both ends is ignored. Null when check-in or check-out is missing.
 */
export function suggestWorkingHours(
  checkIn?: string | null,
  checkOut?: string | null,
  restStart?: string | null,
  restEnd?: string | null
): number | null {
  const a = toMinutes(checkIn);
  const b = toMinutes(checkOut);
  if (a === null || b === null) return null;
  const total = span(a, b) || 1440;
  const rs = toMinutes(restStart);
  const re = toMinutes(restEnd);
  const rest = rs !== null && re !== null ? span(rs, re) : 0;
  return Math.round(((total - rest) / 60) * 100) / 100;
}

/** "Mon–Fri", "Every day", "Mon, Wed, Fri", or "No days" */
export function workDaysLabel(item: Record<WorkDayKey, boolean>): string {
  const on = WEEK_DAYS.map((d) => !!item[d.key]);
  const count = on.filter(Boolean).length;
  if (count === 7) return "Every day";
  if (count === 0) return "No days";
  const first = on.indexOf(true);
  const last = on.lastIndexOf(true);
  if (last - first + 1 === count && count > 2) return `${WEEK_DAYS[first].short}–${WEEK_DAYS[last].short}`;
  return WEEK_DAYS.filter((_, i) => on[i]).map((d) => d.short).join(", ");
}

const stationKey = (code?: string | null) => code?.trim().toUpperCase() ?? "";

/**
 * A time table can be used by staff at this station: it has no station (used everywhere)
 * or the same station. Staff with no station can use every time table.
 */
export function isTimeTableForStation(table: Pick<StaffTimeTableFields, "stationCode">, staffStation?: string | null): boolean {
  const own = stationKey(table.stationCode);
  const staff = stationKey(staffStation);
  return !own || !staff || own === staff;
}

/** Body for upsert: trimmed text, "HH:mm:ss" times, numbers that are never NaN */
export function toTimeTableUpsertRequest(id: number, values: StaffTimeTableFields): StaffTimeTableUpsertRequest {
  const num = (v: number) => (Number.isFinite(v) ? v : 0);
  return {
    ...values,
    id,
    code: values.code.trim(),
    stationCode: values.stationCode?.trim() || null,
    name: values.name.trim(),
    validCheckInTime: fromTimeInput(values.validCheckInTime) ?? "",
    validCheckOutTime: fromTimeInput(values.validCheckOutTime) ?? "",
    startRestTime: fromTimeInput(values.startRestTime),
    endRestTime: fromTimeInput(values.endRestTime),
    workingHour: num(values.workingHour),
    allowLateMin: Math.max(0, Math.round(num(values.allowLateMin))),
    allowEarlyMin: Math.max(0, Math.round(num(values.allowEarlyMin))),
  };
}

// ── API ──

const errorMessage = (error: any, fallback: string): string =>
  error?.response?.data?.error || error?.response?.data?.message || error?.message || fallback;

export const getStaffTimeTables = async (): Promise<StaffTimeTableListResponse> => {
  try {
    const res = await axiosConfig.get(`${BASE}/listdata`);
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to load time tables"));
  }
};

export const getStaffTimeTableById = async (id: number): Promise<StaffTimeTableResponse> => {
  try {
    const res = await axiosConfig.get(`${BASE}/${id}`);
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to load time table"));
  }
};

export const upsertStaffTimeTable = async (data: StaffTimeTableUpsertRequest): Promise<StaffTimeTableResponse> => {
  try {
    const res = await axiosConfig.post(`${BASE}/upsert`, data);
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to save time table"));
  }
};

export const deleteStaffTimeTable = async (id: number): Promise<StaffTimeTableResponse> => {
  try {
    const res = await axiosConfig.post(`${BASE}/delete`, { id });
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to delete time table"));
  }
};
