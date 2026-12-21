import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/axios.config", () => ({ default: {} }));

import { inactiveStaffLabel } from "./time-leave.hooks";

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
