import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/axios.config", () => ({ default: {} }));

import { toMappingUpsertRequest, type StaffDepartmentMappingFormValues } from "./staff-department-mapping";

const values: StaffDepartmentMappingFormValues = {
  positionId: "  P-001 ",
  staffUnitId: 1,
  staffDivisionId: 10,
  staffDepartmentId: 2,
  staffDepartmentPositionId: 3,
  staffDepartmentPositionLevelId: 4,
  staffJobTitleId: 11,
  isAmo145: true,
  staffDepartmentAmo145Id: 5,
  staffDepartmentPositionAmo145Id: 6,
  staffDepartmentPositionLevelAmo145Id: 7,
  staffDepartmentPositionAmo145IdReportTo: 8,
};

describe("toMappingUpsertRequest", () => {
  it("trims the Position ID and keeps every link when AMO145 is on", () => {
    expect(toMappingUpsertRequest(9, values)).toEqual({ ...values, id: 9, positionId: "P-001" });
  });

  it("clears only the AMO145 links when AMO145 is off, keeping division and job title", () => {
    expect(toMappingUpsertRequest(0, { ...values, isAmo145: false })).toEqual({
      id: 0,
      positionId: "P-001",
      staffUnitId: 1,
      staffDivisionId: 10,
      staffDepartmentId: 2,
      staffDepartmentPositionId: 3,
      staffDepartmentPositionLevelId: 4,
      staffJobTitleId: 11,
      isAmo145: false,
      staffDepartmentAmo145Id: null,
      staffDepartmentPositionAmo145Id: null,
      staffDepartmentPositionLevelAmo145Id: null,
      staffDepartmentPositionAmo145IdReportTo: null,
    });
  });
});
