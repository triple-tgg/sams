import { describe, expect, it, vi } from "vitest";

const post = vi.fn();
const get = vi.fn();
vi.mock("@/lib/axios.config", () => ({
  default: { post: (...a: unknown[]) => post(...a), get: (...a: unknown[]) => get(...a) },
}));

import {
  assignmentKey,
  dateKeyOf,
  getAssignments,
  getAssignmentsInRange,
  getAssignmentsOnDates,
  indexAssignments,
  monthDateKeys,
  shiftMonth,
  shiftWeek,
  toApiDateTime,
  toDateKey,
  weekDateKeys,
  displayCode,
  shiftKindOf,
  timeTableCodeKey,
  runAutoRoster,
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
  // Fake API: 25 staff a day from 2026-12-20 to 2026-12-31 (300 rows), filtered by startDate / endDate and paged
  const fakeRows = Array.from({ length: 12 }, (_, d) =>
    Array.from({ length: 25 }, (_, n) => ({
      timeAttendanceId: d * 100 + n,
      employeeId: `E${n}`,
      onDate: `2026-12-${String(20 + d).padStart(2, "0")}T00:00:00`,
      timeTableCode: "AA",
    }))
  ).flat();
  const fakeApi = () =>
    post
      .mockReset()
      .mockImplementation(async (_url: string, body: { startDate: string; endDate: string; page: number; perPage: number }) => {
        const hits = fakeRows.filter((r) => r.onDate.slice(0, 10) >= body.startDate && r.onDate.slice(0, 10) <= body.endDate);
        return {
          data: { responseData: hits.slice((body.page - 1) * body.perPage, body.page * body.perPage), total: hits.length },
        };
      });

  it("asks one date range from the first to the last date and keeps only the asked dates", async () => {
    fakeApi();
    const rows = await getAssignmentsOnDates(["2026-12-24", "2026-12-21"]);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][1]).toMatchObject({
      startDate: "2026-12-21",
      endDate: "2026-12-24",
      perPage: 100,
      employeeId: null,
      timeTableCode: null,
    });
    expect(rows).toHaveLength(50);
    expect(new Set(rows.map((r) => r.onDate.slice(0, 10)))).toEqual(new Set(["2026-12-21", "2026-12-24"]));
  });

  it("loads every page after the first", async () => {
    fakeApi();
    const rows = await getAssignmentsInRange("2026-12-20", "2026-12-31");
    expect(rows).toHaveLength(300);
    expect(new Set(rows.map((r) => r.timeAttendanceId)).size).toBe(300);
    expect(post).toHaveBeenCalledTimes(3);
    expect(post.mock.calls.map((c) => c[1].page)).toEqual([1, 2, 3]);
  });

  it("sends one date as startDate = endDate, because the API ignores onDate", async () => {
    fakeApi();
    await getAssignments({ onDate: "2026-12-24", page: 1, perPage: 20 });
    expect(post.mock.calls[0][1]).toMatchObject({ startDate: "2026-12-24", endDate: "2026-12-24" });
  });

  it("asks nothing for no dates", async () => {
    post.mockReset();
    expect(await getAssignmentsOnDates([])).toEqual([]);
    expect(post).not.toHaveBeenCalled();
  });
});

describe("month helpers", () => {
  it("lists every date of the month", () => {
    const keys = monthDateKeys(new Date(2028, 1, 10));
    expect(keys).toHaveLength(29);
    expect(keys[0]).toBe("2028-02-01");
    expect(keys[28]).toBe("2028-02-29");
  });

  it("moves by months and keeps the day inside the month", () => {
    expect(toDateKey(shiftMonth(new Date(2027, 0, 31), 1))).toBe("2027-02-28");
    expect(toDateKey(shiftMonth(new Date(2026, 11, 15), 1))).toBe("2027-01-15");
    expect(toDateKey(shiftMonth(new Date(2026, 0, 15), -1))).toBe("2025-12-15");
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

describe("runAutoRoster", () => {
  it("calls GET /staff/auto-router/manual and returns the body", async () => {
    get.mockReset();
    get.mockResolvedValueOnce({ data: { message: "success", responseData: true } });
    await expect(runAutoRoster()).resolves.toEqual({ message: "success", responseData: true });
    expect(get).toHaveBeenCalledTimes(1);
    expect(get.mock.calls[0][0]).toBe("/staff/auto-router/manual");
    expect(post).not.toHaveBeenCalledWith("/staff/auto-router/manual", expect.anything());
  });

  it("throws the server's message on failure", async () => {
    get.mockReset();
    get.mockRejectedValueOnce({ response: { data: { error: "Roster is already running" } } });
    await expect(runAutoRoster()).rejects.toThrow("Roster is already running");
  });
});
