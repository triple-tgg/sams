import axiosConfig from "@/lib/axios.config";

export interface RequestRevisionPayload {
  category: "Manpower" | "Parts & Tools" | "Fluid / Servicing" | "Attachments" | "General" | string;
  reason: string;
  requestedBy: string;
}

export interface RequestUnlockPayload {
  reason: string;
  requestedBy: string;
}

export interface ReviewUnlockPayload {
  action: "APPROVE" | "REJECT";
  reviewedBy: string;
  comment?: string;
}

export interface LockThfResponse {
  message: string;
  responseData: number;
  error: string;
}

export interface MasterStatusItem {
  id: number;
  code: string;
  name: string;
  color?: string;
  description?: string;
  sortOrder?: number;
  isdelete?: boolean;
}

/** POST a workflow action. A 200 response can still carry a failure: { message: "error", error: "<detail>" } */
const postThfAction = async (url: string, payload?: object) => {
  const response = await axiosConfig.post(url, payload);
  if (response.data?.message === "error") {
    throw new Error(response.data.error || "The request was rejected by the server.");
  }
  return response.data;
};

/**
 * Request revision on a THF (from Accounting)
 */
export const requestRevisionApi = async (
  lineMaintenanceId: number | string,
  payload: RequestRevisionPayload
) => {
  return postThfAction(`/lineMaintenances/${lineMaintenanceId}/request-revision`, payload);
};

/**
 * Request unlock to edit a submitted/mapped THF (from Engineer)
 */
export const requestUnlockApi = async (
  lineMaintenanceId: number | string,
  payload: RequestUnlockPayload
) => {
  return postThfAction(`/lineMaintenances/${lineMaintenanceId}/request-unlock`, payload);
};

/**
 * Review unlock request (from Accounting)
 */
export const reviewUnlockApi = async (
  lineMaintenanceId: number | string,
  payload: ReviewUnlockPayload
) => {
  return postThfAction(`/lineMaintenances/${lineMaintenanceId}/review-unlock`, payload);
};

/**
 * Lock a MAPPED THF (from Accounting) — the job is completed and can no longer be re-mapped or revised.
 * Contract: documents/api-spec/thf-revision-workflow-api-spec.md section 3.4
 */
export const lockThfApi = async (
  lineMaintenanceId: number | string
): Promise<LockThfResponse> => {
  return postThfAction(`/lineMaintenances/${lineMaintenanceId}/locked`);
};

/**
 * Fetch Mapping Statuses master data
 */
export const getMappingStatusesApi = async (): Promise<MasterStatusItem[]> => {
  const response = await axiosConfig.get("/master/MappingStatuses");
  return response.data?.responseData || [];
};

/**
 * Fetch THF States master data
 */
export const getThfStatesApi = async (): Promise<MasterStatusItem[]> => {
  const response = await axiosConfig.get("/master/ThfStates");
  if (response.data?.message === "error") {
    throw new Error(response.data.error || "Failed to load THF states.");
  }
  return response.data?.responseData || [];
};
