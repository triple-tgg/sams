import type { StaffDepartmentMapping } from "@/lib/api/master/staff-department-mapping";

// ──────────────────────────────────────────────────────────────
// Builds the Organization Chart from the department mappings.
//   Company: Unit → Division → Department → positions. A department with
//            no division sits directly under its unit. The API has no "reports to"
//            for company positions, so this is a grouping, not a reporting line.
//   AMO145:  AMO145 position → the AMO145 position it reports to.
// ──────────────────────────────────────────────────────────────

/** A mapping with its linked names already resolved ("" when not set) */
export interface OrgChartRow {
  item: StaffDepartmentMapping;
  unit: string;
  division: string;
  department: string;
  position: string;
  level: string;
  amoDepartment: string;
  amoPosition: string;
  amoLevel: string;
  reportsTo: string;
}

export interface OrgChartNode {
  key: string;
  title: string;
  subtitle: string;
  /** Mappings held by this node */
  rows: OrgChartRow[];
  children: OrgChartNode[];
  /** Only named in "Reports to": no mapping has this AMO145 position */
  isUnmapped?: boolean;
}

export interface AmoChart {
  roots: OrgChartNode[];
  /** AMO145 mappings without an AMO145 position, so they have no place in the chart */
  unplaced: OrgChartRow[];
  /** Titles of positions whose mappings disagree on "Reports to" (the first one is used) */
  conflicts: string[];
  /** Titles of positions whose reporting line loops back to itself (shown at the top) */
  loops: string[];
}

const getOrAdd = (
  map: Map<string, OrgChartNode>,
  siblings: OrgChartNode[],
  key: string,
  title: string
): OrgChartNode => {
  let node = map.get(key);
  if (!node) {
    node = { key, title, subtitle: "", rows: [], children: [] };
    map.set(key, node);
    siblings.push(node);
  }
  return node;
};

/** Unit → Division → Department, each in the order of the mapping list */
export function buildCompanyChart(rows: OrgChartRow[]): OrgChartNode[] {
  const units: OrgChartNode[] = [];
  const nodes = new Map<string, OrgChartNode>();

  for (const row of rows) {
    const unitKey = `unit-${row.item.staffUnitId ?? "none"}`;
    const unit = getOrAdd(nodes, units, unitKey, row.unit || "Unit not set");

    let parent = unit;
    let parentKey = unitKey;
    const divisionId = row.item.staffDivisionId;
    if (divisionId != null) {
      parentKey = `${unitKey}/div-${divisionId}`;
      parent = getOrAdd(nodes, unit.children, parentKey, row.division || "Division not found");
      parent.subtitle = "Division";
    }

    const department = getOrAdd(
      nodes,
      parent.children,
      `${parentKey}/dept-${row.item.staffDepartmentId ?? "none"}`,
      row.department || "Department not set"
    );
    department.rows.push(row);
  }
  return units;
}

/** One node per AMO145 position, placed under the position it reports to */
export function buildAmoChart(rows: OrgChartRow[]): AmoChart {
  const nodes = new Map<number, OrgChartNode>();
  const parentOf = new Map<number, number>();
  const parentNames = new Map<number, string>();
  const unplaced: OrgChartRow[] = [];
  const conflicts = new Set<string>();
  const loops: string[] = [];

  for (const row of rows) {
    if (!row.item.isAmo145) continue;
    const id = row.item.staffDepartmentPositionAmo145Id;
    if (id == null) {
      unplaced.push(row);
      continue;
    }
    let node = nodes.get(id);
    if (!node) {
      node = {
        key: `amo-${id}`,
        title: row.amoPosition,
        subtitle: [row.amoDepartment, row.amoLevel].filter(Boolean).join(" · "),
        rows: [],
        children: [],
      };
      nodes.set(id, node);
    }
    node.rows.push(row);

    const parentId = row.item.staffDepartmentPositionAmo145IdReportTo;
    if (parentId == null) continue;
    const known = parentOf.get(id);
    if (known === undefined) {
      parentOf.set(id, parentId);
      parentNames.set(parentId, row.reportsTo);
    } else if (known !== parentId) {
      conflicts.add(node.title);
    }
  }

  // Managers that no mapping holds still need a box, or their team would lose its line
  for (const [parentId, title] of parentNames) {
    if (!nodes.has(parentId)) {
      nodes.set(parentId, { key: `amo-${parentId}`, title, subtitle: "", rows: [], children: [], isUnmapped: true });
    }
  }

  // Cut each loop at one position, so every position stays reachable from a root
  for (const [id, node] of nodes) {
    const seen = new Set<number>();
    let current = parentOf.get(id);
    while (current !== undefined && current !== id && !seen.has(current)) {
      seen.add(current);
      current = parentOf.get(current);
    }
    if (current === id) {
      parentOf.delete(id);
      loops.push(node.title);
    }
  }

  const roots: OrgChartNode[] = [];
  for (const [id, node] of nodes) {
    const parentId = parentOf.get(id);
    (parentId === undefined ? roots : nodes.get(parentId)!.children).push(node);
  }
  return { roots, unplaced, conflicts: [...conflicts], loops };
}

/** Keys of every node that holds mappings, i.e. that can be opened */
export function expandableKeys(nodes: OrgChartNode[]): string[] {
  return nodes.flatMap((n) => [...(n.rows.length ? [n.key] : []), ...expandableKeys(n.children)]);
}
