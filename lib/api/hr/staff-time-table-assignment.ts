import axiosConfig from "@/lib/axios.config";

// ──────────────────────────────────────────────────────────────
// Time table assignments (shift schedule): which time table a staff member works on a date.
//   POST /staffs/timeTableAssignments/listdata  { employeeId, timeTableCode, onDate, page, perPage }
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
  createTime?: string | null;
  createBy?: number | null;
  updateTime?: string | null;
  updateBy?: number | null;
}

export interface AssignmentListRequest {
  employeeId?: string;
  timeTableCode?: string;
  /** "YYYY-MM-DD" */
  onDate?: string;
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
      onDate: params.onDate || null,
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

/** Every assignment on the given dates (one request per date, following pages) */
export async function getAssignmentsOnDates(dateKeys: string[]): Promise<StaffTimeTableAssignment[]> {
  const perDate = await Promise.all(
    dateKeys.map(async (onDate) => {
      const rows: StaffTimeTableAssignment[] = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        const res = await getAssignments({ onDate, page, perPage: MAX_PER_PAGE });
        const data = res.responseData ?? [];
        rows.push(...data);
        if (data.length < MAX_PER_PAGE || rows.length >= (res.total ?? 0)) break;
      }
      return rows;
    })
  );
  return perDate.flat();
}

export const upsertAssignment = async (data: AssignmentUpsertRequest): Promise<AssignmentResponse> => {
  try {
    const res = await axiosConfig.post(`${BASE}/upsert`, data);
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to save shift"));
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
