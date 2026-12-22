import { mappingRefName, type MappingRef, type PositionMappingOption } from "./staff-department-mapping";

// ──────────────────────────────────────────────────────────────
// Organisation fields of a Department Mapping, picked one by one.
// A staff record stores only the mapping id, so these fields are a way to
// find the mapping: each choice narrows the mappings that still fit, and
// one remaining mapping becomes the staff member's position.
// ──────────────────────────────────────────────────────────────

export const POSITION_MAPPING_FIELDS = ["unit", "division", "department", "jobTitle", "positionDisplay"] as const;

export type PositionMappingField = (typeof POSITION_MAPPING_FIELDS)[number];

/** Chosen value per field; "" means not chosen. */
export type PositionMappingSelection = Record<PositionMappingField, string>;

export const POSITION_MAPPING_FIELD_LABELS: Record<PositionMappingField, string> = {
  unit: "Unit",
  division: "Division",
  department: "Department",
  jobTitle: "Job Title",
  positionDisplay: "Position Display",
};

export const EMPTY_POSITION_MAPPING_SELECTION: PositionMappingSelection = {
  unit: "",
  division: "",
  department: "",
  jobTitle: "",
  positionDisplay: "",
};

export interface PositionMappingFieldOption {
  value: string;
  label: string;
}

const refValue = (id: number | null | undefined): string => (id && id > 0 ? String(id) : "");

const refLabel = (ref: MappingRef | null | undefined, id: number | null | undefined): string =>
  mappingRefName(ref) || (id ? `ID ${id}` : "");

const normalizeText = (text: string): string => text.trim().replace(/\s+/g, " ").toLowerCase();

/** The value and label a mapping has for one field; value "" when the mapping does not set it. */
export function positionMappingFieldOf(
  option: PositionMappingOption,
  field: PositionMappingField
): PositionMappingFieldOption {
  const m = option.mapping;
  switch (field) {
    case "unit":
      return { value: refValue(m.staffUnitId), label: refLabel(m.staffUnitObj, m.staffUnitId) };
    case "division":
      return { value: refValue(m.staffDivisionId), label: refLabel(m.staffDivisionObj, m.staffDivisionId) };
    case "department":
      return { value: refValue(m.staffDepartmentId), label: refLabel(m.staffDepartmentObj, m.staffDepartmentId) };
    case "jobTitle":
      return { value: refValue(m.staffJobTitleId), label: refLabel(m.staffJobTitleObj, m.staffJobTitleId) };
    case "positionDisplay": {
      const label = option.positionName.trim();
      return { value: normalizeText(label), label };
    }
  }
}

/** The fields a mapping sets, ready to fill the form. */
export function selectionFromPositionMapping(option: PositionMappingOption | null | undefined): PositionMappingSelection {
  if (!option) return { ...EMPTY_POSITION_MAPPING_SELECTION };
  const selection = { ...EMPTY_POSITION_MAPPING_SELECTION };
  for (const field of POSITION_MAPPING_FIELDS) selection[field] = positionMappingFieldOf(option, field).value;
  return selection;
}

export const hasPositionMappingSelection = (selection: PositionMappingSelection): boolean =>
  POSITION_MAPPING_FIELDS.some((field) => selection[field] !== "");

function fits(option: PositionMappingOption, selection: PositionMappingSelection, skip?: PositionMappingField): boolean {
  return POSITION_MAPPING_FIELDS.every(
    (field) => field === skip || !selection[field] || positionMappingFieldOf(option, field).value === selection[field]
  );
}

/** Mappings that agree with every chosen field. */
export function matchPositionMappings(
  options: PositionMappingOption[],
  selection: PositionMappingSelection
): PositionMappingOption[] {
  if (!hasPositionMappingSelection(selection)) return [];
  return options.filter((option) => fits(option, selection));
}

/**
 * Choices for one field: the values of mappings that agree with the other chosen
 * fields, sorted by label. The current value stays listed even when nothing fits,
 * so the select never shows a blank for a value that is set.
 */
export function positionMappingFieldOptions(
  options: PositionMappingOption[],
  selection: PositionMappingSelection,
  field: PositionMappingField
): PositionMappingFieldOption[] {
  const byValue = new Map<string, string>();
  for (const option of options) {
    if (!fits(option, selection, field)) continue;
    const { value, label } = positionMappingFieldOf(option, field);
    if (value && !byValue.has(value)) byValue.set(value, label);
  }
  const current = selection[field];
  if (current && !byValue.has(current)) {
    const known = options.map((o) => positionMappingFieldOf(o, field)).find((f) => f.value === current);
    byValue.set(current, known?.label || current);
  }
  return [...byValue]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Which mapping the chosen fields point at: the current one while it still fits,
 * otherwise the only mapping that fits, otherwise none.
 */
export function resolvePositionMapping(
  options: PositionMappingOption[],
  selection: PositionMappingSelection,
  currentId: number | null
): PositionMappingOption | null {
  const matches = matchPositionMappings(options, selection);
  return matches.find((option) => option.id === currentId) ?? (matches.length === 1 ? matches[0] : null);
}

/** The organisation fields whose choices come from their own master. */
export type MasterPositionMappingField = Exclude<PositionMappingField, "positionDisplay">;

/**
 * Choices for an organisation field from its master (Unit, Division, Department, Job Title),
 * deleted rows left out and sorted by label. The current value stays listed with the name
 * the mappings give it, even when its master row is gone.
 */
export function masterFieldOptions(
  rows: { id: number; code?: string | null; name?: string | null; isdelete?: boolean | null }[] | null | undefined,
  selection: PositionMappingSelection,
  options: PositionMappingOption[],
  field: MasterPositionMappingField
): PositionMappingFieldOption[] {
  const list = (rows ?? [])
    .filter((row) => !row.isdelete)
    .map((row) => ({ value: String(row.id), label: row.name?.trim() || row.code?.trim() || `ID ${row.id}` }));
  const current = selection[field];
  if (current && !list.some((o) => o.value === current)) {
    const known = options.map((o) => positionMappingFieldOf(o, field)).find((f) => f.value === current);
    list.push({ value: current, label: known?.label || `ID ${current}` });
  }
  return list.sort((a, b) => a.label.localeCompare(b.label));
}
