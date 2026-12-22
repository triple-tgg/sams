import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/axios.config", () => ({ default: {} }));

import {
  EMPTY_POSITION_MAPPING_SELECTION,
  masterFieldOptions,
  matchPositionMappings,
  positionMappingFieldOptions,
  resolvePositionMapping,
  selectionFromPositionMapping,
  type PositionMappingSelection,
} from "./position-mapping-fields";
import { toPositionMappingOptions, type StaffDepartmentMapping } from "./staff-department-mapping";

const ref = (id: number, name: string) => ({ id, code: null, name });

const mapping = (
  id: number,
  parts: { unit?: number; division?: number; department?: number; jobTitle?: number; display: string }
): StaffDepartmentMapping => ({
  id,
  positionId: `POS-${id}`,
  displayPosition: parts.display,
  isAmo145: false,
  staffUnitId: parts.unit ?? null,
  staffUnitObj: parts.unit ? ref(parts.unit, `Unit ${parts.unit}`) : null,
  staffDivisionId: parts.division ?? null,
  staffDivisionObj: parts.division ? ref(parts.division, `Division ${parts.division}`) : null,
  staffDepartmentId: parts.department ?? null,
  staffDepartmentObj: parts.department ? ref(parts.department, `Department ${parts.department}`) : null,
  staffJobTitleId: parts.jobTitle ?? null,
  staffJobTitleObj: parts.jobTitle ? ref(parts.jobTitle, `Title ${parts.jobTitle}`) : null,
  staffDepartmentPositionId: null,
  staffDepartmentPositionLevelId: null,
  staffDepartmentAmo145Id: null,
  staffDepartmentPositionAmo145Id: null,
  staffDepartmentPositionLevelAmo145Id: null,
  staffDepartmentPositionAmo145IdReportTo: null,
});

const options = toPositionMappingOptions([
  mapping(1, { unit: 10, division: 20, department: 30, jobTitle: 40, display: "Duty Engineer Manager" }),
  mapping(2, { unit: 10, division: 20, department: 30, jobTitle: 40, display: "Duty Engineer Assistant Manager" }),
  mapping(3, { unit: 10, division: 21, department: 31, jobTitle: 41, display: "Planner" }),
  mapping(4, { unit: 11, display: "Chief Technical Officer" }),
]);

const select = (parts: Partial<PositionMappingSelection>): PositionMappingSelection => ({
  ...EMPTY_POSITION_MAPPING_SELECTION,
  ...parts,
});

describe("selectionFromPositionMapping", () => {
  it("fills every field the mapping sets and leaves the rest empty", () => {
    expect(selectionFromPositionMapping(options[0])).toEqual({
      unit: "10",
      division: "20",
      department: "30",
      jobTitle: "40",
      positionDisplay: "duty engineer manager",
    });
    expect(selectionFromPositionMapping(options[3])).toEqual(
      select({ unit: "11", positionDisplay: "chief technical officer" })
    );
    expect(selectionFromPositionMapping(null)).toEqual(EMPTY_POSITION_MAPPING_SELECTION);
  });
});

describe("matchPositionMappings", () => {
  it("returns nothing when no field is chosen", () => {
    expect(matchPositionMappings(options, EMPTY_POSITION_MAPPING_SELECTION)).toEqual([]);
  });

  it("keeps the mappings that agree with every chosen field", () => {
    expect(matchPositionMappings(options, select({ unit: "10" })).map((o) => o.id)).toEqual([1, 2, 3]);
    expect(matchPositionMappings(options, select({ unit: "10", jobTitle: "40" })).map((o) => o.id)).toEqual([1, 2]);
    expect(matchPositionMappings(options, select({ division: "21" })).map((o) => o.id)).toEqual([3]);
    expect(matchPositionMappings(options, select({ unit: "11", division: "20" }))).toEqual([]);
  });
});

describe("positionMappingFieldOptions", () => {
  it("lists only values that fit the other chosen fields", () => {
    expect(positionMappingFieldOptions(options, select({ unit: "10" }), "division")).toEqual([
      { value: "20", label: "Division 20" },
      { value: "21", label: "Division 21" },
    ]);
    expect(positionMappingFieldOptions(options, select({ jobTitle: "40" }), "positionDisplay")).toEqual([
      { value: "duty engineer assistant manager", label: "Duty Engineer Assistant Manager" },
      { value: "duty engineer manager", label: "Duty Engineer Manager" },
    ]);
  });

  it("ignores the field's own value, so it can be changed", () => {
    expect(positionMappingFieldOptions(options, select({ unit: "11" }), "unit").map((o) => o.value)).toEqual([
      "10",
      "11",
    ]);
  });

  it("keeps the current value listed when nothing else fits", () => {
    expect(positionMappingFieldOptions(options, select({ unit: "11", division: "20" }), "division")).toEqual([
      { value: "20", label: "Division 20" },
    ]);
  });
});

describe("resolvePositionMapping", () => {
  it("picks the only mapping that fits", () => {
    expect(resolvePositionMapping(options, select({ division: "21" }), null)?.id).toBe(3);
    expect(
      resolvePositionMapping(options, select({ jobTitle: "40", positionDisplay: "duty engineer manager" }), null)?.id
    ).toBe(1);
  });

  it("keeps the current mapping while it still fits", () => {
    expect(resolvePositionMapping(options, select({ unit: "10" }), 2)?.id).toBe(2);
  });

  it("returns null when several or none fit", () => {
    expect(resolvePositionMapping(options, select({ unit: "10" }), null)).toBeNull();
    expect(resolvePositionMapping(options, select({ unit: "10" }), 4)).toBeNull();
    expect(resolvePositionMapping(options, select({ unit: "11", division: "20" }), null)).toBeNull();
  });
});

describe("masterFieldOptions", () => {
  const units = [
    { id: 11, code: "CEO", name: "Chief Executive", isdelete: false },
    { id: 10, code: "CTO", name: null, isdelete: false },
    { id: 12, code: "OLD", name: "Old unit", isdelete: true },
  ];

  it("lists the master rows by name (code when there is no name), leaving out deleted rows", () => {
    expect(masterFieldOptions(units, EMPTY_POSITION_MAPPING_SELECTION, options, "unit")).toEqual([
      { value: "11", label: "Chief Executive" },
      { value: "10", label: "CTO" },
    ]);
  });

  it("does not narrow the list by the other chosen fields", () => {
    expect(masterFieldOptions(units, select({ division: "20" }), options, "unit").map((o) => o.value)).toEqual(["11", "10"]);
  });

  it("keeps a current value whose master row is gone, named from the mappings", () => {
    expect(masterFieldOptions([], select({ department: "30" }), options, "department")).toEqual([
      { value: "30", label: "Department 30" },
    ]);
  });
});
