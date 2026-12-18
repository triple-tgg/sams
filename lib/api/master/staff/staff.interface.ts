// Staff list interfaces for paginated API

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

export interface StaffItem {
    id: number;
    code: string;
    name: string;
    staffstypeObj: StaffTypeObj;
    fullNameEn: string | null;
    isActive: boolean;
    titleId: number | null;
    stationId: number | null;
    /** Returned by Staffs-list / Staffs-byid since 2026-12-18. */
    stationObj?: { id: number; code: string | null; name: string | null } | null;
    staffDepartmentMappingId: number | null;
    staffNationalTypeId: number | null;
    staffCareerTrackId: number | null;
    staffJobGradeId: number | null;
    staffEmploymentStatusId: number | null;
    jobTitle: string | null;
    email: string | null;
    createddate: string;
    createdby: string;
    updateddate: string;
    updatedby: string;
}

// List request/response
export interface StaffListRequest {
    page: number;
    perPage: number;
    code?: string;
    name?: string;
    titleId?: number;
    jobTitle?: string;
    email?: string;
    stationId?: number;
}

export interface StaffListResponse {
    message: string;
    responseData: StaffItem[];
    page: number;
    perPage: number;
    total: number;
    totalAll: number;
    error: string;
}

// Get by ID response
export interface StaffByIdResponse {
    message: string;
    responseData: StaffItem;
    error: string;
}

// Upsert (create/update) request
export interface StaffUpsertRequest {
    id: number; // 0 for new, existing id for update
    code: string;
    name: string;
    staffstypeid: number;
    stationId: number | null;
    staffDepartmentMappingId: number | null;
    staffNationalTypeId: number | null;
    staffCareerTrackId: number | null;
    staffJobGradeId: number | null;
    staffEmploymentStatusId: number | null;
    isAcive: boolean; // Note: API uses "isAcive" (typo)
    titleId: number;
    jobTitle: string;
    email: string;
}

export interface StaffUpsertResponse {
    message: string;
    responseData: StaffItem | null;
    error: string;
}

// Delete request/response
export interface StaffDeleteRequest {
    id: number;
    userName: string;
}

export interface StaffDeleteResponse {
    message: string;
    responseData: null;
    error: string;
}
