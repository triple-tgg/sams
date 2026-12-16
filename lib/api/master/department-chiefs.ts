import axiosConfig from "@/lib/axios.config";

// ──────────────────────────────────────────────────────────────
// Department Chiefs: the staff who head a Company department.
// A department may have several chiefs; AMO145 departments have none.
//   GET  /master/staff-department-chiefs        · GET /master/staff-department-chiefs/{id}
//   POST /master/staff-department-chiefs-upsert · POST /master/staff-department-chiefs-delete
// ──────────────────────────────────────────────────────────────

export interface DepartmentChief {
  id: number;
  staffId: number;
  staffDepartmentId: number | null;
  isdelete: boolean;
  createddate?: string | null;
  createdby?: string | null;
  updateddate?: string | null;
  updatedby?: string | null;
}

export interface DepartmentChiefUpsertRequest {
  id: number;
  staffId: number;
  staffDepartmentId: number;
}

interface ApiResponse<T> {
  message: string;
  responseData: T | null;
  error: string | null;
}

export type DepartmentChiefListResponse = ApiResponse<DepartmentChief[]>;
export type DepartmentChiefMutationResponse = ApiResponse<unknown>;

export const isChiefSuccess = (res?: DepartmentChiefMutationResponse) =>
  !!res && !res.error && (res.message?.toLowerCase() === "success" || res.responseData != null);

export const getDepartmentChiefs = async (): Promise<DepartmentChiefListResponse> =>
  (await axiosConfig.get("/master/staff-department-chiefs")).data;

export const upsertDepartmentChief = async (
  body: DepartmentChiefUpsertRequest
): Promise<DepartmentChiefMutationResponse> =>
  (await axiosConfig.post("/master/staff-department-chiefs-upsert", body)).data;

export const deleteDepartmentChief = async (id: number): Promise<DepartmentChiefMutationResponse> =>
  (await axiosConfig.post("/master/staff-department-chiefs-delete", { id })).data;

/** Live chiefs grouped by department id */
export const chiefsByDepartment = (chiefs: DepartmentChief[] | null | undefined) => {
  const map = new Map<number, DepartmentChief[]>();
  for (const c of chiefs ?? []) {
    if (c.isdelete || c.staffDepartmentId == null) continue;
    const list = map.get(c.staffDepartmentId) ?? [];
    list.push(c);
    map.set(c.staffDepartmentId, list);
  }
  return map;
};
