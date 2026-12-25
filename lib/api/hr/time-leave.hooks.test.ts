import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/axios.config", () => ({ default: {} }));

const getQAStaffList = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/qa/staff-management", () => ({ getQAStaffList, getStaffById: vi.fn() }));

import { fetchActiveStaffOptions, inactiveStaffLabel } from "./time-leave.hooks";

describe("fetchActiveStaffOptions", () => {
  it("loads every page, because the API sends total as the rows on that page (192 active staff on staging)", async () => {
    const staff = Array.from({ length: 192 }, (_, i) => ({
      id: i + 1,
      employeeId: String(i + 1).padStart(4, "0"),
      fullNameEn: `Staff ${i + 1}`,
      stationObj: { code: "BKK" },
    }));
    getQAStaffList.mockImplementation(async ({ page, perPage }: { page: number; perPage: number }) => {
      const rows = staff.slice((page - 1) * perPage, page * perPage);
      return { responseData: rows, total: rows.length, totalAll: staff.length };
    });
    const options = await fetchActiveStaffOptions();
    expect(options).toHaveLength(192);
    expect(options.at(-1)).toMatchObject({ employeeId: "0192", label: "0192 · Staff 192", stationCode: "BKK" });
    expect(getQAStaffList).toHaveBeenCalledTimes(2);
    expect(getQAStaffList.mock.calls[0][0]).toMatchObject({ isActive: true, perPage: 100 });
  });
});

describe("inactiveStaffLabel", () => {
  it("names staff who are not in the active list", () => {
    expect(inactiveStaffLabel({ id: 342, employeeId: "0037", fullNameEn: "Jane Doe", isActive: false })).toBe(
      "0037 · Jane Doe (inactive)"
    );
    expect(inactiveStaffLabel({ id: 5, employeeId: "0005", fullNameEn: null, name: "สมชาย", isActive: true })).toBe(
      "0005 · สมชาย"
    );
    expect(inactiveStaffLabel({ id: 9, employeeId: null, fullNameEn: null, name: null })).toBe("Staff 9");
  });
});
