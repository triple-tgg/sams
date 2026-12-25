import axiosConfig from "@/lib/axios.config";

// ──────────────────────────────────────────────────────────────
// Shared API for simple master tables that only hold code / name / description
// (Staff Unit, Staff Division, Job Title, Position Level, Position Level AMO145, Career Track, Job Grade, National Type, Employment Status, Leave Type).
// Each backend controller exposes the same four endpoints:
//   GET  {base}/listdata · GET {base}/byid/{id} · POST {base}/upsert · POST {base}/delete
// ──────────────────────────────────────────────────────────────

export interface CodeNameMasterItem {
  id: number;
  code: string;
  name: string;
  description: string | null;
  isdelete?: boolean;
  createddate?: string | null;
  createdby?: string | null;
  updateddate?: string | null;
  updatedby?: string | null;
}

export interface CodeNameMasterListResponse {
  message: string;
  responseData: CodeNameMasterItem[] | null;
  error: string;
}

export interface CodeNameMasterResponse {
  message: string;
  responseData: CodeNameMasterItem | null;
  error: string;
}

export interface CodeNameMasterUpsertRequest {
  id: number; // 0 = add, existing id = update
  code: string;
  name: string;
  description: string;
}

export interface CodeNameMasterDeleteRequest {
  id: number;
}

export interface CodeNameMasterApi {
  /** Backend base path, e.g. "/master/staffUnits"; also used as the query key */
  basePath: string;
  getList: () => Promise<CodeNameMasterListResponse>;
  getById: (id: number) => Promise<CodeNameMasterResponse>;
  upsert: (data: CodeNameMasterUpsertRequest) => Promise<CodeNameMasterResponse>;
  remove: (data: CodeNameMasterDeleteRequest) => Promise<CodeNameMasterResponse>;
}

const errorMessage = (error: any, fallback: string): string =>
  error?.response?.data?.error || error?.response?.data?.message || error?.message || fallback;

/** Backend paths of one master, for controllers that do not follow the {base}/listdata pattern. */
export interface CodeNameMasterPaths {
  list: string;
  byId: (id: number) => string;
  upsert: string;
  remove: string;
}

/**
 * Build the API functions for one code / name master.
 * @param basePath backend path without trailing slash, e.g. "/master/staffUnits"; also the query key
 * @param label lower-case entity name for error messages, e.g. "staff unit"
 * @param paths the endpoints, when they differ from {basePath}/listdata, /byid/{id}, /upsert, /delete
 */
export function createCodeNameMasterApi(
  basePath: string,
  label: string,
  paths: CodeNameMasterPaths = {
    list: `${basePath}/listdata`,
    byId: (id) => `${basePath}/byid/${id}`,
    upsert: `${basePath}/upsert`,
    remove: `${basePath}/delete`,
  }
): CodeNameMasterApi {
  return {
    basePath,
    getList: async () => {
      try {
        const res = await axiosConfig.get(paths.list);
        return res.data;
      } catch (error) {
        throw new Error(errorMessage(error, `Failed to load ${label} list`));
      }
    },
    getById: async (id) => {
      try {
        const res = await axiosConfig.get(paths.byId(id));
        return res.data;
      } catch (error) {
        throw new Error(errorMessage(error, `Failed to load ${label}`));
      }
    },
    upsert: async (data) => {
      try {
        const res = await axiosConfig.post(paths.upsert, data);
        return res.data;
      } catch (error) {
        throw new Error(errorMessage(error, `Failed to save ${label}`));
      }
    },
    remove: async (data) => {
      try {
        const res = await axiosConfig.post(paths.remove, data);
        return res.data;
      } catch (error) {
        throw new Error(errorMessage(error, `Failed to delete ${label}`));
      }
    },
  };
}

// ──────────────────────────────────────────────────────────────
// Organization masters
// ──────────────────────────────────────────────────────────────

export const staffUnitApi = createCodeNameMasterApi("/master/staffUnits", "staff unit");

export const staffDivisionApi = createCodeNameMasterApi("/master/staffDivisions", "staff division");

export const staffJobTitleApi = createCodeNameMasterApi("/master/staffJobTitles", "job title");

export const positionLevelApi = createCodeNameMasterApi(
  "/master/staffDepartmentPositionLevels",
  "position level"
);

export const positionLevelAmo145Api = createCodeNameMasterApi(
  "/master/staffDepartmentPositionLevelAmo145s",
  "position level (AMO145)"
);

// ──────────────────────────────────────────────────────────────
// HR masters
// ──────────────────────────────────────────────────────────────

export const careerTrackApi = createCodeNameMasterApi("/master/staffCareerTracks", "career track");

export const jobGradeApi = createCodeNameMasterApi("/master/staffJobGrades", "job grade");

/** A job grade as people read it: the code ("2.1"). Its name is a level that several grades share. */
export const jobGradeLabel = (row: { code: string | null; name: string | null }): string =>
  row.code?.trim() || row.name?.trim() || "";

export const nationalTypeApi = createCodeNameMasterApi("/master/staffNationalTypes", "national type");

/**
 * Employment statuses (Active, Resign, Blacklist…). Its `isActive` flag says whether staff
 * in the status count as current staff, so a code / name save keeps it.
 */
export const employmentStatusApi = keepIsActive(
  createCodeNameMasterApi("/master/staffEmploymentStatuses", "employment status")
);

/** Upsert body plus the isActive flag that some masters also store */
type WithActive = CodeNameMasterUpsertRequest & { isActive: boolean };

/**
 * Wrap a master whose upsert also takes `isActive`, so a save from the code / name form
 * keeps the flag: a new row is active, an edited row keeps the value it has in the API.
 */
export function keepIsActive(
  api: CodeNameMasterApi,
  readActive: (id: number) => Promise<boolean | null | undefined> = async (id) =>
    ((await api.getById(id)).responseData as { isActive?: boolean } | null)?.isActive
): CodeNameMasterApi {
  return {
    ...api,
    upsert: async (data) => {
      const isActive = data.id > 0 ? ((await readActive(data.id)) ?? true) : true;
      return api.upsert({ ...data, isActive } as WithActive);
    },
  };
}

/** Leave types (ANNUAL, SICK, PERSONAL…). By id is /{id}, not /byid/{id}. */
/**
 * Staff aircraft licence types (AMEL, CERTIFICATE): staffAircraftLicensTypeId of a staff aircraft rating.
 * The backend spells it "Licens"; byid is GET {base}/{id}.
 */
export const staffAircraftLicensTypeApi = createCodeNameMasterApi("/master/staffAircraftLicensTypes", "aircraft licence type", {
  list: "/master/staffAircraftLicensTypes/listdata",
  byId: (id) => `/master/staffAircraftLicensTypes/${id}`,
  upsert: "/master/staffAircraftLicensTypes/upsert",
  remove: "/master/staffAircraftLicensTypes/delete",
});

export const staffLeaveTypeApi = keepIsActive(
  createCodeNameMasterApi("/master/staffLeaveTypes", "leave type", {
    list: "/master/staffLeaveTypes/listdata",
    byId: (id) => `/master/staffLeaveTypes/${id}`,
    upsert: "/master/staffLeaveTypes/upsert",
    remove: "/master/staffLeaveTypes/delete",
  })
);
