import { describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/lib/axios.config", () => ({ default: { post } }));

import {
  checkAssignmentsAgainstSaved,
  checkLeavesAgainstSaved,
  parseDateCell,
  parseGridCellCode,
  parseGridMonth,
  parseLeavesFile,
  importTimetableAssignments,
  parseTimetableAssignmentsFile,
  readImportResponse,
} from "./hrTimeLeaveImport";

type Sheet = [string, unknown[][]];

const book = (...sheets: Sheet[]): ArrayBuffer => {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of sheets) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return out;
};

const staffs: Sheet = [
  "_staffs",
  [
    ["id", "employeeId", "fullNameEn"],
    [342, "0037", "Alice Able"],
    [522, "0265", "Bob Baker"],
    [600, "0300", "Twin Name"],
    [601, "0301", "Twin Name"],
  ],
];

describe("parseDateCell", () => {
  it("reads the supported forms", () => {
    expect(parseDateCell(null)).toBeNull();
    expect(parseDateCell("")).toBeNull();
    expect(parseDateCell("2026-12-24")?.getDate()).toBe(24);
    expect(parseDateCell("2026/12/24 08:30")?.getHours()).toBe(8);
    expect(parseDateCell("24/12/2026")?.getMonth()).toBe(11);
    expect(parseDateCell(46380)?.getFullYear()).toBe(2026); // Excel serial
    expect(parseDateCell("2026-02-31")).toBeUndefined();
    expect(parseDateCell("tomorrow")).toBeUndefined();
  });
});

describe("parseTimetableAssignmentsFile", () => {
  const timetables: Sheet = [
    "_staffTimeTables",
    [
      ["id", "code", "name"],
      [2, "9N", "9N"],
      [3, "DAY", "Day Shift"],
    ],
  ];
  const header = ["employee", "employeeId", "onDate", "timetable", "timeTableCode"];

  it("resolves ids from the lookup sheets and skips blank rows", () => {
    const p = parseTimetableAssignmentsFile(
      book(
        ["timetable assignments", [header, ["Alice Able", "", "2026-12-24", "Day Shift", ""], ["", "", "", "", ""]]],
        staffs,
        timetables
      )
    );
    expect(p.rows).toHaveLength(1);
    expect(p.validCount).toBe(1);
    expect(p.rows[0].payload).toEqual({
      timeAttendanceId: 0,
      employeeId: "0037",
      onDate: "2026-12-24T00:00:00",
      timeTableCode: "DAY",
    });
  });

  it("reports unknown, ambiguous, missing and duplicate rows", () => {
    const p = parseTimetableAssignmentsFile(
      book(
        [
          "timetable assignments",
          [
            header,
            ["Nobody", "", "2026-12-24", "9N", ""],
            ["Twin Name", "", "2026-12-24", "9N", ""],
            ["Bob Baker", "", "", "9N", ""],
            ["Bob Baker", "", "2026-12-25", "9N", ""],
            ["Bob Baker", "", "2026-12-25", "Day Shift", ""],
          ],
        ],
        staffs,
        timetables
      )
    );
    expect(p.validCount).toBe(1);
    expect(p.errorCount).toBe(4);
    expect(p.rows[0].errors[0]).toMatch(/not found/);
    expect(p.rows[1].errors[0]).toMatch(/more than one/);
    expect(p.rows[2].errors).toContain("On Date is required");
    expect(p.rows[4].errors[0]).toMatch(/row 5/);
  });

  it("falls back to the id columns when lookup sheets are missing", () => {
    const p = parseTimetableAssignmentsFile(
      book(["timetable assignments", [header, ["", "0037", "2026-12-24", "", "9N"]]])
    );
    expect(p.rows[0].payload?.employeeId).toBe("0037");
    expect(p.rows[0].payload?.timeTableCode).toBe("9N");
  });

  it("rejects a file without the expected columns", () => {
    expect(() => parseTimetableAssignmentsFile(book(["Sheet1", [["foo", "bar"]]]))).toThrow(/Missing column/);
  });

  // Monthly grid: name, employee id, then one column per day with a timetable code (2026-12-22)
  describe("monthly grid layout", () => {
    const days = Array.from({ length: 31 }, (_, i) => i + 1);
    const gridHeader = (month: string) => [
      ["ชื่อ", "รหัสพนักงาน", month, ...Array(30).fill(null)],
      [null, null, ...days.map(() => "x")],
      [null, null, ...days],
    ];
    const blankDays = () => Array(31).fill(null);

    it("reads the month header, Buddhist year included", () => {
      expect(parseGridMonth("ธันวาคม (12/2569)")).toEqual({ year: 2026, month: 12 });
      expect(parseGridMonth("December (1/2027)")).toEqual({ year: 2027, month: 1 });
      expect(parseGridMonth("12/2026")).toEqual({ year: 2026, month: 12 });
      expect(parseGridMonth("ชื่อ")).toBeNull();
      expect(parseGridMonth("13/2026")).toBeNull();
    });

    it("turns each filled day into one shift, by employee id", () => {
      const row = blankDays();
      row[0] = "DAY";
      row[1] = "9N";
      row[30] = "Day Shift";
      const p = parseTimetableAssignmentsFile(
        book(["timetable assignments", [...gridHeader("ธันวาคม (12/2569)"), ["อลิซ", "0037", ...row]]], staffs, timetables)
      );
      expect(p.rows.map((r) => r.payload)).toEqual([
        { timeAttendanceId: 0, employeeId: "0037", onDate: "2026-12-01T00:00:00", timeTableCode: "DAY" },
        { timeAttendanceId: 0, employeeId: "0037", onDate: "2026-12-02T00:00:00", timeTableCode: "9N" },
        { timeAttendanceId: 0, employeeId: "0037", onDate: "2026-12-31T00:00:00", timeTableCode: "DAY" },
      ]);
      expect(p.rows[0].rowNumber).toBe(4);
      expect(p.rows[0].display.employee).toBe("อลิซ");
    });

    it("reports unknown codes, unknown staff and days the month does not have", () => {
      const row = blankDays();
      row[0] = "NOPE";
      row[30] = "9N";
      const other = blankDays();
      other[4] = "9N";
      const p = parseTimetableAssignmentsFile(
        book(["timetable assignments", [...gridHeader("กุมภาพันธ์ (2/2569)"), ["Alice", "0037", ...row], ["Ghost", "9999", ...other]]], staffs, timetables)
      );
      expect(p.validCount).toBe(0);
      expect(p.rows[0].errors[0]).toMatch(/^Day 2026-02-01: Timetable "NOPE" not found/);
      expect(p.rows[1].errors[0]).toMatch(/On Date "2026-02-31" is not a valid date/);
      expect(p.rows[2].errors[0]).toMatch(/Employee "9999" not found/);
    });

    it("checks the code after * and (LE) and keeps the marks in the imported code", () => {
      expect(parseGridCellCode("*BKK-D")).toEqual({ code: "BKK-D", marks: ["asterisk"] });
      expect(parseGridCellCode("(LE)BKK-N")).toEqual({ code: "BKK-N", marks: ["le"] });
      expect(parseGridCellCode(" ( le ) * 9N")).toEqual({ code: "9N", marks: ["le", "asterisk"] });
      expect(parseGridCellCode("BKK Office")).toEqual({ code: "BKK Office", marks: [] });

      const row = blankDays();
      row[0] = "*DAY";
      row[1] = "(LE)9N";
      const p = parseTimetableAssignmentsFile(
        book(
          [
            "timetable assignments",
            [
              // As in the October sheet: employee id first, then the name
              ["รหัสพนักงาน", "ชื่อ", "ตุลาคม(10/2569)", ...Array(30).fill(null)],
              [null, null, ...days.map(() => "Thu")],
              [null, null, ...days],
              ["0037", "Alice", ...row],
              ["0265", "Bob", ...blankDays()],
            ],
          ],
          staffs,
          timetables
        )
      );
      expect(p.rows.map((r) => r.payload?.timeTableCode)).toEqual(["*DAY", "(LE)9N"]);
      expect(p.rows[0].display.timetable).toBe("*DAY");
      expect(p.rows[1].gridCell).toEqual({ staff: 0, day: "2026-10-02", text: "(LE)9N", marks: ["le"] });
      // The layout for the preview: every day column and every staff row, even one without shifts
      expect(p.grid?.days).toHaveLength(31);
      expect(p.grid?.days[0]).toEqual({ key: "2026-10-01", valid: true });
      expect(p.grid?.staff.map((s) => s.employeeId)).toEqual(["0037", "0265"]);
    });

    it("needs a month header", () => {
      const rows = gridHeader("");
      expect(() =>
        parseTimetableAssignmentsFile(book(["timetable assignments", [...rows, ["Alice", "0037", "9N", ...Array(30).fill(null)]]], staffs, timetables))
      ).toThrow(/month header/);
    });
  });
});

describe("parseLeavesFile", () => {
  const types: Sheet = [
    "_staffLeaveTypes",
    [
      ["id", "code", "name"],
      [1, "ANNUAL", "ลาพักร้อน"],
      [2, "SICK", "ลาป่วย"],
    ],
  ];
  const statuses: Sheet = [
    "_staffLeaveStatus",
    [
      ["id", "code", "name"],
      [3, "APPROVED", "อนุมัติ"],
      [2, "PENDING", "รออนุมัติ"],
    ],
  ];
  const header = [
    "employee",
    "staffId",
    "Leave Type",
    "staffLeaveTypeId",
    "Leave Status",
    "staffLeaveStatusId",
    "reason",
    "startDate",
    "endDate",
    "amountDay",
    "approverNote",
    "reviewedBy",
    "reviewedDate",
  ];

  it("builds the payload and counts days when amountDay is blank", () => {
    const p = parseLeavesFile(
      book(
        [
          "leaves",
          [
            header,
            ["Bob Baker", "", "SICK", "", "APPROVED", "", "Flu", "2026-12-24", "2026-12-26", "", "ok", "hr", "2026-12-23 10:15:00"],
          ],
        ],
        staffs,
        types,
        statuses
      ),
      { canReview: true }
    );
    expect(p.errorCount).toBe(0);
    expect(p.rows[0].display.employeeId).toBe("0265");
    expect(p.rows[0].payload).toEqual({
      staffId: 522,
      staffLeaveTypeId: 2,
      staffLeaveStatusId: 3,
      reason: "Flu",
      startDate: "2026-12-24T00:00:00",
      endDate: "2026-12-26T00:00:00",
      amountDay: 3,
      approverNote: "ok",
      reviewedBy: "hr",
      reviewedDate: "2026-12-23T10:15:00",
    });
  });

  it("shows the name and Employee ID of a row given only by staffId", () => {
    const p = parseLeavesFile(
      book(
        [
          "leaves",
          [header, ["", 522, "SICK", "", "APPROVED", "", "", "2026-12-24", "2026-12-24", "", "", "", ""]],
        ],
        staffs,
        types,
        statuses
      ),
      { canReview: true }
    );
    expect(p.rows[0].display.employee).toBe("Bob Baker");
    expect(p.rows[0].display.employeeId).toBe("0265");
    expect(p.rows[0].payload?.staffId).toBe(522);
  });

  it("keeps a given half day and reports bad rows", () => {
    const p = parseLeavesFile(
      book(
        [
          "leaves",
          [
            header,
            ["Alice Able", "", "ANNUAL", "", "PENDING", "", "", "2026-12-24", "2026-12-24", 0.5, "", "", ""],
            ["Alice Able", "", "VACATION", "", "PENDING", "", "", "2026-12-26", "2026-12-24", "", "", "", ""],
            ["Alice Able", "", "", "", "", "", "Only a reason", "", "", "", "", "", ""],
          ],
        ],
        staffs,
        types,
        statuses
      ),
      { canReview: true }
    );
    expect(p.rows[0].payload?.amountDay).toBe(0.5);
    expect(p.rows[1].errors).toEqual(['Leave Type "VACATION" not found', "End Date is before Start Date"]);
    expect(p.rows[2].errors).toEqual(
      expect.arrayContaining(["Leave Type is required", "Leave Status is required", "Start Date is required"])
    );
    expect(p.validCount).toBe(1);
  });

  it("accepts the newer template headers (employee name, start date, end date, reviewed date)", () => {
    const p = parseLeavesFile(
      book(
        [
          "leaves",
          [
            ["employee name", "Leave Type", "Leave Status", "reason", "start date", "end date", "amountDay", "approverNote", "reviewedBy", "reviewed date"],
            ["Bob Baker", "SICK", "APPROVED", "Flu", "2026-12-24", "2026-12-25", 2, "ok", "hr", "2026-12-23 10:15:00"],
          ],
        ],
        staffs,
        types,
        statuses
      ),
      { canReview: true }
    );
    expect(p.errorCount).toBe(0);
    expect(p.rows[0].display.employee).toBe("Bob Baker");
    expect(p.rows[0].display.employeeId).toBe("0265");
    expect(p.rows[0].payload?.staffId).toBe(522);
    expect(p.rows[0].payload?.reviewedDate).toBe("2026-12-23T10:15:00");
  });
});

describe("date cells", () => {
  it("reads a real Excel date cell as the same day in Asia/Bangkok", () => {
    const prev = process.env.TZ;
    process.env.TZ = "Asia/Bangkok";
    try {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet([
        ["employee", "employeeId", "onDate", "timetable", "timeTableCode"],
        ["", "0037", 46000, "", "9N"],
      ]);
      ws.C2.z = "yyyy-mm-dd";
      XLSX.utils.book_append_sheet(wb, ws, "timetable assignments");
      const data = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
      expect(parseTimetableAssignmentsFile(data).rows[0].payload?.onDate).toBe("2025-12-09T00:00:00");
    } finally {
      process.env.TZ = prev;
    }
  });
});

describe("leave import rules", () => {
  const header = ["employee", "staffId", "Leave Type", "staffLeaveTypeId", "Leave Status", "staffLeaveStatusId",
    "reason", "startDate", "endDate", "amountDay", "approverNote", "reviewedBy", "reviewedDate"];
  // ids straight from the id columns (no lookup sheets): status 2 Pending, 3 Approved
  const file = (...rows: unknown[][]) => book(["leaves", [header, ...rows]]);

  it("needs Edit for non-Pending leave and drops review fields of Pending leave", () => {
    const data = file(
      ["", 5, "", 1, "", 3, "", "2026-12-01", "2026-12-01", "", "ok", "boss", "2026-11-30"],
      ["", 6, "", 1, "", 2, "", "2026-12-01", "2026-12-01", "", "x", "boss", ""]
    );
    const noEdit = parseLeavesFile(data, { canReview: false });
    expect(noEdit.rows[0].errors[0]).toMatch(/Only Pending/);
    expect(noEdit.rows[1].payload).toMatchObject({ staffLeaveStatusId: 2, reviewedBy: null, approverNote: null });
    expect(noEdit.rows[1].notes[0]).toMatch(/ignored/);
    const withEdit = parseLeavesFile(data, { canReview: true });
    expect(withEdit.rows[0].payload).toMatchObject({ staffLeaveStatusId: 3, reviewedBy: "boss" });
  });

  it("flags leave that overlaps inside the file or saved leave", () => {
    const p = parseLeavesFile(
      file(
        ["", 5, "", 1, "", 2, "", "2026-12-01", "2026-12-03", "", "", "", ""],
        ["", 5, "", 1, "", 2, "", "2026-12-03", "2026-12-04", "", "", "", ""],
        ["", 7, "", 1, "", 2, "", "2026-12-10", "2026-12-10", "", "", "", ""],
        ["", 8, "", 1, "", 2, "", "2026-12-10", "2026-12-10", "", "", "", ""]
      ),
      { canReview: true }
    );
    expect(p.rows[1].errors).toEqual(["Overlaps the leave in row 2"]);
    const saved = [
      { id: 1, staffId: 7, staffLeaveTypeId: 1, staffLeaveStatusId: 2, startDate: "2026-12-09T00:00:00", endDate: "2026-12-11T00:00:00" },
      { id: 2, staffId: 8, staffLeaveTypeId: 1, staffLeaveStatusId: 4, startDate: "2026-12-10T00:00:00", endDate: "2026-12-10T00:00:00" },
    ] as any;
    const checked = checkLeavesAgainstSaved(p, saved);
    expect(checked.rows[2].errors).toEqual(["Overlaps leave already saved (2026-12-09 – 2026-12-11)"]);
    expect(checked.rows[3].payload).not.toBeNull(); // the saved one was rejected
    expect(checked.validCount).toBe(2);
  });
});

describe("checkAssignmentsAgainstSaved", () => {
  const p = parseTimetableAssignmentsFile(
    book(["timetable assignments", [
      ["employee", "employeeId", "onDate", "timetable", "timeTableCode"],
      ["", "0037", "2026-12-24", "", "9N"],
      ["", "0038", "2026-12-24", "", "DAY"],
      ["", "0039", "2026-12-24", "", "DAY"],
    ]])
  );
  const saved = [
    { timeAttendanceId: 11, employeeId: "0037", onDate: "2026-12-24T00:00:00", timeTableCode: "DAY" },
    { timeAttendanceId: 12, employeeId: "0038", onDate: "2026-12-24T00:00:00", timeTableCode: "DAY" },
  ] as any;

  it("still imports a row on a day that already has a shift, with a warning and id 0", () => {
    const checked = checkAssignmentsAgainstSaved(p, saved);
    expect(checked.rows[0].errors).toEqual([]);
    expect(checked.rows[0].notes).toEqual(["Replaces shift DAY already saved on this date"]);
    expect(checked.rows[0].payload?.timeAttendanceId).toBe(0);
    expect(checked.rows[1].notes).toEqual(["Already saved with this shift: it will be saved again"]);
    expect(checked.rows[1].payload?.timeAttendanceId).toBe(0);
    expect(checked.rows[2].payload?.timeAttendanceId).toBe(0);
    expect(checked.rows[2].notes).toEqual([]);
    expect(checked.validCount).toBe(3);
    expect(checked.errorCount).toBe(0);
  });

  it("reads the saved day off / leave from assignState", () => {
    const marked = parseTimetableAssignmentsFile(
      book(["timetable assignments", [
        ["employee", "employeeId", "onDate", "timetable", "timeTableCode"],
        ["", "0037", "2026-12-24", "*DAY", "DAY"],
        ["", "0038", "2026-12-24", "DAY", "DAY"],
      ]])
    );
    const checked = checkAssignmentsAgainstSaved(marked, [
      { timeAttendanceId: 11, employeeId: "0037", onDate: "2026-12-24T00:00:00", timeTableCode: "DAY", assignState: "off" },
      { timeAttendanceId: 12, employeeId: "0038", onDate: "2026-12-24T00:00:00", timeTableCode: "DAY", assignState: "stop" },
    ] as any);
    expect(checked.rows.map((r) => r.payload?.timeTableCode)).toEqual(["*DAY", "DAY"]);
    expect(checked.rows[0].notes).toEqual(["Already saved with this shift: it will be saved again"]);
    expect(checked.rows[1].notes).toEqual(["Replaces shift (LE)DAY already saved on this date"]);
  });

  it("keeps a * / (LE) mark from the list layout and checks the code after it", () => {
    const list = parseTimetableAssignmentsFile(
      book(["timetable assignments", [
        ["employee", "employeeId", "onDate", "timetable", "timeTableCode"],
        ["", "0037", "2026-12-24", "*DAY", "DAY"],
        ["", "0038", "2026-12-24", "", "(LE)9N"],
      ]])
    );
    expect(list.errorCount).toBe(0);
    expect(list.rows.map((r) => r.payload?.timeTableCode)).toEqual(["*DAY", "(LE)9N"]);
  });
});

describe("importTimetableAssignments", () => {
  const item = (id: number, emp: string) => ({
    timeAttendanceId: id,
    employeeId: emp,
    onDate: "2026-12-24T00:00:00",
    timeTableCode: "*DAY",
  });

  it("sends every row in one import", async () => {
    post.mockReset();
    post.mockResolvedValue({ data: { message: "success", responseData: 3 } });
    const items = [item(0, "0039"), item(0, "0037"), item(0, "0038")];
    expect(await importTimetableAssignments(items)).toBe(3);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][0]).toBe("/migration/import-list-staff-timetable-assignments");
    expect(post.mock.calls[0][1]).toEqual(items);
  });

  it("reports the server's error", async () => {
    post.mockReset();
    post.mockResolvedValue({ data: { message: "error", responseData: null, error: "Timetable not found" } });
    await expect(importTimetableAssignments([item(0, "0037")])).rejects.toThrow("Timetable not found");
  });
});

describe("readImportResponse", () => {
  it("accepts only a real success", () => {
    expect(readImportResponse({ message: "success", responseData: 3 }, "x")).toBe(3);
    expect(readImportResponse({ message: "success", responseData: null }, "x")).toBeNull();
    expect(() => readImportResponse({ message: "Employee 0300 not found", responseData: null }, "x")).toThrow("Employee 0300 not found");
    expect(() => readImportResponse({ message: "success", error: "bad" }, "x")).toThrow("bad");
    expect(() => readImportResponse({ message: "success", responseData: 1, errors: ["row 2: bad date"] }, "x")).toThrow("row 2: bad date");
    expect(() => readImportResponse(undefined, "Failed")).toThrow("Failed");
  });
});
