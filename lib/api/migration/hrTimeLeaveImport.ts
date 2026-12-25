import * as XLSX from "xlsx";
import axiosConfig from "@/lib/axios.config";
import { getApiErrorMessage } from "@/lib/api/apiErrorMessage";
import { countLeaveDays, getLeaves, LEAVE_STATUS, type StaffLeave } from "@/lib/api/hr/staff-leave";
import {
  dateKeyOf,
  displayCode,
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
  /** Where the row sits in a monthly grid file (see ImportGrid) */
  gridCell?: ImportGridCell;
  /** Where the row sits in a staff × column file (see ImportMatrix) */
  matrixCell?: ImportMatrixCell;
}

export interface ImportMatrixCell {
  /** Index into ImportMatrix.staff */
  staff: number;
  /** ImportMatrix.columns key (unique across the file's sheets) */
  column: string;
  /** The cell as written */
  text: string;
}

/**
 * Layout of a file with one row per staff member and one column per item under a group header
 * (AMEL: aircraft model over engine), so the preview can show it the way the sheet does.
 */
export interface ImportMatrix {
  /** Name of the sheet the layout comes from, shown as a tab when the file has more than one */
  label?: string;
  /** Top header, in sheet order; each group spans its columns */
  groups: { label: string; columns: string[] }[];
  /** Second header, in sheet order; `error` = the column itself cannot be imported */
  columns: { key: string; label: string; error?: string }[];
  staff: { rowNumber: number; employeeId: string; name: string }[];
}

/** Prefixes a grid cell can carry before the timetable code: "*BKK-D", "(LE)BKK-N". */
export type GridCellMark = "asterisk" | "le";

export interface ImportGridCell {
  /** Index into ImportGrid.staff */
  staff: number;
  /** Day column key, "YYYY-MM-DD" */
  day: string;
  /** The cell as written, prefixes included */
  text: string;
  marks: GridCellMark[];
}

/** Layout of a monthly grid file, so the preview can show it the way the sheet does. */
export interface ImportGrid {
  /** Day columns in sheet order; `valid` is false for a day the month does not have (2026-02-31) */
  days: { key: string; valid: boolean }[];
  /** Staff rows in sheet order */
  staff: { rowNumber: number; employeeId: string; name: string }[];
}

export interface ImportPreview<TPayload> {
  sheetName: string;
  rows: ImportRow<TPayload>[];
  validCount: number;
  errorCount: number;
  /** Set when the file is a monthly grid */
  grid?: ImportGrid;
  /** Set when the file is made of staff × column sheets: one layout per sheet, in file order */
  matrices?: ImportMatrix[];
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

export type Cell = string | number | boolean | Date | null | undefined;

const normHeader = (v: Cell) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
export const normKey = (v: Cell) => String(v ?? "").trim().replace(/\s+/g, " ").toUpperCase();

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

export const sheetRows = (wb: XLSX.WorkBook, name: string): SheetRows | null => {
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

export function readWorkbook(data: ArrayBuffer): XLSX.WorkBook {
  try {
    // Not cellDates: in xlsx 0.18 that turns midnight into 23:59:56 of the day before in some time
    // zones (Asia/Bangkok). Date cells stay serial numbers and parseDateCell converts them exactly.
    return XLSX.read(data, { type: "array" });
  } catch {
    throw new Error("The file could not be read. Please upload an Excel file (.xlsx).");
  }
}

export function mainSheet(wb: XLSX.WorkBook, preferred: string, required: (string | string[])[]) {
  const sheetName = findSheet(wb, preferred);
  const rows = sheetName ? sheetRows(wb, sheetName) : null;
  if (!sheetName || !rows || rows.length === 0) throw new Error("The file has no data sheet.");
  const idx = headerIndex(rows[0]);
  const missing = required
    .filter((h) => !(Array.isArray(h) ? h : [h]).some((name) => idx.has(normHeader(name))))
    .map((h) => (Array.isArray(h) ? h[0] : h));
  if (missing.length) {
    throw new Error(`Missing column(s): ${missing.join(", ")}. Please use the file from the Template button.`);
  }
  const col = (row: Cell[], ...headers: string[]): Cell => {
    for (const header of headers) {
      const at = idx.get(normHeader(header));
      if (at !== undefined) return row[at];
    }
    return null;
  };
  return { sheetName, rows: rows.slice(1), col };
}

const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) => aStart <= bEnd && bStart <= aEnd;

export const finish = <T>(sheetName: string, rows: ImportRow<T>[], grid?: ImportGrid): ImportPreview<T> => {
  const validCount = rows.filter((r) => r.payload).length;
  return { sheetName, rows, validCount, errorCount: rows.length - validCount, ...(grid ? { grid } : {}) };
};

// ── Shift assignments ──

/**
 * Month of a grid header cell: "ธันวาคม (12/2569)", "December (12/2026)" or "12/2026".
 * A Buddhist year (above 2400) becomes the Gregorian year. Null when the cell holds no month.
 */
export function parseGridMonth(v: Cell): { year: number; month: number } | null {
  const m = cellText(v).match(/(?:^|\D)(\d{1,2})\s*\/\s*(\d{4})(?:\D|$)/);
  if (!m) return null;
  const month = +m[1];
  const year = +m[2] > 2400 ? +m[2] - 543 : +m[2];
  return month >= 1 && month <= 12 ? { year, month } : null;
}

const dayNumber = (v: Cell): number | null => {
  const n = positiveInt(v);
  return n !== null && n <= 31 ? n : null;
};

/** Excel row number of a sheet_to_json row (blank rows are skipped, so the index is not enough). */
const excelRowOf = (row: Cell[], fallback: number): number => {
  const n = (row as unknown as { __rowNum__?: number }).__rowNum__;
  return typeof n === "number" ? n + 1 : fallback;
};

/** Builds one shift row from an employee, a date and a timetable cell; shared by both layouts. */
function assignmentRow(
  rowNumber: number,
  employeeText: string,
  emp: ReturnType<typeof resolve>,
  onDate: Date | null | undefined,
  onDateText: string,
  timetable: Cell,
  tt: ReturnType<typeof resolve>,
  marks: GridCellMark[],
  seen: Map<string, number>,
  where = ""
): ImportRow<TimetableAssignmentImportItem> {
  const errors: string[] = [];
  if (!emp) errors.push("Employee is required");
  else if ("error" in emp) errors.push(emp.error);
  const employeeId = emp && "value" in emp ? cellText(emp.value) : "";

  if (!tt) errors.push("Timetable is required");
  else if ("error" in tt) errors.push(tt.error);
  // The "*" / "(LE)" marks stay in the saved code; only the code after them is checked against Time Tables
  const timeTableCode = tt && "value" in tt ? `${markPrefix(marks)}${cellText(tt.value)}` : "";

  if (onDate === null) errors.push("On Date is required");
  else if (onDate === undefined) errors.push(`On Date "${onDateText}" is not a valid date`);

  if (employeeId && onDate) {
    const key = `${employeeId.toUpperCase()}|${ymd(onDate)}`;
    const first = seen.get(key);
    if (first) errors.push(`Same employee and date as row ${first}`);
    else seen.set(key, rowNumber);
  }

  return {
    rowNumber,
    display: {
      employee: employeeText,
      employeeId,
      onDate: onDate ? ymd(onDate) : onDateText,
      timetable: cellText(timetable),
      timeTableCode,
    },
    payload:
      errors.length === 0 && onDate
        ? { timeAttendanceId: 0, employeeId, onDate: `${ymd(onDate)}T00:00:00`, timeTableCode }
        : null,
    errors: where ? errors.map((e) => `${where}: ${e}`) : errors,
    notes: [],
  };
}

/** The marks written back in front of the code, in the order found: ["asterisk", "le"] → "*(LE)". */
const markPrefix = (marks: GridCellMark[]) => marks.map((m) => (m === "asterisk" ? "*" : "(LE)")).join("");

/**
 * Splits a timetable cell into its prefixes and the timetable code: "*BKK-D" → BKK-D with "asterisk",
 * "(LE)BKK-N" → BKK-N with "le". The code is checked against Time Tables; the prefixes are kept in
 * the imported code ("*BKK-D").
 */
export function parseGridCellCode(text: string): { code: string; marks: GridCellMark[] } {
  let rest = text.trim();
  const marks = new Set<GridCellMark>();
  for (;;) {
    if (rest.startsWith("*")) {
      marks.add("asterisk");
      rest = rest.slice(1).trim();
      continue;
    }
    const le = rest.match(/^\(\s*LE\s*\)/i);
    if (le) {
      marks.add("le");
      rest = rest.slice(le[0].length).trim();
      continue;
    }
    return { code: rest, marks: [...marks] };
  }
}

/**
 * Monthly grid layout: one row per staff member, one column per day, a timetable code in each cell.
 * Above the days are a month header ("ธันวาคม (12/2569)") and a row of day numbers (1–31); the columns
 * before the days hold the name and the employee id. Returns null when the sheet is not such a grid.
 */
function parseAssignmentGrid(
  rows: SheetRows,
  staffs: Lookup | null,
  timetables: Lookup | null
): { rows: ImportRow<TimetableAssignmentImportItem>[]; grid: ImportGrid } | null {
  // The day-number row: the first row near the top with at least 7 day numbers
  const dayRowAt = rows.slice(0, 10).findIndex((r) => r.filter((c) => dayNumber(c) !== null).length >= 7);
  if (dayRowAt < 0) return null;
  const dayRow = rows[dayRowAt];
  const firstDayCol = dayRow.findIndex((c) => dayNumber(c) !== null);

  // Month of every day column: a header label applies to the right until the next label; a day number
  // lower than the one before (31 → 1) with no new label moves to the next month
  const labels = new Map<number, { year: number; month: number }>();
  for (const r of rows.slice(0, dayRowAt)) {
    r.forEach((c, i) => {
      const month = i >= firstDayCol ? parseGridMonth(c) : null;
      if (month && !labels.has(i)) labels.set(i, month);
    });
  }
  if (labels.size === 0) {
    throw new Error('The month header was not found above the day numbers, e.g. "ธันวาคม (12/2569)" or "12/2026".');
  }
  const dateOfCol = new Map<number, { date: Date | null; label: string }>();
  let current: { year: number; month: number } | null = null;
  let lastDay = 0;
  for (let i = firstDayCol; i < dayRow.length; i++) {
    const day = dayNumber(dayRow[i]);
    if (day === null) continue;
    const label = labels.get(i);
    if (label) current = label;
    else if (current && day < lastDay) {
      current = current.month === 12 ? { year: current.year + 1, month: 1 } : { year: current.year, month: current.month + 1 };
    }
    lastDay = day;
    if (!current) continue; // days left of the first month label
    dateOfCol.set(i, {
      date: makeDate(current.year, current.month, day),
      label: `${current.year}-${pad(current.month)}-${pad(day)}`,
    });
  }

  // Name and employee id columns, by their header; else the two columns before the days
  const headerText = (i: number) =>
    rows.slice(0, dayRowAt + 1).map((r) => cellText(r[i])).join(" ").toLowerCase().replace(/\s+/g, "");
  const leftCols = Array.from({ length: firstDayCol }, (_, i) => i);
  const idCol =
    leftCols.find((i) => /รหัส|employeeid|empid|staffid|^id$/.test(headerText(i))) ?? (firstDayCol >= 2 ? firstDayCol - 1 : -1);
  const nameCol = leftCols.find((i) => i !== idCol && /ชื่อ|name|employee/.test(headerText(i))) ?? leftCols.find((i) => i !== idCol) ?? -1;

  const out: ImportRow<TimetableAssignmentImportItem>[] = [];
  const grid: ImportGrid = {
    days: [...dateOfCol.values()].map(({ date, label }) => ({ key: label, valid: !!date })),
    staff: [],
  };
  const seen = new Map<string, number>();
  rows.slice(dayRowAt + 1).forEach((row, i) => {
    const nameCell = nameCol >= 0 ? row[nameCol] : null;
    const idCell = idCol >= 0 ? row[idCol] : null;
    const filled = [...dateOfCol.keys()].filter((col) => cellText(row[col]));
    if (!cellText(nameCell) && !cellText(idCell) && filled.length === 0) return; // blank row
    const rowNumber = excelRowOf(row, dayRowAt + i + 2);
    const staff = grid.staff.push({ rowNumber, employeeId: cellText(idCell), name: cellText(nameCell) }) - 1;
    // The id is the safer key (names may be written in Thai); the lookup holds both
    const emp = resolve("Employee", cellText(idCell) ? idCell : nameCell, null, staffs);
    const employeeText = cellText(nameCell) || cellText(idCell);
    for (const col of filled) {
      const { date, label } = dateOfCol.get(col)!;
      const text = cellText(row[col]);
      const { code, marks } = parseGridCellCode(text);
      const tt = resolve("Timetable", code, code, timetables);
      out.push({
        ...assignmentRow(rowNumber, employeeText, emp, date ?? undefined, label, text, tt, marks, seen, `Day ${label}`),
        gridCell: { staff, day: label, text, marks },
      });
    }
  });
  return { rows: out, grid };
}

/**
 * Parses a Timetable Assignments file: the list layout of the Template / Export buttons (employee,
 * onDate, timetable columns) or the monthly grid layout (see parseAssignmentGrid). Throws when the
 * file itself is unusable.
 */
export function parseTimetableAssignmentsFile(data: ArrayBuffer): ImportPreview<TimetableAssignmentImportItem> {
  const wb = readWorkbook(data);
  const staffs = buildLookup(wb, "_staffs", ["fullNameEn", "employeeId"], "employeeId");
  const timetables = buildLookup(wb, "_staffTimeTables", ["name", "code"], "code");

  const sheetName = findSheet(wb, "timetable assignments");
  const rows = sheetName ? sheetRows(wb, sheetName) : null;
  if (!sheetName || !rows || rows.length === 0) throw new Error("The file has no data sheet.");
  const idx = headerIndex(rows[0]);
  const isList = [["employee", "employee name"], ["onDate"], ["timetable"]].every((aliases) =>
    aliases.some((h) => idx.has(normHeader(h)))
  );
  if (!isList) {
    const grid = parseAssignmentGrid(rows, staffs, timetables);
    if (grid) return finish(sheetName, grid.rows, grid.grid);
    throw new Error(
      "Missing column(s): employee, onDate, timetable. Please use the file from the Template button, " +
        "or a monthly grid with a month header (e.g. 12/2026) and day numbers 1–31."
    );
  }

  const { col } = mainSheet(wb, "timetable assignments", [["employee", "employee name"], "onDate", "timetable"]);
  const out: ImportRow<TimetableAssignmentImportItem>[] = [];
  const seen = new Map<string, number>();

  rows.slice(1).forEach((row, i) => {
    const employee = col(row, "employee", "employee name");
    const onDateCell = col(row, "onDate");
    const timetable = col(row, "timetable");
    if (![employee, onDateCell, timetable].some((c) => cellText(c))) return; // blank template row
    // "*BKK-D" in the timetable (or timeTableCode) column: check BKK-D, keep the mark
    const codeCell = col(row, "timeTableCode");
    const typed = parseGridCellCode(cellText(timetable));
    const typedCode = parseGridCellCode(cellText(codeCell));
    const marks = cellText(timetable) ? typed.marks : typedCode.marks;

    out.push(
      assignmentRow(
        i + 2,
        cellText(employee),
        resolve("Employee", employee, col(row, "employeeId"), staffs),
        parseDateCell(onDateCell),
        cellText(onDateCell),
        timetable,
        resolve("Timetable", cellText(timetable) ? typed.code : timetable, cellText(codeCell) ? typedCode.code : codeCell, timetables),
        marks,
        seen
      )
    );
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
    ["employee", "employee name"],
    "Leave Type",
    "Leave Status",
    "startDate",
    "endDate",
  ]);
  const staffs = buildLookup(wb, "_staffs", ["fullNameEn", "employeeId"], "id");
  const staffCodeById = buildLookup(wb, "_staffs", ["id"], "employeeId");
  const staffNameById = buildLookup(wb, "_staffs", ["id"], "fullNameEn");
  const staffCodeByName = buildLookup(wb, "_staffs", ["fullNameEn", "employeeId"], "employeeId");
  const types = buildLookup(wb, "_staffLeaveTypes", ["code", "name"], "id");
  const statuses = buildLookup(wb, "_staffLeaveStatus", ["code", "name"], "id");

  const out: ImportRow<StaffLeaveImportItem>[] = [];
  /** staffId → [start, end, row] of earlier rows, to find leave that overlaps inside the file */
  const seen = new Map<number, [string, string, number][]>();

  rows.forEach((row, i) => {
    const employee = col(row, "employee", "employee name");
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

    const employeeId =
      cellText(col(row, "employeeId")) ||
      (staffId ? cellText(staffCodeById?.byKey.get(normKey(staffId))) : "") ||
      (cellText(employee) ? cellText(staffCodeByName?.byKey.get(normKey(employee))) : "");

    out.push({
      rowNumber,
      display: {
        // A row given only by staffId still shows who it is
        employee: cellText(employee) || (staffId ? cellText(staffNameById?.byKey.get(normKey(staffId))) : ""),
        employeeId,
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
 * Shift rows against the shifts already saved on the same employee and date. Such a row is still
 * imported, with a warning: the import endpoint replaces the saved shift by employee and date. Every
 * row keeps timeAttendanceId 0, as the endpoint refuses any other id (backend, 2026-12-23).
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
    // As HR writes it: the backend keeps the "*" / "(LE)" mark in assignState, apart from the code
    const code = displayCode(existing);
    const note =
      code.toUpperCase() === p.timeTableCode.trim().toUpperCase()
        ? "Already saved with this shift: it will be saved again"
        : `Replaces shift ${code || "(none)"} already saved on this date`;
    return { ...row, notes: [...row.notes, note] };
  });
  return finish(preview.sheetName, rows, preview.grid);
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
    // Stop on a short page, not at `total`: some list APIs send `total` as the rows on that page
    if (data.length < MAX_PER_PAGE) break;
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

export const postImport = async (url: string, items: unknown[], failMessage: string): Promise<number | null> => {
  let data: ImportResponse;
  try {
    const res = await axiosConfig.post(url, items, { timeout: 120000 });
    data = res.data;
  } catch (error) {
    throw new Error(getApiErrorMessage(error) || failMessage);
  }
  return readImportResponse(data, failMessage);
};

/**
 * POST /migration/import-list-staff-timetable-assignments with every row, timeAttendanceId 0: the
 * backend adds a new shift or replaces the one saved on the same employee and date, strips the
 * "*" / "(LE)" mark from the code and saves it as assignState ("off" / "stop", otherwise "on").
 * Returns the count the server reports.
 */
export const importTimetableAssignments = (items: TimetableAssignmentImportItem[]) =>
  postImport("/migration/import-list-staff-timetable-assignments", items, "Failed to import shift assignments");

/** POST /migration/import-list-staff-leaves — returns the count the server reports */
export const importLeaves = (items: StaffLeaveImportItem[]) =>
  postImport("/migration/import-list-staff-leaves", items, "Failed to import leave");
