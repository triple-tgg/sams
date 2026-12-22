import axiosConfig from "@/lib/axios.config";

// ──────────────────────────────────────────────────────────────
// Staff department mapping: links a Position ID to its unit, department,
// position and level, plus the matching AMO145 structure when it applies.
//   GET  /staffs/department-mappings/listdata · GET /byid/{id}
//   POST /staffs/department-mappings/upsert   · POST /delete (soft delete)
// ──────────────────────────────────────────────────────────────

const BASE = "/staffs/department-mappings";

/** The joined master row the API returns next to each id */
export interface MappingRef {
  id: number;
  code: string | null;
  name: string | null;
}

/** Ids that can be linked. All are optional in the API. */
export interface StaffDepartmentMappingIds {
  staffUnitId: number | null;
  /** Division between Unit and Department (Unit › Division › Department). */
  staffDivisionId: number | null;
  staffDepartmentId: number | null;
  staffDepartmentPositionId: number | null;
  staffDepartmentPositionLevelId: number | null;
  /** Display name of the position on documents and cards; can differ from the Position. */
  staffJobTitleId: number | null;
  staffDepartmentAmo145Id: number | null;
  staffDepartmentPositionAmo145Id: number | null;
  staffDepartmentPositionLevelAmo145Id: number | null;
  /** AMO145 position that this one reports to */
  staffDepartmentPositionAmo145IdReportTo: number | null;
}

export interface StaffDepartmentMapping extends StaffDepartmentMappingIds {
  id: number;
  positionId: string | null;
  /** Position name shown for this Position ID. Defaults to Job Title + Position Level. */
  displayPosition?: string | null;
  isAmo145: boolean;
  isdelete?: boolean | null;
  createddate?: string | null;
  createdby?: string | null;
  updateddate?: string | null;
  updatedby?: string | null;
  staffUnitObj?: MappingRef | null;
  staffDepartmentObj?: MappingRef | null;
  staffDepartmentPositionObj?: MappingRef | null;
  staffDepartmentPositionLevelObj?: MappingRef | null;
  staffDepartmentAmo145Obj?: MappingRef | null;
  staffDepartmentPositionAmo145Obj?: MappingRef | null;
  staffDepartmentPositionLevelAmo145Obj?: MappingRef | null;
  staffDepartmentPositionAmo145IdReportToObj?: MappingRef | null;
  staffDivisionObj?: MappingRef | null;
  staffJobTitleObj?: MappingRef | null;
}

export interface StaffDepartmentMappingUpsertRequest extends StaffDepartmentMappingIds {
  id: number; // 0 = add, existing id = update
  positionId: string;
  displayPosition: string | null;
  isAmo145: boolean;
}

export interface StaffDepartmentMappingListResponse {
  message: string;
  responseData: StaffDepartmentMapping[] | null;
  error: string;
}

export interface StaffDepartmentMappingResponse {
  message: string;
  responseData: StaffDepartmentMapping | null;
  error: string;
}

export type StaffDepartmentMappingFormValues = Omit<StaffDepartmentMappingUpsertRequest, "id">;

/** Default Position Display: "<Job Title> <Position Level>", either part may be missing. */
export function defaultDisplayPosition(jobTitle?: string | null, level?: string | null): string {
  return [jobTitle, level]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
}

/** Build the upsert body. The AMO145 links are cleared when AMO145 is off. */
export function toMappingUpsertRequest(
  id: number,
  values: StaffDepartmentMappingFormValues
): StaffDepartmentMappingUpsertRequest {
  const amo = values.isAmo145;
  return {
    id,
    positionId: values.positionId.trim(),
    displayPosition: values.displayPosition?.trim() || null,
    staffUnitId: values.staffUnitId,
    staffDivisionId: values.staffDivisionId,
    staffDepartmentId: values.staffDepartmentId,
    staffDepartmentPositionId: values.staffDepartmentPositionId,
    staffDepartmentPositionLevelId: values.staffDepartmentPositionLevelId,
    staffJobTitleId: values.staffJobTitleId,
    isAmo145: amo,
    staffDepartmentAmo145Id: amo ? values.staffDepartmentAmo145Id : null,
    staffDepartmentPositionAmo145Id: amo ? values.staffDepartmentPositionAmo145Id : null,
    staffDepartmentPositionLevelAmo145Id: amo ? values.staffDepartmentPositionLevelAmo145Id : null,
    staffDepartmentPositionAmo145IdReportTo: amo ? values.staffDepartmentPositionAmo145IdReportTo : null,
  };
}

// ── Picking a mapping as a staff member's position ──

/** A mapping offered as a position, labelled as the Excel template writes it */
export interface PositionMappingOption {
  id: number;
  /** e.g. "POS-001" */
  positionId: string;
  positionName: string;
  /** "POS-001 | Chief Technical Officer | C-Level" */
  label: string;
  mapping: StaffDepartmentMapping;
}

/** The organisation ids a staff record stores, as the given mapping sets them (all null without one). */
export interface StaffOrgIds {
  /** Unit (staffUnits master). */
  underCLevelId: number | null;
  staffDivisionId: number | null;
  staffDepartmentId: number | null;
  staffDepartmentPositionId: number | null;
  staffDepartmentPositionLevelId: number | null;
  /** Job Title (staffJobTitles master). */
  staffJobTitleId: number | null;
}

export function mappingOrgIds(mapping: StaffDepartmentMapping | null | undefined): StaffOrgIds {
  return {
    underCLevelId: mapping?.staffUnitId || null,
    staffDivisionId: mapping?.staffDivisionId || null,
    staffDepartmentId: mapping?.staffDepartmentId || null,
    staffDepartmentPositionId: mapping?.staffDepartmentPositionId || null,
    staffDepartmentPositionLevelId: mapping?.staffDepartmentPositionLevelId || null,
    staffJobTitleId: mapping?.staffJobTitleId || null,
  };
}

export const mappingRefName = (ref?: MappingRef | null): string => ref?.name?.trim() || ref?.code?.trim() || "";

/**
 * Position Display without the department that many rows end with, e.g.
 * "Duty Engineer - Senior Specialist (Maintenance)" → "Duty Engineer - Senior Specialist".
 * The "(…)" is removed only when it is the mapping's own Department, so other brackets stay.
 */
export function positionDisplayName(option: Pick<PositionMappingOption, "positionName" | "mapping"> | null | undefined): string {
  const display = option?.positionName?.trim() ?? "";
  const department = mappingRefName(option?.mapping.staffDepartmentObj).toLowerCase();
  const match = display.match(/^(.*\S)\s*\(([^()]*)\)$/);
  return match && department && match[2].trim().toLowerCase() === department ? match[1] : display;
}

export function toPositionMappingOptions(rows?: StaffDepartmentMapping[] | null): PositionMappingOption[] {
  return (rows ?? [])
    .filter((m) => m.isdelete !== true)
    .map((mapping) => {
      const positionId = mapping.positionId?.trim() ?? "";
      const positionName =
        mapping.displayPosition?.trim() || mappingRefName(mapping.staffDepartmentPositionObj);
      const level = mappingRefName(mapping.staffDepartmentPositionLevelObj);
      return {
        id: mapping.id,
        positionId,
        positionName,
        label: [positionId, positionName, level].filter(Boolean).join(" | ") || `ID ${mapping.id}`,
        mapping,
      };
    });
}

/**
 * Find the mapping a spreadsheet cell means: the template's label, a Position ID, or a position name.
 * A name shared by several mappings (e.g. the same title at two levels) returns null, because guessing
 * would put the person in the wrong place.
 */
export function findPositionMapping(
  text: string | null | undefined,
  options: PositionMappingOption[]
): PositionMappingOption | null {
  // Empty parts are dropped: the template writes "POS-080 |  | " when the position is not set
  const clean = (v: string) =>
    v.split("|").map((part) => part.trim().replace(/\s+/g, " ").toLowerCase()).filter(Boolean).join("|");
  const wanted = clean(text ?? "");
  if (!wanted) return null;

  const exact = options.find((o) => clean(o.label) === wanted || (o.positionId && clean(o.positionId) === wanted));
  if (exact) return exact;
  const byName = options.filter((o) => o.positionName && clean(o.positionName) === wanted);
  return byName.length === 1 ? byName[0] : null;
}

const errorMessage = (error: any, fallback: string): string =>
  error?.response?.data?.error || error?.response?.data?.message || error?.message || fallback;

export const getStaffDepartmentMappings = async (): Promise<StaffDepartmentMappingListResponse> => {
  try {
    const res = await axiosConfig.get(`${BASE}/listdata`);
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to load department mappings"));
  }
};

export const getStaffDepartmentMappingById = async (id: number): Promise<StaffDepartmentMappingResponse> => {
  try {
    const res = await axiosConfig.get(`${BASE}/byid/${id}`);
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to load department mapping"));
  }
};

export const upsertStaffDepartmentMapping = async (
  data: StaffDepartmentMappingUpsertRequest
): Promise<StaffDepartmentMappingResponse> => {
  try {
    const res = await axiosConfig.post(`${BASE}/upsert`, data);
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to save department mapping"));
  }
};

export const deleteStaffDepartmentMapping = async (id: number): Promise<StaffDepartmentMappingResponse> => {
  try {
    const res = await axiosConfig.post(`${BASE}/delete`, { id });
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to delete department mapping"));
  }
};
