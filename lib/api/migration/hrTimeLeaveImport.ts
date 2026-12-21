import * as XLSX from "xlsx";
import axiosConfig from "@/lib/axios.config";
import { getApiErrorMessage } from "@/lib/api/apiErrorMessage";
import { countLeaveDays, getLeaves, LEAVE_STATUS, type StaffLeave } from "@/lib/api/hr/staff-leave";
import {
  dateKeyOf,
  getAssignmentsOnDates,
  MAX_PER_PAGE,
  type StaffTimeTableAssignment,
} from "@/lib/api/hr/staff-time-table-assignment";

// ──────────────────────────────────────────────────────────────
// Excel import for HR › Shift Schedule and HR › Leave
//   POST /migration/import-list-staff-timetable-assignments  [{ timeAttendanceId, employeeId, onDate, timeTableCode }]
//   POST /migration/import-list-staff-leaves                 [{ staffId, staffLeaveTypeId, staffLeaveStatusId, ... }]
//
// The files come from /migration/*-template or *-export. Their main sheet has a name column with a
// dropdown and an id column filled by an Excel formula. Ids are resolved from the file's own hidden
// lookup sheets (_staffs, _staffLeaveTypes, _staffLeaveStatus, _staffTimeTables), so a file that was
// never recalculated still works. When a lookup sheet is missing, the id column is used.
//
// After parsing, the rows are checked against what is already saved (check*AgainstSaved), so an
// export that is imported again does not create copies, and a saved shift is only replaced with Edit.
// ──────────────────────────────────────────────────────────────

export interface ImportRow<TPayload> {
  /** Excel row number (header is row 1) */
  rowNumber: number;
  /** Text shown in the preview, by column key */
  display: Record<string, string>;
  /** Null when the row has errors */
  payload: TPayload | null;
  errors: string[];
  /** Things to know about a row that will still be imported */
  notes: string[];
}

export interface ImportPreview<TPayload> {
  sheetName: string;
  rows: ImportRow<TPayload>[];
  validCount: number;
  errorCount: number;
}

export interface TimetableAssignmentImportItem {
  timeAttendanceId: number;
  employeeId: string;
  onDate: string;
  timeTableCode: string;
}

export interface StaffLeaveImportItem {
  staffId: number;
  staffLeaveTypeId: number;
  staffLeaveStatusId: number;
  reason: string | null;
  startDate: string;
  endDate: string;
  amountDay: number | null;
  approverNote: string | null;
  reviewedBy: string | null;
  reviewedDate: string | null;
}

// ── Cell helpers ──

type Cell = string | number | boolean | Date | null | undefined;

const normHeader = (v: Cell) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const normKey = (v: Cell) => String(v ?? "").trim().replace(/\s+/g, " ").toUpperCase();

export const cellText = (v: Cell): string => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return formatDateTime(v);
  return String(v).trim();
};

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const formatDateTime = (d: Date) => {
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  return time === "00:00:00" ? ymd(d) : `${ymd(d)} ${time}`;
};

/** A real calendar date, or null (rejects 2026-02-31) */
const makeDate = (y: number, m: number, d: number, hh = 0, mm = 0, ss = 0): Date | null => {
  const date = new Date(y, m - 1, d, hh, mm, ss);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
};

/**
 * Reads a date cell: a Date, an Excel serial number (how date cells are read here), "YYYY-MM-DD[ HH:mm[:ss]]"
 * (also with T or /) or "DD/MM/YYYY". Returns null for blank, undefined for unreadable.
 */
export function parseDateCell(v: Cell): Date | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? undefined : v;
  if (typeof v === "number") {
    const p = XLSX.SSF.parse_date_code(v);
    return p ? makeDate(p.y, p.m, p.d, p.H, p.M, Math.floor(p.S)) ?? undefined : undefined;
  }
  const s = String(v).trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) return makeDate(+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)) ?? undefined;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return makeDate(+m[3], +m[2], +m[1]) ?? undefined;
  return undefined;
}

/** "YYYY-MM-DDTHH:mm:ss" in local time, the format the API uses */
export const toApiDateTimeOf = (d: Date) =>
  `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

const positiveInt = (v: Cell): number | null => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").trim());
  return Number.isInteger(n) && n > 0 ? n : null;
};

// ── Workbook helpers ──

type SheetRows = Cell[][];

const sheetRows = (wb: XLSX.WorkBook, name: string): SheetRows | null => {
  const ws = wb.Sheets[name];
  if (!ws) return null;
  return XLSX.utils.sheet_to_json<Cell[]>(ws, { header: 1, raw: true, defval: null, blankrows: false });
};

const findSheet = (wb: XLSX.WorkBook, preferred: string) =>
  wb.SheetNames.find((n) => n.toLowerCase() === preferred.toLowerCase()) ??
  wb.SheetNames.find((n) => !n.startsWith("_"));

/** Header name → column index, matched loosely ("Leave Type" = "leavetype") */
const headerIndex = (header: Cell[]) => {
  const map = new Map<string, number>();
  header.forEach((h, i) => {
    const key = normHeader(h);
    if (key && !map.has(key)) map.set(key, i);
  });
  return map;
};

interface Lookup {
  /** key (upper-cased) → value; null value = the key appears more than once */
  byKey: Map<string, Cell | null>;
}

/**
 * Lookup from a hidden sheet: each of `keyColumns` (by header) maps to `valueColumn`.
 * Returns null when the sheet or its columns are missing.
 */
function buildLookup(wb: XLSX.WorkBook, sheetName: string, keyColumns: string[], valueColumn: string): Lookup | null {
  const rows = sheetRows(wb, sheetName);
  if (!rows || rows.length === 0) return null;
  const idx = headerIndex(rows[0]);
  const valueAt = idx.get(normHeader(valueColumn));
  const keyAts = keyColumns.map((k) => idx.get(normHeader(k))).filter((i): i is number => i !== undefined);
  if (valueAt === undefined || keyAts.length === 0) return null;

  const byKey = new Map<string, Cell | null>();
  for (const row of rows.slice(1)) {
    const value = row[valueAt];
    if (value === null || value === undefined || value === "") continue;
    const seen = new Set<string>();
    for (const at of keyAts) {
      const key = normKey(row[at]);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      byKey.set(key, byKey.has(key) && byKey.get(key) !== value ? null : value);
    }
  }
  return { byKey };
}

/**
 * Resolves a name/code cell through a lookup, falling back to the id cell.
 * Returns the value or an error message.
 */
function resolve(
  label: string,
  nameCell: Cell,
  idCell: Cell,
  lookup: Lookup | null
): { value: Cell } | { error: string } | null {
  const name = cellText(nameCell);
  if (name && lookup) {
    const key = normKey(name);
    if (!lookup.byKey.has(key)) return { error: `${label} "${name}" not found` };
    const value = lookup.byKey.get(key);
    if (value === null) return { error: `${label} "${name}" matches more than one record` };
    return { value };
  }
  const id = cellText(idCell);
  if (id && id.toUpperCase() !== "DUPLICATE NAME") return { value: idCell };
  if (id) return { error: `${label} "${name}" matches more than one record` };
  if (name) return { error: `${label} "${name}" could not be matched (lookup sheet missing)` };
  return null;
}

function readWorkbook(data: ArrayBuffer): XLSX.WorkBook {
  try {
    // Not cellDates: in xlsx 0.18 that turns midnight into 23:59:56 of the day before in some time
    // zones (Asia/Bangkok). Date cells stay serial numbers and parseDateCell converts them exactly.
    return XLSX.read(data, { type: "array" });
  } catch {
    throw new Error("The file could not be read. Please upload an Excel file (.xlsx).");
  }
}

function mainSheet(wb: XLSX.WorkBook, preferred: string, required: string[]) {
  const sheetName = findSheet(wb, preferred);
  const rows = sheetName ? sheetRows(wb, sheetName) : null;
  if (!sheetName || !rows || rows.length === 0) throw new Error("The file has no data sheet.");
  const idx = headerIndex(rows[0]);
  const missing = required.filter((h) => !idx.has(normHeader(h)));
  if (missing.length) {
    throw new Error(`Missing column(s): ${missing.join(", ")}. Please use the file from the Template button.`);
  }
  const col = (row: Cell[], header: string): Cell => {
    const at = idx.get(normHeader(header));
    return at === undefined ? null : row[at];
  };
  return { sheetName, rows: rows.slice(1), col };
}

const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) => aStart <= bEnd && bStart <= aEnd;

const finish = <T>(sheetName: string, rows: ImportRow<T>[]): ImportPreview<T> => {
  const validCount = rows.filter((r) => r.payload).length;
  return { sheetName, rows, validCount, errorCount: rows.length - validCount };
};

// ── Shift assignments ──

/** Parses a Timetable Assignments template/export file. Throws when the file itself is unusable. */
export function parseTimetableAssignmentsFile(data: ArrayBuffer): ImportPreview<TimetableAssignmentImportItem> {
  const wb = readWorkbook(data);
  const { sheetName, rows, col } = mainSheet(wb, "timetable assignments", ["employee", "onDate", "timetable"]);
  const staffs = buildLookup(wb, "_staffs", ["fullNameEn", "employeeId"], "employeeId");
  const timetables = buildLookup(wb, "_staffTimeTables", ["name", "code"], "code");

  const out: ImportRow<TimetableAssignmentImportItem>[] = [];
  const seen = new Map<string, number>();

  rows.forEach((row, i) => {
    const employee = col(row, "employee");
    const onDateCell = col(row, "onDate");
    const timetable = col(row, "timetable");
    if (![employee, onDateCell, timetable].some((c) => cellText(c))) return; // blank template row

    const rowNumber = i + 2;
    const errors: string[] = [];

    const emp = resolve("Employee", employee, col(row, "employeeId"), staffs);
    if (!emp) errors.push("Employee is required");
    else if ("error" in emp) errors.push(emp.error);
    const employeeId = emp && "value" in emp ? cellText(emp.value) : "";

    const tt = resolve("Timetable", timetable, col(row, "timeTableCode"), timetables);
    if (!tt) errors.push("Timetable is required");
    else if ("error" in tt) errors.push(tt.error);
    const timeTableCode = tt && "value" in tt ? cellText(tt.value) : "";

    const onDate = parseDateCell(onDateCell);
    if (onDate === null) errors.push("On Date is required");
    else if (onDate === undefined) errors.push(`On Date "${cellText(onDateCell)}" is not a valid date`);

    if (employeeId && onDate) {
      const key = `${employeeId.toUpperCase()}|${ymd(onDate)}`;
      const first = seen.get(key);
      if (first) errors.push(`Same employee and date as row ${first}`);
      else seen.set(key, rowNumber);
    }

    out.push({
      rowNumber,
      display: {
        employee: cellText(employee),
        employeeId,
        onDate: onDate ? ymd(onDate) : cellText(onDateCell),
        timetable: cellText(timetable),
        timeTableCode,
      },
      payload:
        errors.length === 0 && onDate
          ? { timeAttendanceId: 0, employeeId, onDate: `${ymd(onDate)}T00:00:00`, timeTableCode }
          : null,
      errors,
      notes: [],
    });
  });

  return finish(sheetName, out);
}

// ── Leaves ──

export interface LeaveImportOptions {
  /**
   * The user may approve and reject leave (Leave › Edit). Without it only Pending leave can be
   * imported, as approving in the page needs Edit.
   */
  canReview: boolean;
}

/** Parses a Leaves template/export file. Throws when the file itself is unusable. */
export function parseLeavesFile(data: ArrayBuffer, options: LeaveImportOptions): ImportPreview<StaffLeaveImportItem> {
  const wb = readWorkbook(data);
  const { sheetName, rows, col } = mainSheet(wb, "leaves", [
    "employee",
    "Leave Type",
    "Leave Status",
    "startDate",
    "endDate",
  ]);
  const staffs = buildLookup(wb, "_staffs", ["fullNameEn", "employeeId"], "id");
  const types = buildLookup(wb, "_staffLeaveTypes", ["code", "name"], "id");
  const statuses = buildLookup(wb, "_staffLeaveStatus", ["code", "name"], "id");

  const out: ImportRow<StaffLeaveImportItem>[] = [];
  /** staffId → [start, end, row] of earlier rows, to find leave that overlaps inside the file */
  const seen = new Map<number, [string, string, number][]>();

  rows.forEach((row, i) => {
    const employee = col(row, "employee");
    const type = col(row, "Leave Type");
    const status = col(row, "Leave Status");
    const inputs = [employee, type, status, col(row, "reason"), col(row, "startDate"), col(row, "endDate")];
    if (!inputs.some((c) => cellText(c))) return; // blank template row

    const rowNumber = i + 2;
    const errors: string[] = [];

    const idOf = (label: string, r: ReturnType<typeof resolve>): number => {
      if (!r) {
        errors.push(`${label} is required`);
        return 0;
      }
      if ("error" in r) {
        errors.push(r.error);
        return 0;
      }
      const id = positiveInt(r.value);
      if (!id) errors.push(`${label} id "${cellText(r.value)}" is not valid`);
      return id ?? 0;
    };

    const staffId = idOf("Employee", resolve("Employee", employee, col(row, "staffId"), staffs));
    const staffLeaveTypeId = idOf("Leave Type", resolve("Leave Type", type, col(row, "staffLeaveTypeId"), types));
    const staffLeaveStatusId = idOf(
      "Leave Status",
      resolve("Leave Status", status, col(row, "staffLeaveStatusId"), statuses)
    );

    const dateOf = (label: string, header: string, required: boolean) => {
      const raw = col(row, header);
      const d = parseDateCell(raw);
      if (d === null && required) errors.push(`${label} is required`);
      if (d === undefined) errors.push(`${label} "${cellText(raw)}" is not a valid date`);
      return d ?? null;
    };
    const start = dateOf("Start Date", "startDate", true);
    const end = dateOf("End Date", "endDate", true);
    if (start && end && ymd(end) < ymd(start)) errors.push("End Date is before Start Date");
    const reviewed = dateOf("Reviewed Date", "reviewedDate", false);

    const amountRaw = col(row, "amountDay");
    let amountDay: number | null = null;
    if (cellText(amountRaw)) {
      const n = typeof amountRaw === "number" ? amountRaw : Number(cellText(amountRaw));
      if (!Number.isFinite(n) || n <= 0) errors.push(`Days "${cellText(amountRaw)}" must be a number above 0`);
      else amountDay = n;
    } else if (start && end) {
      amountDay = countLeaveDays(ymd(start), ymd(end)) || null;
    }

    const text = (header: string) => cellText(col(row, header)) || null;
    const notes: string[] = [];

    const isPending = staffLeaveStatusId === LEAVE_STATUS.PENDING;
    if (staffLeaveStatusId && !isPending && !options.canReview) {
      errors.push("Only Pending leave can be imported: approving or rejecting needs Leave › Edit permission");
    }
    // A Pending leave has not been reviewed: review fields from the file are not sent
    const review = {
      approverNote: isPending ? null : text("approverNote"),
      reviewedBy: isPending ? null : text("reviewedBy"),
      reviewedDate: !isPending && reviewed ? toApiDateTimeOf(reviewed) : null,
    };
    if (isPending && (text("approverNote") || text("reviewedBy") || reviewed)) {
      notes.push("Review fields are ignored for Pending leave");
    }

    if (staffId && start && end) {
      const [s, e] = [ymd(start), ymd(end)];
      const earlier = seen.get(staffId) ?? [];
      const clash = earlier.find(([es, ee]) => overlaps(s, e, es, ee));
      if (clash) errors.push(`Overlaps the leave in row ${clash[2]}`);
      else seen.set(staffId, [...earlier, [s, e, rowNumber]]);
    }

    out.push({
      rowNumber,
      display: {
        employee: cellText(employee),
        leaveType: cellText(type),
        leaveStatus: cellText(status),
        startDate: start ? ymd(start) : cellText(col(row, "startDate")),
        endDate: end ? ymd(end) : cellText(col(row, "endDate")),
        amountDay: amountDay === null ? cellText(amountRaw) : String(amountDay),
        reason: cellText(col(row, "reason")),
      },
      payload:
        errors.length === 0 && start && end
          ? {
              staffId,
              staffLeaveTypeId,
              staffLeaveStatusId,
              reason: text("reason"),
              startDate: `${ymd(start)}T00:00:00`,
              endDate: `${ymd(end)}T00:00:00`,
              amountDay,
              ...review,
            }
          : null,
      errors,
      notes,
    });
  });

  return finish(sheetName, out);
}

// ── Checks against saved data ──

const withError = <T>(row: ImportRow<T>, error: string): ImportRow<T> => ({
  ...row,
  payload: null,
  errors: [...row.errors, error],
});

/**
 * Shift rows against the shifts already saved on the same employee and date. The import endpoint
 * only adds: it refuses a timeAttendanceId other than 0, and with 0 it saves a second shift on the
 * same day (checked on staging 2026-12-22). So a row on a day that already has a shift is never sent.
 */
export function checkAssignmentsAgainstSaved(
  preview: ImportPreview<TimetableAssignmentImportItem>,
  saved: StaffTimeTableAssignment[]
): ImportPreview<TimetableAssignmentImportItem> {
  const byKey = new Map<string, StaffTimeTableAssignment>();
  for (const a of saved) byKey.set(`${(a.employeeId ?? "").trim().toUpperCase()}|${dateKeyOf(a.onDate)}`, a);

  const rows = preview.rows.map((row) => {
    const p = row.payload;
    if (!p) return row;
    const existing = byKey.get(`${p.employeeId.trim().toUpperCase()}|${dateKeyOf(p.onDate)}`);
    if (!existing) return row;
    const code = existing.timeTableCode ?? "";
    if (code.trim().toUpperCase() === p.timeTableCode.trim().toUpperCase()) {
      return withError(row, "Already saved with this shift");
    }
    return withError(
      row,
      `Already has shift ${code} on this date: change it on the schedule (import only adds new shifts)`
    );
  });
  return finish(preview.sheetName, rows);
}

/** Leave rows against saved leave of the same staff with overlapping dates (rejected leave ignored). */
export function checkLeavesAgainstSaved(
  preview: ImportPreview<StaffLeaveImportItem>,
  saved: StaffLeave[]
): ImportPreview<StaffLeaveImportItem> {
  const active = saved.filter((l) => l.staffLeaveStatusId !== LEAVE_STATUS.REJECTED);
  const rows = preview.rows.map((row) => {
    const p = row.payload;
    if (!p) return row;
    const [s, e] = [dateKeyOf(p.startDate), dateKeyOf(p.endDate)];
    const clash = active.find(
      (l) => l.staffId === p.staffId && overlaps(s, e, dateKeyOf(l.startDate), dateKeyOf(l.endDate))
    );
    if (!clash) return row;
    const range = dateKeyOf(clash.startDate) === dateKeyOf(clash.endDate)
      ? dateKeyOf(clash.startDate)
      : `${dateKeyOf(clash.startDate)} – ${dateKeyOf(clash.endDate)}`;
    return withError(row, `Overlaps leave already saved (${range})`);
  });
  return finish(preview.sheetName, rows);
}

/** Saved shifts on every date in the file */
export async function fetchSavedAssignmentsFor(
  preview: ImportPreview<TimetableAssignmentImportItem>
): Promise<StaffTimeTableAssignment[]> {
  const dates = [...new Set(preview.rows.flatMap((r) => (r.payload ? [dateKeyOf(r.payload.onDate)] : [])))];
  return dates.length ? getAssignmentsOnDates(dates) : [];
}

const MAX_LEAVE_PAGES = 50;

/** All saved leave (the list API pages at most 100 rows) */
export async function fetchAllLeaves(): Promise<StaffLeave[]> {
  const all: StaffLeave[] = [];
  for (let page = 1; page <= MAX_LEAVE_PAGES; page++) {
    const res = await getLeaves({ page, perPage: MAX_PER_PAGE });
    if (res.error) throw new Error(res.error);
    const data = res.responseData ?? [];
    all.push(...data);
    if (data.length < MAX_PER_PAGE || all.length >= (res.total ?? 0)) break;
  }
  return all;
}

// ── API ──

interface ImportResponse {
  message?: string | null;
  responseData?: unknown;
  error?: string | null;
  errors?: unknown;
}

/** Text of an `errors` list the server may send (strings or objects with a message) */
const listErrors = (errors: unknown): string[] =>
  Array.isArray(errors)
    ? errors
        .map((e) =>
          typeof e === "string"
            ? e
            : e && typeof e === "object"
              ? String((e as any).message ?? (e as any).error ?? JSON.stringify(e))
              : String(e)
        )
        .filter(Boolean)
    : [];

/**
 * Reads the import response. Success needs no error and either message "success" or responseData,
 * as the other HR saves check. Returns the count the server reports, or null when it sends none.
 */
export function readImportResponse(data: ImportResponse | null | undefined, failMessage: string): number | null {
  const body = data ?? {};
  const rowErrors = listErrors(body.errors);
  if (body.error && body.error.trim()) throw new Error(body.error);
  if (rowErrors.length) {
    const shown = rowErrors.slice(0, 5).join("; ");
    throw new Error(rowErrors.length > 5 ? `${shown}; and ${rowErrors.length - 5} more` : shown);
  }
  const message = (body.message ?? "").trim();
  const ok = message.toLowerCase() === "success" || (body.responseData !== null && body.responseData !== undefined);
  if (!ok) throw new Error(message || failMessage);
  return typeof body.responseData === "number" ? body.responseData : null;
}

const postImport = async (url: string, items: unknown[], failMessage: string): Promise<number | null> => {
  let data: ImportResponse;
  try {
    const res = await axiosConfig.post(url, items, { timeout: 120000 });
    data = res.data;
  } catch (error) {
    throw new Error(getApiErrorMessage(error) || failMessage);
  }
  return readImportResponse(data, failMessage);
};

/** POST /migration/import-list-staff-timetable-assignments — returns the count the server reports */
export const importTimetableAssignments = (items: TimetableAssignmentImportItem[]) =>
  postImport("/migration/import-list-staff-timetable-assignments", items, "Failed to import shift assignments");

/** POST /migration/import-list-staff-leaves — returns the count the server reports */
export const importLeaves = (items: StaffLeaveImportItem[]) =>
  postImport("/migration/import-list-staff-leaves", items, "Failed to import leave");
