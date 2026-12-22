import { describe, expect, it, vi } from "vitest";

const post = vi.fn();
vi.mock("@/lib/axios.config", () => ({ default: { post: (...a: unknown[]) => post(...a) } }));

import {
  assignmentKey,
  dateKeyOf,
  getAssignmentsOnDates,
  indexAssignments,
  MAX_PER_PAGE,
  shiftWeek,
  toApiDateTime,
  weekDateKeys,
  displayCode,
  shiftKindOf,
  timeTableCodeKey,
} from "./staff-time-table-assignment";

describe("dates", () => {
  it("gives the Monday-first week of any day", () => {
    expect(weekDateKeys(new Date(2026, 11, 19))).toEqual([
      "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20",
    ]);
    // Sunday belongs to the week that started the Monday before
    expect(weekDateKeys(new Date(2026, 11, 20))[0]).toBe("2026-12-14");
    // Across a year end
    expect(weekDateKeys(new Date(2027, 0, 1))).toEqual([
      "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03",
    ]);
  });

  it("moves by weeks and converts API dates", () => {
    expect(weekDateKeys(shiftWeek(new Date(2026, 11, 19), 1))[0]).toBe("2026-12-21");
    expect(dateKeyOf("2026-12-21T00:00:00")).toBe("2026-12-21");
    expect(toApiDateTime("2026-12-21")).toBe("2026-12-21T00:00:00");
  });
});

describe("indexAssignments", () => {
  it("groups by employee and date, ignoring case and spaces in the employee id", () => {
    const map = indexAssignments([
      { timeAttendanceId: 1, employeeId: "ts001 ", onDate: "2026-12-21T00:00:00", timeTableCode: "AA" },
      { timeAttendanceId: 2, employeeId: "TS001", onDate: "2026-12-21T00:00:00", timeTableCode: "BB" },
      { timeAttendanceId: 3, employeeId: "TS001", onDate: "2026-12-22T00:00:00", timeTableCode: "AA" },
    ]);
    expect(map.get(assignmentKey("TS001", "2026-12-21"))?.map((a) => a.timeAttendanceId)).toEqual([1, 2]);
    expect(map.get(assignmentKey("ts001", "2026-12-22"))).toHaveLength(1);
  });
});

describe("getAssignmentsOnDates", () => {
  it("asks once per date and follows pages", async () => {
    post.mockReset().mockImplementation(async (_url: string, body: { onDate: string; page: number; perPage: number }) => {
      const total = body.onDate === "2026-12-21" ? body.perPage + 1 : 1;
      const count = body.page === 1 ? Math.min(total, body.perPage) : total - body.perPage;
      return {
        data: {
          responseData: Array.from({ length: count }, (_, i) => ({
            timeAttendanceId: body.page * 1000 + i,
            employeeId: "E",
            onDate: body.onDate,
            timeTableCode: "AA",
          })),
          total,
        },
      };
    });
    const rows = await getAssignmentsOnDates(["2026-12-21", "2026-12-22"]);
    expect(rows).toHaveLength(MAX_PER_PAGE + 2); // one more than a page on the 21st + 1 on the 22nd
    expect(post.mock.calls[0][1].perPage).toBe(100);
    expect(post).toHaveBeenCalledTimes(3);
    expect(post.mock.calls[0][1]).toMatchObject({ onDate: "2026-12-21", employeeId: null, timeTableCode: null });
  });
});

describe("timeTableCodeKey", () => {
  it("drops the * and (LE) marks so a saved code finds its Time Table", () => {
    expect(timeTableCodeKey("*BKK-D")).toBe("BKK-D");
    expect(timeTableCodeKey(" (le) * bkk-n ")).toBe("BKK-N");
    expect(timeTableCodeKey("BKK Office")).toBe("BKK OFFICE");
    expect(timeTableCodeKey(null)).toBe("");
  });
});

describe("shiftKindOf", () => {
  it("reads the first mark: * day off, (LE) leave, none a work day", () => {
    expect(shiftKindOf("*BKK-D")).toBe("dayOff");
    expect(shiftKindOf(" (le)BKK-N")).toBe("leave");
    expect(shiftKindOf("(LE)*BKK-N")).toBe("leave");
    expect(shiftKindOf("BKK-D")).toBe("work");
    expect(shiftKindOf(null)).toBe("work");
  });
});

describe("assignState", () => {
  it("gives the kind when the code has no mark, the mark winning otherwise", () => {
    expect(shiftKindOf("BKK-D", "off")).toBe("dayOff");
    expect(shiftKindOf("BKK-N", "STOP")).toBe("leave");
    expect(shiftKindOf("BKK-D", "on")).toBe("work");
    expect(shiftKindOf("BKK-D", "unknown")).toBe("work");
    expect(shiftKindOf("*BKK-D", "on")).toBe("dayOff");
  });

  it("shows the code as HR writes it", () => {
    expect(displayCode({ timeTableCode: "BKK-D", assignState: "off" })).toBe("*BKK-D");
    expect(displayCode({ timeTableCode: "BKK-N", assignState: "stop" })).toBe("(LE)BKK-N");
    expect(displayCode({ timeTableCode: "BKK-D", assignState: "on" })).toBe("BKK-D");
    expect(displayCode({ timeTableCode: "*BKK-D", assignState: "off" })).toBe("*BKK-D");
    expect(displayCode({ timeTableCode: null })).toBe("");
  });
});
