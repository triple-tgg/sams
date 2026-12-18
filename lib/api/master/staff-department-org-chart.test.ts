import { describe, expect, it } from "vitest";
import type { StaffDepartmentMapping } from "./staff-department-mapping";
import {
  buildAmoChart,
  buildCompanyChart,
  expandableKeys,
  type OrgChartNode,
  type OrgChartRow,
} from "./staff-department-org-chart";

const row = (id: number, item: Partial<StaffDepartmentMapping>, names: Partial<OrgChartRow> = {}): OrgChartRow => ({
  item: { id, positionId: `P-${id}`, isAmo145: false, ...item } as StaffDepartmentMapping,
  unit: "",
  division: "",
  department: "",
  position: "",
  level: "",
  amoDepartment: "",
  amoPosition: "",
  amoLevel: "",
  reportsTo: "",
  ...names,
});

const amo = (id: number, positionId: number | null, reportTo: number | null) =>
  row(
    id,
    { isAmo145: true, staffDepartmentPositionAmo145Id: positionId, staffDepartmentPositionAmo145IdReportTo: reportTo },
    { amoPosition: positionId ? `A${positionId}` : "", reportsTo: reportTo ? `A${reportTo}` : "" }
  );

/** "A1(A2,A3)" */
const shape = (nodes: OrgChartNode[]): string =>
  nodes.map((n) => n.title + (n.children.length ? `(${shape(n.children)})` : "")).join(",");

describe("buildCompanyChart", () => {
  it("groups by unit then department, and keeps the same department apart per unit", () => {
    const units = buildCompanyChart([
      row(1, { staffUnitId: 1, staffDepartmentId: 9 }, { unit: "U1", department: "D9" }),
      row(2, { staffUnitId: 2, staffDepartmentId: 9 }, { unit: "U2", department: "D9" }),
      row(3, { staffUnitId: 1, staffDepartmentId: 9 }, { unit: "U1", department: "D9" }),
    ]);
    expect(shape(units)).toBe("U1(D9),U2(D9)");
    expect(units[0].children[0].rows.map((r) => r.item.id)).toEqual([1, 3]);
    expect(new Set(expandableKeys(units)).size).toBe(2);
  });

  it("puts departments under their division, and keeps those without one under the unit", () => {
    const units = buildCompanyChart([
      row(1, { staffUnitId: 1, staffDivisionId: 5, staffDepartmentId: 9 }, { unit: "U1", division: "V5", department: "D9" }),
      row(2, { staffUnitId: 1, staffDivisionId: null, staffDepartmentId: 8 }, { unit: "U1", department: "D8" }),
      row(3, { staffUnitId: 1, staffDivisionId: 5, staffDepartmentId: 7 }, { unit: "U1", division: "V5", department: "D7" }),
      row(4, { staffUnitId: 1, staffDivisionId: null, staffDepartmentId: 9 }, { unit: "U1", department: "D9" }),
    ]);
    expect(shape(units)).toBe("U1(V5(D9,D7),D8,D9)");
    expect(units[0].children[0].subtitle).toBe("Division");
    expect(units[0].children[0].rows).toHaveLength(0);
    expect(new Set(expandableKeys(units)).size).toBe(4);
  });

  it("keeps mappings without a unit or department", () => {
    const units = buildCompanyChart([row(1, { staffUnitId: null, staffDepartmentId: null })]);
    expect(shape(units)).toBe("Unit not set(Department not set)");
  });
});

describe("buildAmoChart", () => {
  it("nests by Reports to, whatever the row order, and merges rows of one position", () => {
    const chart = buildAmoChart([amo(1, 3, 2), amo(2, 2, 1), amo(3, 1, null), amo(4, 3, 2), row(5, {})]);
    expect(shape(chart.roots)).toBe("A1(A2(A3))");
    expect(chart.roots[0].children[0].children[0].rows).toHaveLength(2);
    expect(chart).toMatchObject({ unplaced: [], conflicts: [], loops: [] });
  });

  it("adds a box for a manager without a mapping", () => {
    const { roots } = buildAmoChart([amo(1, 2, 1)]);
    expect(shape(roots)).toBe("A1(A2)");
    expect(roots[0].isUnmapped).toBe(true);
  });

  it("reports rows without a position and conflicting managers", () => {
    const chart = buildAmoChart([amo(1, 1, null), amo(2, 2, null), amo(3, 3, 1), amo(4, 3, 2), amo(5, null, 1)]);
    expect(shape(chart.roots)).toBe("A1(A3),A2");
    expect(chart.conflicts).toEqual(["A3"]);
    expect(chart.unplaced.map((r) => r.item.id)).toEqual([5]);
  });

  it("cuts loops without losing a position", () => {
    const chart = buildAmoChart([amo(1, 1, 2), amo(2, 2, 1), amo(3, 3, 2), amo(4, 4, 4)]);
    expect(shape(chart.roots)).toBe("A1(A2(A3)),A4");
    expect(chart.loops).toEqual(["A1", "A4"]);
  });
});
