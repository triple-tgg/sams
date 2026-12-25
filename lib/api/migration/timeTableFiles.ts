import * as XLSX from "xlsx";
import {
  suggestWorkingHours,
  toTimeTableUpsertRequest,
  WEEK_DAYS,
  workDaysLabel,
  type StaffTimeTable,
  type StaffTimeTableFields,
  type StaffTimeTableUpsertRequest,
  type WorkDayKey,
} from "@/lib/api/master/staff-time-table";
import {
  cellText,
  finish,
  mainSheet,
  normKey,
  postImport,
  readWorkbook,
  sheetRows,
  type Cell,
  type ImportPreview,
  type ImportRow,
} from "./hrTimeLeaveImport";
import { downloadMigrationExport, downloadMigrationTemplate, todayYmd } from "./migrationFiles";

// ──────────────────────────────────────────────────────────────
// Excel files for Master Data › HR › Time Tables
//   GET  /migration/timetable-template     blank sheet "staffTimeTables" + lookup "_stationsMaster"
//   GET  /migration/timetable-export       same layout, every saved time table (POST → 405)
//   POST /migration/timetable-import-list  [time table, ...] → responseData = count saved
//                                          ([] → 400 "At least one staff time table is required.")
//     Every row is sent with id 0: the backend matches the code and updates that time table, or adds
//     a new one. A saved id is refused ("Invalid or duplicate time table data; id must be zero.").
//     Tested on staging 2026-12-25.
// Columns: code, name, station code, validCheckInTime, validCheckOutTime, startRestTime, endRestTime,
// workingHour, allowLateMin, allowEarlyMin, isWorkOnSunday … isWorkOnSaturday, isActive, isdelete.
// Times are text "HH:mm:ss"; the day / active columns are TRUE / FALSE (checked 2026-12-25).
// ──────────────────────────────────────────────────────────────

/** GET /migration/timetable-template */
export const getTimeTablesTemplate = () =>
  downloadMigrationTemplate("/migration/timetable-template", "Time Tables Template.xlsx");

/** GET /migration/timetable-export */
export const exportTimeTables = () =>
  downloadMigrationExport(
    "/migration/timetable-export",
    `Time Tables Export ${todayYmd()}.xlsx`,
    "Failed to export time tables"
  );

export interface TimeTableImportItem extends StaffTimeTableUpsertRequest {
  isdelete: boolean;
}

/** POST /migration/timetable-import-list — returns the count the server reports */
export const importTimeTables = (items: TimeTableImportItem[]) =>
  postImport("/migration/timetable-import-list", items, "Failed to import time tables");

// ── Cell readers ──

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A time cell as "HH:mm": text "8:00" / "08:00:00", an Excel time (fraction of a day) or a Date.
 * Null for blank, undefined for unreadable.
 */
export function parseTimeCell(v: Cell): string | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? undefined : `${pad(v.getHours())}:${pad(v.getMinutes())}`;
  if (typeof v === "number") {
    if (!Number.isFinite(v) || v < 0) return undefined;
    const minutes = Math.round((v - Math.floor(v)) * 1440) % 1440;
    return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
  }
  const s = String(v).trim();
  if (!s) return null;
  const m = /^(\d{1,2})[:.](\d{2})(?::(\d{2}))?$/.exec(s);
  if (!m || +m[1] > 23 || +m[2] > 59) return undefined;
  return `${pad(+m[1])}:${m[2]}`;
}

const TRUE_TEXT = new Set(["TRUE", "1", "YES", "Y", "X", "✓"]);
const FALSE_TEXT = new Set(["FALSE", "0", "NO", "N", "-"]);

/** TRUE / FALSE, 1 / 0, Yes / No. Blank gives `blank`; undefined when unreadable. */
export function parseBoolCell(v: Cell, blank: boolean): boolean | undefined {
  if (v === null || v === undefined || v === "") return blank;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v === 1 ? true : v === 0 ? false : undefined;
  const s = String(v).trim().toUpperCase();
  if (!s) return blank;
  if (TRUE_TEXT.has(s)) return true;
  if (FALSE_TEXT.has(s)) return false;
  return undefined;
}

const numberCell = (v: Cell): number | null | undefined => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).trim());
  return Number.isFinite(n) ? n : undefined;
};

/** Station codes in the file's "_stationsMaster" sheet (column "code"), upper-case */
function fileStationCodes(wb: XLSX.WorkBook): string[] {
  const name = wb.SheetNames.find((n) => n.toLowerCase() === "_stationsmaster");
  const rows = name ? sheetRows(wb, name) : null;
  if (!rows || rows.length === 0) return [];
  const at = rows[0].findIndex((h) => String(h ?? "").trim().toLowerCase() === "code");
  if (at < 0) return [];
  return rows
    .slice(1)
    .map((r) => normKey(r[at]))
    .filter(Boolean);
}

// ── Parse ──

const DAY_COLUMNS: { key: WorkDayKey; header: string }[] = WEEK_DAYS.map((d) => ({ key: d.key, header: d.key }));

export interface TimeTableImportOptions {
  /** Station codes from Master Data › Stations, added to the ones in the file */
  stationCodes?: string[];
}

/**
 * Reads a Time Tables file. Every row is sent with id 0 (the backend matches by code).
 * Working hours left blank are calculated from the times.
 */
export function parseTimeTablesFile(
  data: ArrayBuffer,
  options: TimeTableImportOptions = {}
): ImportPreview<TimeTableImportItem> {
  const wb = readWorkbook(data);
  const { sheetName, rows, col } = mainSheet(wb, "staffTimeTables", [
    "code",
    "name",
    "validCheckInTime",
    "validCheckOutTime",
  ]);
  const stations = new Set([...fileStationCodes(wb), ...(options.stationCodes ?? []).map((c) => normKey(c))]);
  const firstRow = new Map<string, number>();

  const out: ImportRow<TimeTableImportItem>[] = rows.map((row, i) => {
    const rowNumber = i + 2;
    const errors: string[] = [];
    const notes: string[] = [];

    const code = cellText(col(row, "code"));
    const name = cellText(col(row, "name"));
    const station = cellText(col(row, "station code", "stationCode", "station"));
    if (!code) errors.push("Code is required");
    if (!name) errors.push("Name is required");
    if (code) {
      const key = normKey(code);
      const first = firstRow.get(key);
      if (first) errors.push(`Code "${code}" is also on row ${first}`);
      else firstRow.set(key, rowNumber);
    }
    if (station && stations.size > 0 && !stations.has(normKey(station))) errors.push(`Station "${station}" not found`);

    const time = (label: string, header: string, required: boolean) => {
      const raw = col(row, header);
      const t = parseTimeCell(raw);
      if (t === undefined) errors.push(`${label} "${cellText(raw)}" is not a time (HH:mm)`);
      else if (t === null && required) errors.push(`${label} is required`);
      return t ?? null;
    };
    const checkIn = time("Check-in", "validCheckInTime", true);
    const checkOut = time("Check-out", "validCheckOutTime", true);
    const restStart = time("Rest start", "startRestTime", false);
    const restEnd = time("Rest end", "endRestTime", false);
    if (!!restStart !== !!restEnd) errors.push("Set both rest start and rest end, or neither");

    let hours = numberCell(col(row, "workingHour"));
    if (hours === undefined) errors.push(`Working hours "${cellText(col(row, "workingHour"))}" is not a number`);
    else if (hours === null) {
      hours = suggestWorkingHours(checkIn, checkOut, restStart, restEnd);
      if (hours !== null) notes.push(`Working hours calculated from the times: ${hours} h`);
    }
    if (typeof hours === "number" && !(hours > 0 && hours <= 24)) {
      errors.push("Working hours must be more than 0 and at most 24");
    }

    const minutes = (label: string, header: string) => {
      const n = numberCell(col(row, header));
      if (n === undefined || (n !== null && (n < 0 || !Number.isInteger(n)))) {
        errors.push(`${label} must be a whole number of minutes`);
        return 0;
      }
      return n ?? 0;
    };
    const late = minutes("Late allowed", "allowLateMin");
    const early = minutes("Early leave allowed", "allowEarlyMin");

    const bool = (label: string, header: string, blank: boolean) => {
      const raw = col(row, header);
      const b = parseBoolCell(raw, blank);
      if (b === undefined) errors.push(`${label} "${cellText(raw)}" must be TRUE or FALSE`);
      return b ?? blank;
    };
    const days = Object.fromEntries(
      DAY_COLUMNS.map((d) => [d.key, bool(d.header.replace("isWorkOn", ""), d.header, false)])
    ) as Record<WorkDayKey, boolean>;
    const isActive = bool("isActive", "isActive", true);
    const isdelete = bool("isdelete", "isdelete", false);
    if (isdelete) notes.push("Marked as deleted (isdelete = TRUE)");
    if (!Object.values(days).some(Boolean)) notes.push("No work days");

    const fields: StaffTimeTableFields = {
      code,
      stationCode: station || null,
      name,
      validCheckInTime: checkIn ?? "",
      validCheckOutTime: checkOut ?? "",
      startRestTime: restStart,
      endRestTime: restEnd,
      workingHour: typeof hours === "number" ? hours : 0,
      allowLateMin: late,
      allowEarlyMin: early,
      ...days,
      isActive,
    };

    return {
      rowNumber,
      display: {
        code,
        name,
        station: station || "Any",
        time: checkIn && checkOut ? `${checkIn}–${checkOut}` : "",
        rest: restStart && restEnd ? `${restStart}–${restEnd}` : "-",
        hours: typeof hours === "number" ? String(hours) : "",
        days: workDaysLabel(days),
        active: isdelete ? "Deleted" : isActive ? "Active" : "Inactive",
        action: "",
      },
      payload: errors.length ? null : { ...toTimeTableUpsertRequest(0, fields), isdelete },
      errors,
      notes,
    };
  });

  return finish(sheetName, out);
}

/**
 * Marks each row New or Update by matching saved codes (case and spaces ignored), the way the
 * backend matches them. The id stays 0. Without Edit permission a row that would change a saved
 * time table becomes an error.
 */
export function checkTimeTablesAgainstSaved(
  preview: ImportPreview<TimeTableImportItem>,
  saved: StaffTimeTable[],
  { canEdit }: { canEdit: boolean }
): ImportPreview<TimeTableImportItem> {
  const byCode = new Map<string, StaffTimeTable>();
  for (const t of saved) if (t.code && t.isdelete !== true) byCode.set(normKey(t.code), t);

  const rows = preview.rows.map((row) => {
    const match = byCode.get(normKey(row.display.code));
    const display = { ...row.display, action: match ? "Update" : "New" };
    if (!row.payload) return { ...row, display };
    if (match && !canEdit) {
      return {
        ...row,
        display,
        payload: null,
        errors: [...row.errors, `"${match.code}" is already saved and your role cannot edit time tables`],
      };
    }
    return {
      ...row,
      display,
      payload: { ...row.payload, id: 0 },
      notes: match ? [...row.notes, `Updates the saved time table "${match.code}"`] : row.notes,
    };
  });
  return finish(preview.sheetName, rows);
}
