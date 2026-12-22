import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/axios.config", () => ({ default: {} }));

import {
  defaultDisplayPosition,
  mappingOrgIds,
  positionDisplayName,
  toMappingUpsertRequest,
  toPositionMappingOptions,
  type StaffDepartmentMapping,
  type StaffDepartmentMappingFormValues,
} from "./staff-department-mapping";

const values: StaffDepartmentMappingFormValues = {
  positionId: "  P-001 ",
  displayPosition: " Aircraft Mechanic Manager ",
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
    expect(toMappingUpsertRequest(9, values)).toEqual({
      ...values,
      id: 9,
      positionId: "P-001",
      displayPosition: "Aircraft Mechanic Manager",
    });
  });

  it("clears only the AMO145 links when AMO145 is off, keeping division and job title", () => {
    expect(toMappingUpsertRequest(0, { ...values, isAmo145: false })).toEqual({
      id: 0,
      positionId: "P-001",
      displayPosition: "Aircraft Mechanic Manager",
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

describe("displayPosition", () => {
  it("sends null when Position Display is blank", () => {
    expect(toMappingUpsertRequest(0, { ...values, displayPosition: "  " }).displayPosition).toBeNull();
  });

  it("defaults to Job Title then Position Level, skipping a missing part", () => {
    expect(defaultDisplayPosition("Aircraft Mechanic", "Manager")).toBe("Aircraft Mechanic Manager");
    expect(defaultDisplayPosition("Aircraft Mechanic", "")).toBe("Aircraft Mechanic");
    expect(defaultDisplayPosition(null, " Manager ")).toBe("Manager");
    expect(defaultDisplayPosition(undefined, undefined)).toBe("");
  });
});

describe("toPositionMappingOptions", () => {
  const ref = (name: string) => ({ id: 1, code: null, name });
  const mapping = (extra: Partial<StaffDepartmentMapping>) =>
    ({ id: 1, positionId: "POS-001", isAmo145: false, ...extra }) as StaffDepartmentMapping;

  it("names the position by Position Display, then by the Position master", () => {
    const [withDisplay, withoutDisplay] = toPositionMappingOptions([
      mapping({ displayPosition: "Aircraft Mechanic Manager", staffDepartmentPositionObj: ref("Mechanic") }),
      mapping({ displayPosition: " ", staffDepartmentPositionObj: ref("Mechanic") }),
    ]);
    expect(withDisplay.positionName).toBe("Aircraft Mechanic Manager");
    expect(withoutDisplay.positionName).toBe("Mechanic");
  });
});

describe("mappingOrgIds", () => {
  it("maps the mapping's organisation ids onto the staff record fields", () => {
    expect(
      mappingOrgIds({
        staffUnitId: 11, staffDivisionId: 10, staffDepartmentId: 38,
        staffDepartmentPositionId: null, staffDepartmentPositionLevelId: 20, staffJobTitleId: 48,
      } as StaffDepartmentMapping)
    ).toEqual({
      underCLevelId: 11, staffDivisionId: 10, staffDepartmentId: 38,
      staffDepartmentPositionId: null, staffDepartmentPositionLevelId: 20, staffJobTitleId: 48,
    });
  });

  it("gives nulls without a mapping", () => {
    expect(Object.values(mappingOrgIds(null)).every((v) => v === null)).toBe(true);
  });
});

describe("positionDisplayName", () => {
  const option = (positionName: string, department: string | null) => ({
    positionName,
    mapping: { staffDepartmentObj: department ? { id: 1, code: null, name: department } : null } as StaffDepartmentMapping,
  });

  it("drops a trailing (Department) that is the mapping's own department", () => {
    expect(positionDisplayName(option("Duty Engineer - Senior Specialist (Maintenance)", "Maintenance"))).toBe("Duty Engineer - Senior Specialist");
    expect(positionDisplayName(option("QA - Specialist (compliance monitoring)", "Compliance Monitoring"))).toBe("QA - Specialist");
  });

  it("keeps other brackets and names without a department", () => {
    expect(positionDisplayName(option("Government Relations (HKT) - Senior Officer", "Government Relations"))).toBe("Government Relations (HKT) - Senior Officer");
    expect(positionDisplayName(option("Mechanic (B1)", "Maintenance"))).toBe("Mechanic (B1)");
    expect(positionDisplayName(option("Duty Engineer (Maintenance)", null))).toBe("Duty Engineer (Maintenance)");
    expect(positionDisplayName(null)).toBe("");
  });
});
