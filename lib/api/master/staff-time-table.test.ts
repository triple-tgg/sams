import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/axios.config", () => ({ default: {} }));

import {
  fromTimeInput,
  isOvernight,
  isTimeTableForStation,
  suggestWorkingHours,
  toTimeInput,
  toTimeTableUpsertRequest,
  workDaysLabel,
  type StaffTimeTableFields,
} from "./staff-time-table";

const days = (on: string[]) =>
  Object.fromEntries(
    ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((d) => [
      `isWorkOn${d}`,
      on.includes(d.slice(0, 3)),
    ])
  ) as unknown as StaffTimeTableFields;

describe("time helpers", () => {
  it("converts between API and input times", () => {
    expect(toTimeInput("21:00:00")).toBe("21:00");
    expect(toTimeInput(null)).toBe("");
    expect(fromTimeInput("08:30")).toBe("08:30:00");
    expect(fromTimeInput(" ")).toBeNull();
  });

  it("knows a shift that ends the next day", () => {
    expect(isOvernight("21:00:00", "01:00:00")).toBe(true);
    expect(isOvernight("11:00:00", "00:00:00")).toBe(true);
    expect(isOvernight("08:00:00", "17:00:00")).toBe(false);
    expect(isOvernight("08:00", "")).toBe(false);
  });

  it("suggests working hours minus the rest break, across midnight too", () => {
    expect(suggestWorkingHours("08:00", "17:00", "12:00", "13:00")).toBe(8);
    expect(suggestWorkingHours("21:00", "01:00")).toBe(4);
    expect(suggestWorkingHours("18:00", "07:00", "22:00", "23:00")).toBe(12);
    expect(suggestWorkingHours("08:30", "17:30", "12:00", null)).toBe(9);
    expect(suggestWorkingHours("08:00", "")).toBeNull();
  });
});

describe("workDaysLabel", () => {
  it("names common patterns", () => {
    expect(workDaysLabel(days(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]))).toBe("Every day");
    expect(workDaysLabel(days(["Mon", "Tue", "Wed", "Thu", "Fri"]))).toBe("Mon–Fri");
    expect(workDaysLabel(days(["Mon", "Wed", "Fri"]))).toBe("Mon, Wed, Fri");
    expect(workDaysLabel(days([]))).toBe("No days");
  });
});

describe("toTimeTableUpsertRequest", () => {
  it("trims text, sends HH:mm:ss times and never sends NaN", () => {
    const body = toTimeTableUpsertRequest(0, {
      ...days(["Mon"]),
      code: " BKK-D ",
      stationCode: " ",
      name: " Day ",
      validCheckInTime: "06:00",
      validCheckOutTime: "19:00",
      startRestTime: "",
      endRestTime: "",
      workingHour: Number.NaN,
      allowLateMin: -3,
      allowEarlyMin: 5.6,
      isActive: true,
    });
    expect(body).toMatchObject({
      id: 0,
      code: "BKK-D",
      stationCode: null,
      name: "Day",
      validCheckInTime: "06:00:00",
      validCheckOutTime: "19:00:00",
      startRestTime: null,
      endRestTime: null,
      workingHour: 0,
      allowLateMin: 0,
      allowEarlyMin: 6,
      isWorkOnMonday: true,
      isWorkOnTuesday: false,
    });
  });

  it("keeps a picked station code, trimmed", () => {
    const body = toTimeTableUpsertRequest(5, {
      ...days([]),
      code: "BKK-D",
      stationCode: " BKK ",
      name: "Day",
      validCheckInTime: "06:00",
      validCheckOutTime: "19:00",
      startRestTime: null,
      endRestTime: null,
      workingHour: 12,
      allowLateMin: 0,
      allowEarlyMin: 0,
      isActive: true,
    });
    expect(body.stationCode).toBe("BKK");
    expect(body.id).toBe(5);
  });
});

describe("isTimeTableForStation", () => {
  it("allows a time table with no station at every station", () => {
    expect(isTimeTableForStation({ stationCode: null }, "BKK")).toBe(true);
    expect(isTimeTableForStation({ stationCode: " " }, "HKT")).toBe(true);
  });

  it("allows a station time table only at that station, ignoring case and spaces", () => {
    expect(isTimeTableForStation({ stationCode: "BKK" }, " bkk ")).toBe(true);
    expect(isTimeTableForStation({ stationCode: "BKK" }, "HKT")).toBe(false);
  });

  it("allows every time table for staff without a station", () => {
    expect(isTimeTableForStation({ stationCode: "BKK" }, null)).toBe(true);
  });
});
