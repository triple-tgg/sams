import { describe, expect, it } from "vitest";
import type { GridDay } from "@/lib/api/roster-platform/schedule/types";
import { addMonths, csvText, filterParams, hours, isDate, mondayOf, monthEnd, parseScheduleState, rangeLabel, rangeOf, rectangle, shiftTimes, splitByPeriod, stepRange } from "./grid";

describe("dates", () => {
  it("finds week and month ranges, across year ends", () => {
    expect(mondayOf("2026-12-20")).toBe("2026-12-14");
    expect(mondayOf("2026-12-14")).toBe("2026-12-14");
    expect(rangeOf("week", "2027-01-01")).toEqual({ from: "2026-12-28", to: "2027-01-03" });
    expect(rangeOf("month", "2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(addMonths("2026-12-31", 1)).toBe("2027-01-01");
    expect(stepRange("month", "2027-01-31", -1)).toBe("2026-12-01");
    expect(monthEnd("2026-12-05")).toBe("2026-12-31");
    expect(rangeLabel("2026-12-28", "2027-01-03")).toBe("28 Dec – 3 Jan 2027");
  });
  it("rejects bad dates", () => {
    expect(isDate("2026-02-30")).toBe(false);
    expect(isDate("x")).toBe(false);
    expect(isDate(null)).toBe(false);
  });
});

describe("URL state", () => {
  it("reads and falls back", () => {
    const s = parseScheduleState(new URLSearchParams("view=month&groupBy=TEAM&pos=B1&types=A320,A321&from=2026-12-02"), "2026-12-07");
    expect(s).toEqual({ view: "month", anchor: "2026-12-02", groupBy: "TEAM", filters: { positions: ["CS"], licenseCategories: ["B1"], aircraftTypeCodes: ["A320", "A321"] } });
    expect(parseScheduleState(new URLSearchParams("view=x&groupBy=y&from=bad"), "2026-12-07")).toEqual({ view: "week", anchor: "2026-12-07", groupBy: "PERSON", filters: {} });
    expect(filterParams("TEAM", s.filters)).toMatchObject({ groupBy: "TEAM", pos: "B1", types: "A320,A321", q: null });
  });
});

describe("cells", () => {
  it("selects the rectangle in either direction", () => {
    const d = ["2026-12-14", "2026-12-15", "2026-12-16"];
    expect(rectangle("2|2026-12-15", "1|2026-12-14", [1, 2, 3], d)).toEqual(["1|2026-12-14", "1|2026-12-15", "2|2026-12-14", "2|2026-12-15"]);
    expect(rectangle("9|2026-12-15", "1|2026-12-14", [1, 2], d)).toEqual(["1|2026-12-14"]);
  });
  it("splits changes by period and drops days without one", () => {
    const days = [
      { date: "2026-12-31", periodId: 1, versionNo: 3 },
      { date: "2027-01-01", periodId: 2, versionNo: 4 },
      { date: "2027-02-01", periodId: null, versionNo: null },
    ] as GridDay[];
    expect(splitByPeriod(days.map((x) => ({ date: x.date })), days).map((g) => [g.periodId, g.versionNo, g.items.length])).toEqual([[1, 3, 1], [2, 4, 1]]);
  });
});

it("formats shifts, hours and CSV safely", () => {
  expect(shiftTimes([{ start: "07:30", end: "10:30" }, { start: "15:30", end: "21:00" }])).toBe("07:30–10:30 · 15:30–21");
  expect(hours(450)).toBe("7.5");
  expect(hours(null)).toBe("—");
  expect(csvText([["=A1", 'a"b', -2]])).toBe("'=A1,\"a\"\"b\",-2");
});
