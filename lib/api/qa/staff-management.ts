import type { StaffDepartmentAmo145, StaffDepartmentPositionAmo145 } from "@/lib/api/master/organization-amo145";
import {
    mappingRefName,
    type StaffDepartmentMapping,
} from "@/lib/api/master/staff-department-mapping";
import type { StaffTitle } from "@/lib/api/master/staff-titles";
import axiosConfig from "@/lib/axios.config";
import { employmentStatusApi } from "@/lib/api/master/code-name-master";

// ── Nested Object Interfaces ──

export interface StaffTypeObj {
    id: number;
    code: string;
    name: string;
    description: string;
    isdelete: boolean;
    createddate: string;
    createdby: string;
    updateddate: string;
    updatedby: string;
}

export interface PositionObj {
    id: number;
    code: string;
    name: string;
    description: string | null;
    staffDepartmentId: number;
    isdelete: boolean;
    createddate: string;
    createdby: string | null;
    updateddate: string | null;
    updatedby: string | null;
}

export interface DepartmentObj {
    id: number;
    code: string;
    name: string;
    description: string | null;
    isdelete: boolean;
    createddate: string;
    createdby: string | null;
    updateddate: string | null;
    updatedby: string | null;
}

// ── Staff Management Item ──

export interface QAStaffItem {
    id: number;
    code: string;
    /** @deprecated No longer returned; use titleObj (see staffTitleText). */
    title?: string;
    titleId?: number | null;
    titleObj?: StaffTitle | null;
    name: string;
    fullNameEn: string | null;
    dateOfBirth: string | null;
    placeOfBirth: string | null;
    nationality: string | null;
    idCardNo: string | null;
    /** Passport number, kept apart from the Thai ID card number. */
    passportNumber?: string | null;
    /** Passport expiry, ISO date-time (e.g. "2030-05-01T00:00:00"). */
    passportExpirationDate?: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    /** Address in English (address is the Thai one). */
    addressEn?: string | null;
    employeeId: string | null;
    startDate: string | null;
    endWorkingDate: string | null;
    positionObj: PositionObj | null;
    departmentObj: DepartmentObj | null;
    staffstypeObj: StaffTypeObj | null;
    /** Department Mapping row (Position ID); positionObj, departmentObj and the AMO 145 objects come from it. */
    staffDepartmentMappingId?: number | null;
    staffDepartmentPositionAmo145Obj?: StaffDepartmentPositionAmo145 | null;
    staffDepartmentAmo145Obj?: StaffDepartmentAmo145 | null;
    staffNationalTypeId?: number | null;
    staffCareerTrackId?: number | null;
    staffJobGradeId?: number | null;
    /**
     * The staff member's own organisation, stored apart from the Department Mapping (back in the
     * API since 2026-12-22). underCLevelId is the Unit (staffUnits master); staffJobTitleId the Job Title.
     */
    underCLevelId?: number | null;
    staffDivisionId?: number | null;
    staffDepartmentId?: number | null;
    staffDepartmentPositionId?: number | null;
    staffDepartmentPositionLevelId?: number | null;
    staffJobTitleId?: number | null;
    staffEmploymentStatusId?: number | null;
    /** Employment Status name (e.g. "Active Quota", "Resign"), returned by the list since 2026-12-22. */
    employmentStatus?: string | null;
    /** True when a login account is linked to this staff member. */
    isUser?: boolean;
    /** Linked login account id (null when no account). */
    userId?: number | null;
    stationId?: number | null;
    stationObj?: StaffStationObj | null;
    jobTitle: string | null;
    profileImagePath: string | null;
    isActive: boolean;
    educations: StaffEducation[] | null;
    workExperiences: StaffWorkExperience[] | null;
    staffDocumentList: StaffDocumentItem[];
    staffAircraftLicenseList: StaffAircraftLicenseItem[];
    staffAmelLicenseList: StaffAmelLicenseItem[];
    staffStationTransferList?: StaffStationTransferItem[];
    createddate: string;
    createdby: string;
    updateddate: string;
    updatedby: string;
}

/** True when the staff member's position is part of AMO 145 (Part-145). */
export const isAmo145Staff = (
    staff?: Pick<QAStaffItem, "staffDepartmentPositionAmo145Obj" | "staffDepartmentAmo145Obj"> | null
): boolean => !!(staff?.staffDepartmentPositionAmo145Obj || staff?.staffDepartmentAmo145Obj);

/**
 * Position shown for a staff member: the Department Mapping's Position Display first (mappings no
 * longer carry a master Position), then the staff's positionObj, then the free-text job title.
 * The mapping is used only when it is the staff member's own mapping.
 */
export function staffPositionName(
    staff: Pick<QAStaffItem, "staffDepartmentMappingId" | "positionObj" | "jobTitle">,
    mapping?: Pick<StaffDepartmentMapping, "id" | "displayPosition"> | null
): string {
    const display = mapping && mapping.id === staff.staffDepartmentMappingId ? mapping.displayPosition?.trim() : "";
    return display || staff.positionObj?.name?.trim() || staff.jobTitle?.trim() || "";
}

export interface StaffAmo145Info {
    /** null = not known yet: the mapping is still loading or could not be loaded */
    isAmo145: boolean | null;
    department: string;
    position: string;
}

/**
 * AMO 145 details of a staff member. GET byid sends null AMO 145 objects even when the Department
 * Mapping has them (listdata sends them), so the mapping row is used when they are missing.
 */
export function resolveStaffAmo145(
    staff: Pick<StaffByIdData, "staffDepartmentMappingId" | "staffDepartmentPositionAmo145Obj" | "staffDepartmentAmo145Obj"> | null | undefined,
    mapping?: StaffDepartmentMapping | null
): StaffAmo145Info {
    if (isAmo145Staff(staff)) {
        return {
            isAmo145: true,
            department: staff?.staffDepartmentAmo145Obj?.name ?? "",
            position: staff?.staffDepartmentPositionAmo145Obj?.name ?? "",
        };
    }
    if (!staff?.staffDepartmentMappingId) return { isAmo145: false, department: "", position: "" };
    if (mapping?.id !== staff.staffDepartmentMappingId) return { isAmo145: null, department: "", position: "" };
    if (!mapping.isAmo145) return { isAmo145: false, department: "", position: "" };
    return {
        isAmo145: true,
        department: mappingRefName(mapping.staffDepartmentAmo145Obj),
        position: mappingRefName(mapping.staffDepartmentPositionAmo145Obj),
    };
}

// ── Request / Response ──

export interface QAStaffListRequest {
    /** Free-text search (name / employee id etc.) */
    keyword?: string;
    name: string;
    employeeId: string;
    /** Position filter (0 = all). Sent as `staffDepartmentPositionId`. */
    staffDepartmentPositionId?: number;
    /** @deprecated use `staffDepartmentPositionId` — mapped automatically */
    positionId?: number;
    /** Department Mapping row filter; sent only when set. */
    staffDepartmentMappingId?: number;
    departmentId: number;
    /** Station filter (0 = all). */
    stationId?: number;
    /**
     * Staff type filter. The API takes an array (e.g. [1, 2, 7]); a single id is wrapped,
     * and 0 / empty means all types (sent as []).
     */
    staffstypeId: number | number[];
    /**
     * Employment Status ids to list (empty / undefined = every status). Sent as `lsEmploymentStatusId`.
     * Wins over `isActive`.
     */
    lsEmploymentStatusId?: number[];
    /**
     * Shortcut for callers that want active (true) or resigned (false) staff only; undefined = all.
     * The API has no such flag any more: it is turned into `lsEmploymentStatusId` from the
     * Employment Status master (its `isActive` flag; Resign and Blacklist until the flag exists).
     */
    isActive?: boolean;
    /** AMO 145 position filter (empty / undefined = all). */
    staffDepartmentPositionAmo145IdList?: number[];
    sortBy: string;
    sortDirection: string;
    page: number;
    perPage: number;
}

export interface QAStaffListResponse {
    message: string;
    responseData: QAStaffItem[];
    page: number;
    perPage: number;
    total: number;
    totalAll: number;
    error: string;
}

// ── API Function ──

/**
 * Employment Statuses that make a staff member inactive while the master has no `isActive` flag:
 * Resign (6) and Blacklist (7), confirmed 2026-12-22. Matched by id or code.
 */
export const DEFAULT_INACTIVE_EMPLOYMENT_STATUSES: { id: number; code: string }[] = [
    { id: 6, code: "resign" },
    { id: 7, code: "blacklist" },
];

export interface EmploymentStatusRow {
    id: number;
    code?: string | null;
    name?: string | null;
    isdelete?: boolean | null;
    /** Whether staff with this status count as active. Read when the master sends it. */
    isActive?: boolean | null;
}

/** Whether staff with this status count as active: the master's flag, else not one of the default inactive statuses. */
export function isActiveEmploymentStatus(status: EmploymentStatusRow): boolean {
    if (typeof status.isActive === "boolean") return status.isActive;
    const texts = [status.code, status.name].map((text) => text?.trim().toLowerCase());
    return !DEFAULT_INACTIVE_EMPLOYMENT_STATUSES.some(
        (inactive) => inactive.id === status.id || texts.includes(inactive.code)
    );
}

export interface EmploymentStatusIdsByActivity {
    active: number[];
    inactive: number[];
}

/** Split the Employment Status master into the ids that count as active and inactive (deleted rows left out). */
export function splitEmploymentStatusIds(statuses: EmploymentStatusRow[]): EmploymentStatusIdsByActivity {
    const active: number[] = [];
    const inactive: number[] = [];
    for (const status of statuses) {
        if (status.isdelete) continue;
        (isActiveEmploymentStatus(status) ? active : inactive).push(status.id);
    }
    return { active, inactive };
}

let employmentStatusIdsRequest: Promise<EmploymentStatusIdsByActivity> | null = null;

/** Active / inactive Employment Status ids, loaded once per page load. */
export function getEmploymentStatusIdsByActivity(): Promise<EmploymentStatusIdsByActivity> {
    employmentStatusIdsRequest ??= employmentStatusApi
        .getList()
        .then((res) => splitEmploymentStatusIds(res?.responseData ?? []))
        .catch((error) => {
            employmentStatusIdsRequest = null; // try again next time
            throw error;
        });
    return employmentStatusIdsRequest;
}

/** The lsEmploymentStatusId to send: the explicit list, else the ids `isActive` stands for, else [] (all). */
async function toEmploymentStatusIds(params: Pick<QAStaffListRequest, "lsEmploymentStatusId" | "isActive">): Promise<number[]> {
    const explicit = (params.lsEmploymentStatusId ?? []).filter((id) => id > 0);
    if (explicit.length || params.isActive === undefined) return explicit;
    const ids = await getEmploymentStatusIdsByActivity();
    return params.isActive ? ids.active : ids.inactive;
}

/** Normalize the staff type filter to the array the API expects (0 / empty = all → []). */
const toStaffTypeIds = (value: number | number[] | undefined): number[] =>
    (Array.isArray(value) ? value : [value ?? 0]).map(Number).filter((id) => Number.isFinite(id) && id > 0);

/**
 * Get QA staff management list data
 * POST /master/staff-management/listdata
 * Body: { keyword, name, employeeId, staffDepartmentPositionId, staffDepartmentPositionAmo145IdList: number[],
 *         departmentId, stationId,
 *         staffstypeId: number[], lsEmploymentStatusId: number[], sortBy, sortDirection, page, perPage }
 */
export const getQAStaffList = async (
    params: QAStaffListRequest
): Promise<QAStaffListResponse> => {
    try {
        const body = {
            keyword: params.keyword ?? "",
            name: params.name ?? "",
            employeeId: params.employeeId ?? "",
            staffDepartmentPositionId: params.staffDepartmentPositionId || params.positionId || 0,
            ...(params.staffDepartmentMappingId ? { staffDepartmentMappingId: params.staffDepartmentMappingId } : {}),
            staffDepartmentPositionAmo145IdList: (params.staffDepartmentPositionAmo145IdList ?? []).filter((id) => id > 0),
            departmentId: params.departmentId ?? 0,
            stationId: params.stationId && params.stationId > 0 ? params.stationId : 0,
            staffstypeId: toStaffTypeIds(params.staffstypeId),
            lsEmploymentStatusId: await toEmploymentStatusIds(params),
            sortBy: params.sortBy ?? "",
            sortDirection: params.sortDirection ?? "",
            page: params.page,
            perPage: params.perPage,
        };
        const res = await axiosConfig.post("/master/staff-management/listdata", body);
        return res.data as QAStaffListResponse;
    } catch (error: any) {
        console.error("Error fetching QA staff list:", error);
        throw new Error(
            error.response?.data?.error || error.response?.data?.message || "Failed to fetch staff list"
        );
    }
};

// ── Upsert (Create/Update) Staff ──

/** "2017 – 2021", "2021", "2017 – Present" or "" — years of 0 / null are treated as unknown. */
export const formatEducationYears = (startYear?: number | null, endYear?: number | null): string => {
    const start = startYear && startYear > 0 ? String(startYear) : "";
    const end = endYear && endYear > 0 ? String(endYear) : "";
    if (start && end) return start === end ? end : `${start} – ${end}`;
    return start ? `${start} – Present` : end;
};

export interface UpsertEducation {
    id: number;
    degree: string;
    institution: string;
    fieldOfStudy: string;
    /** 0 when unknown. */
    startYear: number;
    /** 0 when unknown. */
    endYear: number;
}

export interface UpsertWorkExperience {
    id: number;
    jobTitle: string;
    company: string;
    periodFrom: string;
    periodTo: string;
    description: string;
}

export interface UpsertStaffDocument {
    id: number;
    fileName: string;
    filePath: string;
    staffDocumentStatusId: number;
    staffDocumentTypeId: number;
}

export interface UpsertAircraftLicense {
    id: number;
    aircraftEngineId: number;
    /** Licence type id from /master/staffAircraftLicensTypes (1 AMEL, 2 CERTIFICATE on staging); backend spells it "Licens". Sent back unchanged when the staff record has one. */
    staffAircraftLicensTypeId?: number | null;
    isDelete: boolean;
}

export interface UpsertStationTransfer {
    id: number;
    stationId: number;
    isDelete: boolean;
}

export interface UpsertAmelLicense {
    id: number;
    licenseNumber: string;
    categoryId: number;
    issuedDate: string;
    expiryDate: string;
    limitations?: string;
    aircraftRatings?: string;
    attachmentFilePath: string;
    attachmentFileName: string;
}

export interface UpsertStaffRequest {
    staffId: number; // 0 for new, existing id for update
    /** Name title master id (titleObj.id); 0 when not set. */
    titleId: number;
    fullNameTh: string;
    fullNameEn: string;
    dateOfBirth: string;
    placeOfBirth: string;
    nationality: string;
    idCardNo: string;
    passportNumber: string;
    /** YYYY-MM-DD, or null when not set. */
    passportExpirationDate: string | null;
    phone: string;
    email: string;
    address: string;
    addressEn: string;
    employeeId: string;
    startDate: string;
    endWorkingDate: string | null;
    /** Department Mapping row: sets position, department, level and AMO 145 in one go. Null when not set. */
    staffDepartmentMappingId: number | null;
    staffNationalTypeId: number | null;
    staffCareerTrackId: number | null;
    staffJobGradeId: number | null;
    /**
     * The staff member's own organisation, stored apart from the Department Mapping (back in the
     * API since 2026-12-22). underCLevelId is the Unit (staffUnits master); staffJobTitleId the Job Title.
     */
    underCLevelId?: number | null;
    staffDivisionId?: number | null;
    staffDepartmentId?: number | null;
    staffDepartmentPositionId?: number | null;
    staffDepartmentPositionLevelId?: number | null;
    staffJobTitleId?: number | null;
    staffEmploymentStatusId: number | null;
    stationId: number | null;
    staffstypeid: number;
    jobTitle: string;
    profileImagePath: string;
    educations: UpsertEducation[];
    workExperiences: UpsertWorkExperience[];
    staffDocumentList: UpsertStaffDocument[];
    staffAircraftLicenseList: UpsertAircraftLicense[];
    staffAmelLicenseList: UpsertAmelLicense[];
    staffStationTransferList: UpsertStationTransfer[];
}

export interface UpsertStaffResponse {
    message: string;
    responseData: string[] | null;
    error: string;
}

/**
 * Staff id from an upsert response. `responseData` is a list of strings; the first one is read as the id
 * when it is numeric. The older `[{ staffId }]` shape is accepted too. Null when no id can be read.
 */
export const upsertedStaffId = (res: { responseData?: unknown } | null | undefined): number | null => {
    const first = Array.isArray(res?.responseData) ? res.responseData[0] : undefined;
    const raw = first && typeof first === "object" ? (first as { staffId?: unknown }).staffId : first;
    const id = Number(typeof raw === "string" ? raw.trim() : raw);
    return Number.isInteger(id) && id > 0 ? id : null;
};

/**
 * Create or update a staff member
 * POST /master/staff-management/upsert
 */
export const upsertStaff = async (
    data: UpsertStaffRequest
): Promise<UpsertStaffResponse> => {
    try {
        const res = await axiosConfig.post("/master/staff-management/upsert", data);
        return res.data as UpsertStaffResponse;
    } catch (error: any) {
        console.error("Error upserting staff:", error);
        throw new Error(
            error.response?.data?.error || error.response?.data?.message || "Failed to save staff"
        );
    }
};

export interface DeleteStaffRequest {
    id: number;
    userName: string;
}

export interface DeleteStaffResponse {
    message: string;
    responseData: unknown;
    error: string;
}

/**
 * Delete a staff member
 * POST /master/staff-management/delete
 */
export const deleteStaff = async (data: DeleteStaffRequest): Promise<DeleteStaffResponse> => {
    try {
        const res = await axiosConfig.post("/master/staff-management/delete", data);
        return res.data as DeleteStaffResponse;
    } catch (error: any) {
        console.error("Error deleting staff:", error);
        throw new Error(
            error.response?.data?.error || error.response?.data?.message || "Failed to delete staff"
        );
    }
};

// ── Upload File ──

export interface UploadFileRequest {
    FileBase64: string;
    FileType: string;
    ExtensionFile: string;
    FileName: string;
}

export interface UploadFileResponseItem {
    filePath: string;
    fileName: string;
    fileType: string;
}

export interface UploadFileResponse {
    message: string;
    responseData: UploadFileResponseItem[];
    error: string | null;
}

/**
 * Upload a staff profile file
 * POST /master/staff-management/uploadfile
 */
export const uploadStaffFile = async (
    data: UploadFileRequest
): Promise<UploadFileResponse> => {
    try {
        const res = await axiosConfig.post("/master/staff-management/uploadfile", data);
        return res.data as UploadFileResponse;
    } catch (error: any) {
        console.error("Error uploading file:", error);
        throw new Error(
            error.response?.data?.error || error.response?.data?.message || "Failed to upload file"
        );
    }
};

// ── Get Staff By ID ──

export interface StaffEducation {
    id: number;
    staffId: number;
    degree: string;
    institution: string;
    fieldOfStudy: string;
    /** Records saved before start/end were split only have endYear. */
    startYear: number | null;
    endYear: number | null;
    isdelete: boolean;
    createddate: string;
    createdby: string;
    updateddate: string;
    updatedby: string;
}

export interface StaffWorkExperience {
    id: number;
    staffId: number;
    jobTitle: string;
    company: string;
    periodFrom: string | null;
    periodTo: string | null;
    description: string;
    isdelete: boolean;
    createddate: string;
    createdby: string;
    updateddate: string;
    updatedby: string;
}

export interface StaffDocumentStatusObj {
    id: number;
    code: string;
    name: string;
    description: string | null;
    isdelete: boolean;
    createddate: string;
    createdby: string | null;
    updateddate: string | null;
    updatedby: string | null;
}

export interface StaffDocumentTypeObj {
    id: number;
    code: string;
    name: string;
    description: string | null;
    isdelete: boolean;
    createddate: string;
    createdby: string | null;
    updateddate: string | null;
    updatedby: string | null;
}

export interface StaffDocumentItem {
    id: number;
    staffId: number;
    staffDocumentTypeId: number | null;
    fileName: string;
    filePath: string;
    uploadDate: string;
    staffDocumentStatusId: number | null;
    approvedBy: string | null;
    approvedDate: string | null;
    rejectedReason: string | null;
    isdelete: boolean;
    createddate: string;
    createdby: string;
    updateddate: string;
    updatedby: string;
    staffDocumentStatusObj: StaffDocumentStatusObj | null;
    staffDocumentTypeObj: StaffDocumentTypeObj | null;
}

export interface AircraftEngineObj {
    id: number;
    familyCode: string;
    series: string | null;
    engineCode: string;
    similarTechnology: string | null;
    validFrom: string | null;
    validTo: string | null;
    updatedBy: string | null;
    updatedAtUtc: string | null;
}

export interface StaffAircraftLicenseItem {
    id: number;
    staffId: number;
    aircraftEngineId: number;
    /** Licence type id from /master/staffAircraftLicensTypes (AMEL, CERTIFICATE); backend spells it "Licens". */
    staffAircraftLicensTypeId?: number | null;
    aircraftEngineObj: AircraftEngineObj | null;
    isdelete: boolean;
    createddate: string;
    createdby: string;
    updateddate: string;
    updatedby: string;
}

export interface StaffAmelLicenseItem {
    id: number;
    staffId: number;
    licenseNumber: string;
    categoryId: number;
    issuedDate: string;
    expiryDate: string;
    limitations: string;
    aircraftRatings: string;
    attachmentFilePath: string;
    attachmentFileName: string;
    isdelete: boolean;
    createddate: string;
    createdby: string;
    updateddate: string;
    updatedby: string;
}

export interface StaffStationObj {
    id: number;
    code: string;
    name: string;
    description: string | null;
    isdelete: boolean;
    createddate: string;
    createdby: string | null;
    updateddate: string | null;
    updatedby: string | null;
}

/** Only id/stationId/isdelete are confirmed (from the upsert body); the byid sample list was empty. */
export interface StaffStationTransferItem {
    id: number;
    staffId: number;
    stationId: number;
    isdelete: boolean;
    createddate: string;
    createdby: string;
    updateddate: string;
    updatedby: string;
    stationObj: StaffStationObj | null;
}

export interface StaffByIdData {
    id: number;
    code: string;
    /** Name title master id; display with staffTitleText(). */
    titleId: number | null;
    titleObj: StaffTitle | null;
    name: string;
    fullNameEn: string | null;
    dateOfBirth: string | null;
    placeOfBirth: string | null;
    nationality: string | null;
    idCardNo: string | null;
    /** Passport number, kept apart from the Thai ID card number. */
    passportNumber?: string | null;
    /** Passport expiry, ISO date-time (e.g. "2030-05-01T00:00:00"). */
    passportExpirationDate?: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    /** Address in English (address is the Thai one). */
    addressEn?: string | null;
    employeeId: string | null;
    /** True when a login account is linked to this staff member. */
    isUser?: boolean;
    /** Linked login account id (null when no account). */
    userId?: number | null;
    startDate: string | null;
    /** ISO date-time, e.g. "2026-08-06T00:00:00". */
    endWorkingDate: string | null;
    positionObj: PositionObj | null;
    /** Department Mapping row (Position ID); positionObj, departmentObj and the AMO 145 objects come from it. */
    staffDepartmentMappingId?: number | null;
    staffNationalTypeId?: number | null;
    staffCareerTrackId?: number | null;
    staffJobGradeId?: number | null;
    /**
     * The staff member's own organisation, stored apart from the Department Mapping (back in the
     * API since 2026-12-22). underCLevelId is the Unit (staffUnits master); staffJobTitleId the Job Title.
     */
    underCLevelId?: number | null;
    staffDivisionId?: number | null;
    staffDepartmentId?: number | null;
    staffDepartmentPositionId?: number | null;
    staffDepartmentPositionLevelId?: number | null;
    staffJobTitleId?: number | null;
    staffEmploymentStatusId?: number | null;
    /** Null when the position is not part of AMO 145. */
    staffDepartmentPositionAmo145Obj?: StaffDepartmentPositionAmo145 | null;
    staffDepartmentAmo145Obj?: StaffDepartmentAmo145 | null;
    departmentObj: DepartmentObj | null;
    staffstypeObj: StaffTypeObj | null;
    stationId: number | null;
    stationObj: StaffStationObj | null;
    jobTitle: string | null;
    profileImagePath: string | null;
    isActive: boolean;
    educations: StaffEducation[] | null;
    workExperiences: StaffWorkExperience[] | null;
    staffDocumentList: StaffDocumentItem[];
    staffAircraftLicenseList: StaffAircraftLicenseItem[];
    staffAmelLicenseList: StaffAmelLicenseItem[];
    staffStationTransferList: StaffStationTransferItem[];
    createddate: string;
    createdby: string;
    updateddate: string;
    updatedby: string;
}

export interface StaffByIdResponse {
    message: string;
    responseData: StaffByIdData;
    error: string;
}

/**
 * Build a complete staff upsert payload from the by-ID response. Staff upsert is
 * a full aggregate write, so callers changing one field must preserve every
 * nested collection instead of sending a partial object.
 */
export const buildStaffUpsertRequest = (
    data: StaffByIdData,
    overrides: Partial<UpsertStaffRequest> = {}
): UpsertStaffRequest => ({
    staffId: data.id,
    titleId: data.titleId || data.titleObj?.id || 0,
    fullNameTh: data.name || "",
    fullNameEn: data.fullNameEn || "",
    dateOfBirth: data.dateOfBirth || "",
    placeOfBirth: data.placeOfBirth || "",
    nationality: data.nationality || "",
    idCardNo: data.idCardNo || "",
    // Sent back as they are, so saving another section never clears them
    passportNumber: data.passportNumber || "",
    passportExpirationDate: data.passportExpirationDate ? data.passportExpirationDate.slice(0, 10) : null,
    phone: data.phone || "",
    email: data.email || "",
    address: data.address || "",
    addressEn: data.addressEn || "",
    employeeId: data.employeeId || "",
    startDate: data.startDate || "",
    endWorkingDate: data.endWorkingDate || null,
    staffDepartmentMappingId: data.staffDepartmentMappingId || null,
    staffNationalTypeId: data.staffNationalTypeId || null,
    staffCareerTrackId: data.staffCareerTrackId || null,
    staffJobGradeId: data.staffJobGradeId || null,
    staffEmploymentStatusId: data.staffEmploymentStatusId || null,
    // Sent back as they are, so saving another section never clears them
    underCLevelId: data.underCLevelId || null,
    staffDivisionId: data.staffDivisionId || null,
    staffDepartmentId: data.staffDepartmentId || null,
    staffDepartmentPositionId: data.staffDepartmentPositionId || null,
    staffDepartmentPositionLevelId: data.staffDepartmentPositionLevelId || null,
    staffJobTitleId: data.staffJobTitleId || null,
    stationId: data.stationId ?? null,
    staffstypeid: data.staffstypeObj?.id || 0,
    jobTitle: data.jobTitle || "",
    profileImagePath: data.profileImagePath || "",
    educations: (data.educations || [])
        .filter((education) => !education.isdelete)
        .map((education) => ({
            id: education.id,
            degree: education.degree || "",
            institution: education.institution || "",
            fieldOfStudy: education.fieldOfStudy || "",
            startYear: education.startYear || 0,
            endYear: education.endYear || 0,
        })),
    workExperiences: (data.workExperiences || []) as UpsertWorkExperience[],
    staffDocumentList: (data.staffDocumentList || [])
        .filter((document) => !document.isdelete)
        .map((document) => ({
            id: document.id,
            staffDocumentTypeId: document.staffDocumentTypeId || 0,
            fileName: document.fileName,
            filePath: document.filePath,
            staffDocumentStatusId: document.staffDocumentStatusId ?? 1,
        })),
    staffAircraftLicenseList: (data.staffAircraftLicenseList || [])
        .map((license) => ({
            id: license.id,
            aircraftEngineId: license.aircraftEngineId,
            ...(license.staffAircraftLicensTypeId != null && {
                staffAircraftLicensTypeId: license.staffAircraftLicensTypeId,
            }),
            isDelete: license.isdelete,
        })),
    staffAmelLicenseList: (data.staffAmelLicenseList || [])
        .filter((license) => !license.isdelete)
        .map((license) => ({
            id: license.id,
            licenseNumber: license.licenseNumber,
            categoryId: license.categoryId,
            issuedDate: license.issuedDate || "",
            expiryDate: license.expiryDate || "",
            limitations: license.limitations || "",
            aircraftRatings: license.aircraftRatings || "",
            attachmentFilePath: license.attachmentFilePath || "",
            attachmentFileName: license.attachmentFileName || "",
        })),
    staffStationTransferList: (data.staffStationTransferList || [])
        .map((transfer) => ({
            id: transfer.id,
            stationId: transfer.stationId,
            isDelete: transfer.isdelete,
        })),
    ...overrides,
});

/**
 * Get staff details by ID
 * GET /master/staff-management/byid/{staffId}
 */
export const getStaffById = async (
    staffId: number
): Promise<StaffByIdResponse> => {
    try {
        const res = await axiosConfig.get(`/master/staff-management/byid/${staffId}`);
        return res.data as StaffByIdResponse;
    } catch (error: any) {
        console.error("Error fetching staff by ID:", error);
        throw new Error(
            error.response?.data?.error || error.response?.data?.message || "Failed to fetch staff details"
        );
    }
};

// ── Training Dashboard ──

export interface TrainingDashboardRecordItem {
    id: number;
    courseName: string;
    courseCode: string;
    validUntil: string;
    providedBy: string;
    status: string;
    dateFrom: string;
    dateTo: string;
}

/** Backward-compatibility alias for record items */
export type TrainingDashboardCurrentTraining = TrainingDashboardRecordItem;

export interface TrainingDashboardSummary {
    totalCourses: number;
    expired: number;
    permanent: number;
    expiringSoon: number;
    totalCoursesList: TrainingDashboardRecordItem[];
    expiredList: TrainingDashboardRecordItem[];
    permanentList: TrainingDashboardRecordItem[];
    expiringSoonList: TrainingDashboardRecordItem[];
}

/** Backward-compatibility alias for summary */
export type TrainingDashboardStats = TrainingDashboardSummary;

export interface TrainingDashboardPreviousTraining {
    id: number;
    courseName: string;
    academyName: string;
    dateFrom: string;
    dateTo: string;
}

/** Backward-compatibility alias */
export type TrainingDashboardHistoryItem = TrainingDashboardPreviousTraining;

export interface TrainingDashboardNeedsMatrixCourse {
    courseName: string;
    isRequired: boolean;
    status: string;
    /** Older responses sent `courseId`, `name`, or `completed`; kept for backward compatibility */
    courseId?: number;
    name?: string;
    completed?: boolean;
}

export interface TrainingDashboardNeedsMatrix {
    completionPercentage: number;
    validCount: number;
    totalRequired: number;
    courses: TrainingDashboardNeedsMatrixCourse[];
}

export interface TrainingDashboardResponseData {
    summary: TrainingDashboardSummary;
    records: TrainingDashboardRecordItem[];
    needsMatrix: TrainingDashboardNeedsMatrix;
    histories: TrainingDashboardPreviousTraining[];
}

export interface TrainingDashboardResponse {
    message: string;
    responseData: TrainingDashboardResponseData;
    error: string;
}

/**
 * Get staff training dashboard
 * GET /staffs/{staffId}/trainings/dashboard
 */
export const getStaffTrainingDashboard = async (
    staffId: number
): Promise<TrainingDashboardResponse> => {
    try {
        const res = await axiosConfig.get(`/staffs/${staffId}/trainings/dashboard`);
        return res.data as TrainingDashboardResponse;
    } catch (error: any) {
        console.error("Error fetching staff training dashboard:", error);
        throw new Error(
            error.response?.data?.error || error.response?.data?.message || "Failed to fetch training dashboard"
        );
    }
};

export interface WorkExperiencePreviewResponse {
    message: string;
    responseData: {
        profile: QAStaffItem;
        training: PrintPreviewTraining;
    };
    error: string;
}

/**
 * Get work experience preview
 * GET /staffs/{staffId}/work-experience-preview
 */
export const getWorkExperiencePreview = async (
    staffId: number
): Promise<WorkExperiencePreviewResponse> => {
    try {
        const res = await axiosConfig.get(`/staffs/${staffId}/work-experience-preview`);
        return res.data as WorkExperiencePreviewResponse;
    } catch (error: any) {
        console.error("Error fetching work experience preview:", error);
        throw new Error(
            error.response?.data?.error || error.response?.data?.message || "Failed to fetch work experience preview"
        );
    }
};

// ── Training History CRUD ──

export interface UpsertTrainingHistoryRequest {
    courseName: string;
    academyName: string;
    dateFrom: string;
    dateTo: string;
}

export interface TrainingHistoryMutationResponse {
    message: string;
    responseData: any;
    error: string;
}

/**
 * Create a new training history
 * POST /staffs/{staffId}/trainings/histories
 */
export const createTrainingHistory = async (
    staffId: number,
    data: UpsertTrainingHistoryRequest
): Promise<TrainingHistoryMutationResponse> => {
    try {
        const res = await axiosConfig.post(`/staffs/${staffId}/trainings/histories`, data);
        return res.data as TrainingHistoryMutationResponse;
    } catch (error: any) {
        console.error("Error creating training history:", error);
        throw new Error(
            error.response?.data?.error || error.response?.data?.message || "Failed to create training history"
        );
    }
};

/**
 * Update an existing training history
 * PUT /staffs/{staffId}/trainings/histories/{historyId}
 */
export const updateTrainingHistory = async (
    staffId: number,
    historyId: number,
    data: UpsertTrainingHistoryRequest
): Promise<TrainingHistoryMutationResponse> => {
    try {
        const res = await axiosConfig.put(`/staffs/${staffId}/trainings/histories/${historyId}`, data);
        return res.data as TrainingHistoryMutationResponse;
    } catch (error: any) {
        console.error("Error updating training history:", error);
        throw new Error(
            error.response?.data?.error || error.response?.data?.message || "Failed to update training history"
        );
    }
};

/**
 * Delete a training history
 * DEL /staffs/{staffId}/trainings/histories/{historyId}
 */
export const deleteTrainingHistory = async (
    staffId: number,
    historyId: number
): Promise<TrainingHistoryMutationResponse> => {
    try {
        const res = await axiosConfig.delete(`/staffs/${staffId}/trainings/histories/${historyId}`);
        return res.data as TrainingHistoryMutationResponse;
    } catch (error: any) {
        console.error("Error deleting training history:", error);
        throw new Error(
            error.response?.data?.error || error.response?.data?.message || "Failed to delete training history"
        );
    }
};

// ── Logbook APIs ──

export interface LogbookSummaryData {
    totalEntries: number;
    totalHours: number;
    pendingSignOff: number;
}

export interface LogbookSummaryResponse {
    message: string;
    responseData: LogbookSummaryData;
    error: string;
}

/**
 * Get logbook summary
 * GET /staffs/{staffId}/logbooks/summary
 */
export const getLogbookSummary = async (
    staffId: number
): Promise<LogbookSummaryResponse> => {
    try {
        const res = await axiosConfig.get(`/staffs/${staffId}/logbooks/summary`);
        return res.data as LogbookSummaryResponse;
    } catch (error: any) {
        console.error("Error fetching logbook summary:", error);
        throw new Error(
            error.response?.data?.error || error.response?.data?.message || "Failed to fetch logbook summary"
        );
    }
};

export interface LogbookRecordData {
    id: number;
    date: string;
    aircraft: string;
    regNo: string;
    taskType: string;
    thfNo: string;
    description: string;
    hours: number;
    signOffStatus: string;
}

export interface LogbookRecordsRequest {
    formDate: string;
    aircraftTypeId: number | null;
    thfNo: string;
    page: number;
    perPage: number;
}

export interface LogbookRecordsResponse {
    message: string;
    responseData: LogbookRecordData[];
    total?: number;
    page?: number;
    perPage?: number;
    error: string;
}

/**
 * Get logbook records
 * POST /staffs/{staffId}/logbooks/maintenance
 */
export const getLogbookRecords = async (
    staffId: number,
    params: LogbookRecordsRequest
): Promise<LogbookRecordsResponse> => {
    try {
        const res = await axiosConfig.post(`/staffs/${staffId}/logbooks/maintenance`, params);
        return res.data as LogbookRecordsResponse;
    } catch (error: any) {
        console.error("Error fetching logbook records:", error);
        throw new Error(
            error.response?.data?.error || error.response?.data?.message || "Failed to fetch logbook records"
        );
    }
};

export interface LogbookPendingDefectItem {
    defectId: string;
    ataCode: string;
    description: string;
    status: string;
}

export interface LogbookPendingRecordData {
    logbookId: number;
    date: string;
    aircraft: string;
    regNo: string;
    taskType: string;
    thfNo: string;
    defectProgress: string;
    lineMaintenanceId?: number;
    defectItems: LogbookPendingDefectItem[];
}

export interface LogbookPendingResponse {
    message: string;
    responseData: LogbookPendingRecordData[];
    error: string;
}

/**
 * Get logbook pending sign-off records
 * GET /staffs/{staffId}/logbooks/pending
 */
export const getLogbookPending = async (
    staffId: number
): Promise<LogbookPendingResponse> => {
    try {
        const res = await axiosConfig.get(`/staffs/${staffId}/logbooks/pending`);
        return res.data as LogbookPendingResponse;
    } catch (error: any) {
        console.error("Error fetching logbook pending records:", error);
        throw new Error(
            error.response?.data?.error || error.response?.data?.message || "Failed to fetch logbook pending records"
        );
    }
};

export interface UpsertLogbookAttachment {
    id: number;
    fileName: string;
    filePath: string;
    fileType: string;
}

export interface UpsertLogbookRecordRequest {
    id: number;
    lineMaintenanceId: number;
    additionalDefectId: string;
    licenseCategoryId: number;
    dateToPerformTask: string;
    stationId: number;
    aircraftTypeId: number;
    aircraftRegistration: string;
    privilegeId: number;
    ataChapterId: number;
    flagTransitCheck: boolean;
    flagDailyCheck: boolean;
    flagAcheck: boolean;
    flagEngineChange: boolean;
    flagApuchange: boolean;
    flagEngineBorescope: boolean;
    flagCrs: boolean;
    flagInspinspection: boolean;
    flagTstroubleshooting: boolean;
    flagRemovalInstallation: boolean;
    flagDefectRectification: boolean;
    flagTraining: boolean;
    flagSghservicing: boolean;
    flagFotfunctionalOperational: boolean;
    flagReprepair: boolean;
    flagSupervising: boolean;
    flagBorescopeInspection: boolean;
    flagOther: boolean;
    typeOfActivity: string;
    maintenanceReference: string;
    performedDurationHrs: number;
    authorizedStampNo: string;
    description: string;
    statusId: number;
    attachments: UpsertLogbookAttachment[] | null;
}

export interface UpsertLogbookRecordResponse {
    message: string;
    responseData: string;
    error: string;
}

/**
 * Upsert logbook record
 * POST /staffs/{staffId}/logbooks/record/upsert
 */
export const upsertLogbookRecord = async (
    staffId: number,
    data: UpsertLogbookRecordRequest
): Promise<UpsertLogbookRecordResponse> => {
    try {
        const res = await axiosConfig.post(`/staffs/${staffId}/logbooks/record/upsert`, data);
        return res.data as UpsertLogbookRecordResponse;
    } catch (error: any) {
        console.error("Error upserting logbook record:", error);
        throw new Error(
            error.response?.data?.error || error.response?.data?.message || "Failed to upsert logbook record"
        );
    }
};

// ── Print Preview ──

export interface PrintPreviewTrainingRecord {
    id: number;
    courseName: string;
    courseCode: string | null;
    validUntil: string | null;
    providedBy: string | null;
    status: string;
    dateFrom: string | null;
    dateTo: string | null;
}

export interface PrintPreviewNeedsMatrixCourse {
    courseName: string;
    isRequired: boolean;
    status: string;
}

export interface PrintPreviewNeedsMatrix {
    completionPercentage: number;
    validCount: number;
    totalRequired: number;
    courses: PrintPreviewNeedsMatrixCourse[];
}

export interface PrintPreviewTrainingHistory {
    id: number;
    courseName: string;
    academyName: string;
    dateFrom: string | null;
    dateTo: string | null;
}

export interface PrintPreviewTraining {
    summary: {
        totalCourses: number;
        expired: number;
        permanent: number;
        expiringSoon: number;
        totalCoursesList: PrintPreviewTrainingRecord[];
        expiredList: PrintPreviewTrainingRecord[];
        permanentList: PrintPreviewTrainingRecord[];
        expiringSoonList: PrintPreviewTrainingRecord[];
    };
    records: PrintPreviewTrainingRecord[];
    needsMatrix: PrintPreviewNeedsMatrix;
    histories: PrintPreviewTrainingHistory[];
}

/** Task counts for Part 4 of the Certifying Staff Maintenance Experience Summary Form. */
export interface PrintPreviewMaintenanceSummary {
    group1: number;
    group2: number;
    group3: number;
    trainingManagementInstructor: number;
    total: number;
}

export interface StaffPrintPreviewResponse {
    message: string;
    responseData: {
        /** Same shape as GET /master/staff-management/byid/{id}. */
        profile: StaffByIdData;
        training: PrintPreviewTraining;
        /** Spelled "Maintenane" by the API. */
        summaryOfMaintenaneObj?: PrintPreviewMaintenanceSummary | null;
        /** Correct spelling, in case the API fixes the key. */
        summaryOfMaintenanceObj?: PrintPreviewMaintenanceSummary | null;
    };
    error: string;
}

/**
 * Get Staff Print Preview
 * GET /staffs/{staffId}/print-preview
 */
export const getStaffPrintPreview = async (staffId: number): Promise<StaffPrintPreviewResponse> => {
    try {
        const res = await axiosConfig.get(`/staffs/${staffId}/print-preview`);
        return res.data as StaffPrintPreviewResponse;
    } catch (error: any) {
        console.error("Error fetching staff print preview:", error);
        throw new Error(
            error.response?.data?.error || error.response?.data?.message || "Failed to fetch staff print preview"
        );
    }
};
