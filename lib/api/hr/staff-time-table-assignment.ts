import axiosConfig from "@/lib/axios.config";

// ──────────────────────────────────────────────────────────────
// Time table assignments (shift schedule): which time table a staff member works on a date.
//   POST /staffs/timeTableAssignments/listdata  { employeeId, timeTableCode, startDate, endDate, page, perPage }
//     startDate / endDate are "YYYY-MM-DD", both included (a time part returns nothing). Since the
//     backend added them (2026-12-25) onDate is ignored: it returns every row. perPage is 1–100.
//   GET  /staffs/timeTableAssignments/{id}      · POST /upsert · POST /delete { id }
// Rows are keyed by employeeId (text) and timeTableCode (text), not by numeric ids.
// ──────────────────────────────────────────────────────────────

const BASE = "/staffs/timeTableAssignments";

export interface StaffTimeTableAssignment {
  timeAttendanceId: number;
  employeeId: string | null;
  /** date-time, e.g. "2026-12-21T00:00:00" */
  onDate: string;
  timeTableCode: string | null;
  /** "on" work day, "off" day off, "stop" leave; the code is saved without the "*" / "(LE)" mark */
  assignState?: string | null;
  createTime?: string | null;
  createBy?: number | null;
  updateTime?: string | null;
  updateBy?: number | null;
}

export interface AssignmentListRequest {
  employeeId?: string;
  timeTableCode?: string;
  /** One date, "YYYY-MM-DD": sent as startDate = endDate (the API ignores onDate) */
  onDate?: string;
  /** "YYYY-MM-DD", included */
  startDate?: string;
  /** "YYYY-MM-DD", included */
  endDate?: string;
  page: number;
  perPage: number;
}

export interface AssignmentListResponse {
  message: string;
  responseData: StaffTimeTableAssignment[] | null;
  page: number;
  perPage: number;
  total: number;
  totalAll: number;
  error: string;
}

export interface AssignmentUpsertRequest {
  timeAttendanceId: number; // 0 = add
  employeeId: string;
  /** date-time "YYYY-MM-DDT00:00:00" */
  onDate: string;
  timeTableCode: string;
  /** Left out: the backend keeps "on" */
  assignState?: AssignState;
}

export interface AssignmentResponse {
  message: string;
  responseData: StaffTimeTableAssignment | null;
  error: string;
}

// ── Date helpers (local calendar dates, no time zone shift) ──

const pad = (n: number) => String(n).padStart(2, "0");

/** Local date → "YYYY-MM-DD" */
export const toDateKey = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** "YYYY-MM-DD" → local Date at midnight */
export const fromDateKey = (key: string): Date => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

/** API date-time ("2026-12-21T00:00:00" or "2026-12-21") → "2026-12-21" */
export const dateKeyOf = (value?: string | null): string => (value ?? "").slice(0, 10);

/**
 * The Time Table code a saved code points to, for lookups: the "*" and "(LE)" marks HR puts in front
 * ("*BKK-D", "(LE)BKK-N") are kept in the saved code but are not part of the Time Table code.
 */
export type ShiftKind = "dayOff" | "leave" | "work";
export type AssignState = "on" | "off" | "stop";

const KIND_OF_STATE: Record<AssignState, ShiftKind> = { on: "work", off: "dayOff", stop: "leave" };
export const STATE_OF_KIND: Record<ShiftKind, AssignState> = { work: "on", dayOff: "off", leave: "stop" };

/**
 * What a shift means. The backend saves it in assignState ("off" day off, "stop" leave, "on" work day,
 * set from the "*" / "(LE)" mark on import); a code that still carries its mark is read from the mark.
 */
export const shiftKindOf = (code?: string | null, assignState?: string | null): ShiftKind => {
  const text = (code ?? "").trim();
  if (text.startsWith("*")) return "dayOff";
  if (/^\(\s*LE\s*\)/i.test(text)) return "leave";
  const state = (assignState ?? "").trim().toLowerCase() as AssignState;
  return KIND_OF_STATE[state] ?? "work";
};

/** The code as HR writes it: "*BKK-D" for a day off, "(LE)BKK-N" for leave, "BKK-D" for a work day. */
export const displayCode = (a: Pick<StaffTimeTableAssignment, "timeTableCode" | "assignState">): string => {
  const code = (a.timeTableCode ?? "").trim();
  if (!code || timeTableCodeKey(code) !== code.toUpperCase()) return code; // empty, or the mark is already there
  const kind = shiftKindOf(code, a.assignState);
  return kind === "dayOff" ? `*${code}` : kind === "leave" ? `(LE)${code}` : code;
};

/** Labels and colours of each kind, shared by the schedule and the import preview */
export const SHIFT_KIND_STYLE: Record<ShiftKind, { label: string; className: string; swatch: string }> = {
  dayOff: { label: "Day off (*)", className: "bg-red-100 text-red-800", swatch: "bg-red-100" },
  leave: { label: "Leave (LE)", className: "bg-sky-100 text-sky-800", swatch: "bg-sky-100" },
  work: { label: "Work day", className: "bg-green-100 text-green-800", swatch: "bg-green-100" },
};

export const timeTableCodeKey = (code?: string | null): string =>
  (code ?? "").trim().replace(/^(?:\s*(?:\*|\(\s*LE\s*\)))+\s*/i, "").toUpperCase();

/** "YYYY-MM-DD" → the date-time the API stores, without a zone so the date never moves */
export const toApiDateTime = (key: string): string => `${key}T00:00:00`;

/** The 7 dates (Monday first) of the week that holds `anchor` */
export function weekDateKeys(anchor: Date): string[] {
  const monday = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return toDateKey(d);
  });
}

/** Every date of the month that holds `anchor` */
export function monthDateKeys(anchor: Date): string[] {
  const days = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
  return Array.from({ length: days }, (_, i) => toDateKey(new Date(anchor.getFullYear(), anchor.getMonth(), i + 1)));
}

/** Same date `months` later; the day is clamped to the month's last day (31 Jan + 1 → 28/29 Feb) */
export function shiftMonth(anchor: Date, months: number): Date {
  const first = new Date(anchor.getFullYear(), anchor.getMonth() + months, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(anchor.getDate(), last));
}

/** Same day a week later (or earlier with a negative step) */
export const shiftWeek = (anchor: Date, weeks: number): Date =>
  new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + weeks * 7);

/** Assignments by "employeeId|YYYY-MM-DD"; employee ids are compared trimmed and case-insensitive */
export const assignmentKey = (employeeId: string | null | undefined, dateKey: string) =>
  `${(employeeId ?? "").trim().toUpperCase()}|${dateKey}`;

export function indexAssignments(rows: StaffTimeTableAssignment[]): Map<string, StaffTimeTableAssignment[]> {
  const map = new Map<string, StaffTimeTableAssignment[]>();
  for (const row of rows) {
    const key = assignmentKey(row.employeeId, dateKeyOf(row.onDate));
    const list = map.get(key);
    if (list) list.push(row);
    else map.set(key, [row]);
  }
  return map;
}

// ── API ──

const errorMessage = (error: any, fallback: string): string =>
  error?.response?.data?.error || error?.response?.data?.message || error?.message || fallback;

export const getAssignments = async (params: AssignmentListRequest): Promise<AssignmentListResponse> => {
  try {
    const res = await axiosConfig.post(`${BASE}/listdata`, {
      employeeId: params.employeeId?.trim() || null,
      timeTableCode: params.timeTableCode?.trim() || null,
      startDate: params.startDate || params.onDate || null,
      endDate: params.endDate || params.onDate || null,
      page: params.page,
      perPage: params.perPage,
    });
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to load shift assignments"));
  }
};

/** The API refuses perPage above 100 */
export const MAX_PER_PAGE = 100;
const MAX_PAGES = 50;

/** Every assignment from startDate to endDate ("YYYY-MM-DD", both included): page 1, then the other pages together */
export async function getAssignmentsInRange(startDate: string, endDate: string): Promise<StaffTimeTableAssignment[]> {
  const first = await getAssignments({ startDate, endDate, page: 1, perPage: MAX_PER_PAGE });
  const rows = [...(first.responseData ?? [])];
  const pages = Math.min(MAX_PAGES, Math.ceil((first.total ?? 0) / MAX_PER_PAGE));
  if (pages > 1) {
    const rest = await Promise.all(
      Array.from({ length: pages - 1 }, (_, i) => getAssignments({ startDate, endDate, page: i + 2, perPage: MAX_PER_PAGE }))
    );
    for (const res of rest) rows.push(...(res.responseData ?? []));
  }
  // A row can move between pages while they load; keep each assignment once
  const seen = new Set<number>();
  return rows.filter((r) => (seen.has(r.timeAttendanceId) ? false : (seen.add(r.timeAttendanceId), true)));
}

/** Every assignment on the given dates: one range from the first to the last date, then only those dates */
export async function getAssignmentsOnDates(dateKeys: string[]): Promise<StaffTimeTableAssignment[]> {
  if (dateKeys.length === 0) return [];
  const sorted = [...dateKeys].sort();
  const wanted = new Set(dateKeys);
  const rows = await getAssignmentsInRange(sorted[0], sorted[sorted.length - 1]);
  return rows.filter((r) => wanted.has(dateKeyOf(r.onDate)));
}

export const upsertAssignment = async (data: AssignmentUpsertRequest): Promise<AssignmentResponse> => {
  try {
    const res = await axiosConfig.post(`${BASE}/upsert`, data);
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to save shift"));
  }
};

/**
 * GET /staff/auto-router/manual — runs the automatic roster again on the server, which
 * creates or changes shift assignments. No parameters; the server decides the staff and dates.
 */
export const runAutoRoster = async (): Promise<AssignmentResponse> => {
  try {
    const res = await axiosConfig.get("/staff/auto-router/manual", { timeout: 300000 });
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to run the auto roster"));
  }
};

export const deleteAssignment = async (id: number): Promise<AssignmentResponse> => {
  try {
    const res = await axiosConfig.post(`${BASE}/delete`, { id });
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to remove shift"));
  }
};
