import { describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/lib/axios.config", () => ({ default: { post } }));

import {
  checkTimeTablesAgainstSaved,
  importTimeTables,
  parseBoolCell,
  parseTimeCell,
  parseTimeTablesFile,
} from "./timeTableFiles";
import type { StaffTimeTable } from "@/lib/api/master/staff-time-table";

type Sheet = [string, unknown[][]];

const book = (...sheets: Sheet[]): ArrayBuffer => {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of sheets) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
};

// Header row exactly as /migration/timetable-template sends it (2026-12-25)
const HEADER = [
  "code", "name", "station code", "validCheckInTime", "validCheckOutTime", "startRestTime", "endRestTime",
  "workingHour", "allowLateMin", "allowEarlyMin", "isWorkOnSunday", "isWorkOnMonday", "isWorkOnTuesday",
  "isWorkOnWednesday", "isWorkOnThursday", "isWorkOnFriday", "isWorkOnSaturday", "isActive", "isdelete",
];
const WEEK = [false, true, true, true, true, true, false];

const stations: Sheet = ["_stationsMaster", [["id", "code", "name"], [1, "BKK", "Suvarnabhumi"], [5, "CNX", "Chiang Mai"]]];
const file = (...rows: unknown[][]) => book(["staffTimeTables", [HEADER, ...rows]], stations);

describe("cell readers", () => {
  it("reads times as text, Excel fractions and Dates", () => {
    expect(parseTimeCell("21:00:00")).toBe("21:00");
    expect(parseTimeCell("8:30")).toBe("08:30");
    expect(parseTimeCell(0.5)).toBe("12:00");
    expect(parseTimeCell(null)).toBeNull();
    expect(parseTimeCell("25:00")).toBeUndefined();
    expect(parseTimeCell("noon")).toBeUndefined();
  });

  it("reads TRUE / FALSE in several forms", () => {
    expect(parseBoolCell(true, false)).toBe(true);
    expect(parseBoolCell("FALSE", true)).toBe(false);
    expect(parseBoolCell(1, false)).toBe(true);
    expect(parseBoolCell("yes", false)).toBe(true);
    expect(parseBoolCell(null, true)).toBe(true);
    expect(parseBoolCell("maybe", false)).toBeUndefined();
  });
});

describe("parseTimeTablesFile", () => {
  it("reads an exported row into an upsert body", () => {
    const p = parseTimeTablesFile(
      file(["BKK-D", "BKK Day", "BKK", "06:00:00", "19:00:00", "12:00:00", "13:00:00", 12, 5, 0, ...WEEK, true, false])
    );
    expect(p.validCount).toBe(1);
    expect(p.rows[0].payload).toMatchObject({
      id: 0,
      code: "BKK-D",
      name: "BKK Day",
      stationCode: "BKK",
      validCheckInTime: "06:00:00",
      validCheckOutTime: "19:00:00",
      startRestTime: "12:00:00",
      endRestTime: "13:00:00",
      workingHour: 12,
      allowLateMin: 5,
      isWorkOnMonday: true,
      isWorkOnSunday: false,
      isActive: true,
      isdelete: false,
    });
    expect(p.rows[0].display).toMatchObject({ station: "BKK", time: "06:00–19:00", days: "Mon–Fri" });
  });

  it("calculates blank working hours from the times, across midnight", () => {
    const p = parseTimeTablesFile(file(["N", "Night", "", "21:00", "06:00", "01:00", "02:00", "", "", "", ...WEEK, "", ""]));
    expect(p.rows[0].payload).toMatchObject({ workingHour: 8, stationCode: null, isActive: true, allowLateMin: 0 });
    expect(p.rows[0].notes.join(" ")).toContain("calculated");
  });

  it("reports each problem on its row", () => {
    const p = parseTimeTablesFile(
      file(
        ["A", "", "XYZ", "8am", "", "12:00", "", 30, -1, "", ...WEEK, "maybe", false],
        ["DUP", "One", "", "08:00", "17:00", "", "", 8, 0, 0, ...WEEK, true, false],
        ["dup ", "Two", "", "08:00", "17:00", "", "", 8, 0, 0, ...WEEK, true, false]
      )
    );
    expect(p.errorCount).toBe(2);
    const errs = p.rows[0].errors.join(" | ");
    for (const part of ["Name is required", 'Station "XYZ" not found', "Check-in", "Check-out is required", "both rest", "Working hours", "Late allowed", "isActive"]) {
      expect(errs).toContain(part);
    }
    expect(p.rows[1].payload).not.toBeNull();
    expect(p.rows[2].errors).toContain('Code "dup" is also on row 3');
  });

  it("rejects a file without the required columns", () => {
    expect(() => parseTimeTablesFile(book(["Sheet1", [["code", "name"], ["A", "B"]]]))).toThrow(/Missing column/);
  });
});

describe("checkTimeTablesAgainstSaved", () => {
  const saved = [{ id: 70, code: "BKK-D", isdelete: false }] as StaffTimeTable[];
  const preview = () =>
    parseTimeTablesFile(
      file(
        ["bkk-d", "Day", "", "06:00", "19:00", "", "", 13, 0, 0, ...WEEK, true, false],
        ["NEW", "New", "", "06:00", "19:00", "", "", 13, 0, 0, ...WEEK, true, false]
      )
    );

  it("marks a saved code as Update but still sends id 0 (the backend matches by code)", () => {
    const p = checkTimeTablesAgainstSaved(preview(), saved, { canEdit: true });
    expect(p.rows[0].payload?.id).toBe(0);
    expect(p.rows[0].display.action).toBe("Update");
    expect(p.rows[1].payload?.id).toBe(0);
    expect(p.rows[1].display.action).toBe("New");
  });

  it("blocks updates without Edit permission but keeps new rows", () => {
    const p = checkTimeTablesAgainstSaved(preview(), saved, { canEdit: false });
    expect(p.rows[0].payload).toBeNull();
    expect(p.rows[1].payload).not.toBeNull();
    expect(p.validCount).toBe(1);
  });
});

describe("importTimeTables", () => {
  it("posts the list and returns the count the server reports", async () => {
    post.mockResolvedValueOnce({ data: { message: "success", responseData: 2, error: "" } });
    await expect(importTimeTables([])).resolves.toBe(2);
    expect(post).toHaveBeenCalledWith("/migration/timetable-import-list", [], expect.anything());
  });
});
