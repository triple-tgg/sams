import { createCodeNameMasterApi, type CodeNameMasterItem } from "@/lib/api/master/code-name-master";
import type { StaffDepartmentMapping } from "@/lib/api/master/staff-department-mapping";

// ──────────────────────────────────────────────────────────────
// Departments and positions of the two organizations (Company, AMO145).
//
// Each is a plain code / name / description master. Which position sits in
// which department is set only in the Organization Chart (Department Mapping);
// GET department by id returns those rows as `staffDepartmentMappings`.
// ──────────────────────────────────────────────────────────────

export const companyDepartmentApi = createCodeNameMasterApi("/master/staff-departments", "department", {
  list: "/master/staff-departments/list",
  byId: (id) => `/master/staff-departments/${id}`,
  upsert: "/master/staff-departments-upsert",
  remove: "/master/staff-departments-delete",
});

export const companyPositionApi = createCodeNameMasterApi("/master/staff-department-positions", "position", {
  list: "/master/staff-department-positions/list",
  byId: (id) => `/master/staff-department-positions/${id}`,
  upsert: "/master/staff-department-positions-upsert",
  remove: "/master/staff-department-positions-delete",
});

export const amo145DepartmentApi = createCodeNameMasterApi("/master/staffDepartmentAmo145s", "AMO145 department", {
  list: "/master/staffDepartmentAmo145s/listdata",
  byId: (id) => `/master/staffDepartmentAmo145s/${id}`,
  upsert: "/master/staffDepartmentAmo145s/upsert",
  remove: "/master/staffDepartmentAmo145s/delete",
});

export const amo145PositionApi = createCodeNameMasterApi("/master/staffDepartmentPositionAmo145s", "AMO145 position", {
  list: "/master/staffDepartmentPositionAmo145s/listdata",
  byId: (id) => `/master/staffDepartmentPositionAmo145s/${id}`,
  upsert: "/master/staffDepartmentPositionAmo145s/upsert",
  remove: "/master/staffDepartmentPositionAmo145s/delete",
});

/** A department as GET by id returns it: with the Organization Chart rows that use it. */
export interface DepartmentWithMappings extends CodeNameMasterItem {
  staffDepartmentMappings?: StaffDepartmentMapping[] | null;
}

/** The live Organization Chart rows of a department, sorted by Position ID. */
export function departmentMappings(item: CodeNameMasterItem | null | undefined): StaffDepartmentMapping[] {
  const rows = (item as DepartmentWithMappings | null | undefined)?.staffDepartmentMappings ?? [];
  return rows
    .filter((m) => m.isdelete !== true)
    .sort((a, b) => (a.positionId ?? "").localeCompare(b.positionId ?? "", undefined, { numeric: true }));
}

export type OrganizationKind = "company" | "amo145";

/** Mapping fields that point at each master, per organization. */
export const MAPPING_FIELDS = {
  company: {
    department: "staffDepartmentId",
    position: "staffDepartmentPositionId",
    level: "staffDepartmentPositionLevelId",
    unit: "staffUnitId",
    division: "staffDivisionId",
    jobTitle: "staffJobTitleId",
  },
  amo145: {
    department: "staffDepartmentAmo145Id",
    position: "staffDepartmentPositionAmo145Id",
    level: "staffDepartmentPositionLevelAmo145Id",
    unit: null,
    division: null,
    jobTitle: null,
  },
} as const satisfies Record<OrganizationKind, Record<string, keyof StaffDepartmentMapping | null>>;

/** How many live Organization Chart rows point at each id of one mapping field. */
export function countMappingsBy(
  mappings: StaffDepartmentMapping[] | null | undefined,
  field: keyof StaffDepartmentMapping
): Map<number, number> {
  const out = new Map<number, number>();
  for (const m of mappings ?? []) {
    if (m.isdelete === true) continue;
    const id = m[field];
    if (typeof id === "number") out.set(id, (out.get(id) ?? 0) + 1);
  }
  return out;
}
