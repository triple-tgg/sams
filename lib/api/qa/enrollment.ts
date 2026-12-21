import axios from "axios";
import axiosConfig from "@/lib/axios.config";

// ──────────────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────────────

export interface StaffForEnrollmentItem {
  staffId: number;
  code: string;
  name: string;
  title: string;
  fullNameEn: string | null;
  departmentName: string;
  employeeId: string | null;
  status: string;
}

export interface EnrolledStaffItem {
  enrollmentId: number;
  staffId: number;
  employeeName: string;
  employeeId: string;
  license: string;
  /** Regular department */
  department: string;
  staffDepartmentCode?: string | null;
  staffDepartmentName?: string | null;
  /** AMO 145 department — shown in the Enrolled Staff "Department" column */
  staffDepartmentAmo145Code?: string | null;
  staffDepartmentAmo145Name?: string | null;
  staffDepartmentPositionAmo145Code?: string | null;
  staffDepartmentPositionAmo145Name?: string | null;
  enrolledDate: string;
  status: string;
  result: string;
  trainingEnrollmentActionStatus: { id: number; code: string; name: string };
  trainingEnrollmentStatus: { id: number; code: string; name: string };
  emailCount: number;
}

export interface EnrollRequest {
  trainingScheduleId: number;
  staffId: number;
  note: string;
  trainingEnrollmentActionStatusId: number;
  trainingEnrollmentStatusId: number;
}

export interface UnenrollRequest {
  enrollmentId: number;
}

export interface StaffListRequest {
  scheduleId: number;
  searchKeyword: string;
  page: number;
  perPage: number;
}

export interface SendEmailListRequest {
  scheduleId: number;
  staffIdList: number[];
  subject: string;
  emailFrom: string | null;
  emailCc: string | null;
}

export interface SendEmailResult {
  totalSent: number;
  totalFailed: number;
  details: { email: string | null; isSuccess: boolean; errorMessage: string }[];
}

export interface CompleteCertificateRequest {
  enrollmentIds: number[];
  score: number;
}

export interface CompleteCertificateResponse {
  message: string;
  responseData: string[];
  error: string;
}

// ──────────────────────────────────────────────────────────────
// API Functions
// ──────────────────────────────────────────────────────────────

/** GET available staff for enrollment */
export const getStaffForEnrollment = async (scheduleId: number): Promise<StaffForEnrollmentItem[]> => {
  const res = await axiosConfig.get(`/training/enrollment/staff-for-enrollment/${scheduleId}`);
  const rd = res.data?.responseData;
  if (Array.isArray(rd)) return rd;
  if (Array.isArray(rd?.staffs)) return rd.staffs;
  if (Array.isArray(rd?.staffList)) return rd.staffList;
  if (Array.isArray(rd?.list)) return rd.list;
  if (Array.isArray(res.data)) return res.data;
  return [];
};

/** POST enrolled staff list (paginated) */
export const getEnrolledStaffList = async (data: StaffListRequest): Promise<{ list: EnrolledStaffItem[]; total: number; totalAll: number; page: number; perPage: number }> => {
  const res = await axiosConfig.post("/training/enrollment/staff-list", data);
  return {
    list: res.data?.responseData ?? [],
    total: res.data?.total ?? 0,
    totalAll: res.data?.totalAll ?? 0,
    page: res.data?.page ?? data.page,
    perPage: res.data?.perPage ?? data.perPage,
  };
};

/** POST enroll a staff member */
export const enrollStaff = async (data: EnrollRequest): Promise<any> => {
  const res = await axiosConfig.post("/training/enrollment/enroll", data);
  return res.data;
};

/** POST unenroll a staff member */
export const unenrollStaff = async (data: UnenrollRequest): Promise<any> => {
  const res = await axiosConfig.post("/training/enrollment/unenroll", data);
  return res.data;
};

/** POST send email to selected enrolled staff */
export const sendEmailList = async (data: SendEmailListRequest): Promise<SendEmailResult> => {
  const res = await axiosConfig.post("/training/send-email-list", data);
  return res.data?.responseData;
};

/** POST complete certificate (submit score) */
export const completeCertificate = async (data: CompleteCertificateRequest): Promise<CompleteCertificateResponse> => {
  const res = await axiosConfig.post("/training/enrollment/complete-certificate", data);
  return res.data;
};

// ──────────────────────────────────────────────────────────────
// Confirm Attendance (public — no auth required)
// ──────────────────────────────────────────────────────────────

export interface ConfirmAttendanceCourseObj {
  id: number;
  courseCode: string;
  courseName: string;
  courseCategoryId: number;
  courseType: string;
  recurrenceIntervalYears: number;
  additionalNote: string;
  isdelete: boolean;
  createddate: string;
  createdby: string;
  updateddate: string;
  updatedby: string;
  aircraftTypeLicenseId: number;
  courseObjective: string | null;
}

export interface ConfirmAttendanceSchedule {
  id: number;
  courseId: number;
  startDate: string;
  endDate: string;
  instructor: string;
  /** Legacy free-text venue; newer responses send venueId + trainingVenueObj */
  venue?: string | null;
  venueId?: number | null;
  trainingVenueObj?: { id: number; code: string; name: string } | null;
  targetDepartmentId: number;
  trainingDataStatusesId: number;
  maxParticipants: number;
  enrolledCount: number;
  note: string;
  isdelete: boolean;
  createddate: string;
  createdby: string;
  updateddate: string;
  updatedby: string;
  trainingAttendanceTypeId: number;
  linkUrl?: string;
  linkMaterials?: string;
  courseObj: ConfirmAttendanceCourseObj;
  categoryObj: {
    id: number;
    code: string;
    name: string;
    description: string | null;
    isdelete: boolean;
    createddate: string;
    createdby: string;
    updateddate: string;
    updatedby: string;
  };
  requiredFor: string[];
  trainingAttendanceTypeObj: {
    id: number;
    name: string;
    description: string | null;
    isdelete: boolean;
    createddate: string;
    createdby: string;
    updateddate: string | null;
    updatedby: string | null;
  };
}

export interface ConfirmAttendanceItem {
  confirmed: boolean;
  trainingEnrollmentId: number;
  trainingScheduleId: number;
  staffId: number;
  trainingSchedule: ConfirmAttendanceSchedule;
}

export interface ConfirmAttendanceResponse {
  message: string;
  responseData: ConfirmAttendanceItem[];
  error: string;
}

/** POST confirm attendance via JWT token (public, no auth) */
export const confirmAttendance = async (token: string): Promise<ConfirmAttendanceResponse> => {
  const baseURL = process.env.NEXT_PUBLIC_ENVIRONTMENT !== "production"
    ? process.env.NEXT_PUBLIC_DEVELOPMENT_API
    : process.env.NEXT_PUBLIC_PRODUCTION_API;
  const res = await axios.post(`${baseURL}/training/enrollment/confirmed`, { token });
  return res.data;
};

/** POST send confirmed-registration email (public, no auth) */
export const sendEmailConfirmedList = async (data: SendEmailListRequest): Promise<{ message: string; result?: SendEmailResult }> => {
  const baseURL = process.env.NEXT_PUBLIC_ENVIRONTMENT !== "production"
    ? process.env.NEXT_PUBLIC_DEVELOPMENT_API
    : process.env.NEXT_PUBLIC_PRODUCTION_API;
  const res = await axios.post(`${baseURL}/training/send-email-confirmed-list`, data);
  return {
    message: res.data?.message ?? "",
    result: res.data?.responseData,
  };
};

/** GET attendance types (public, no auth) */
export const getAttendanceTypesPublic = async (): Promise<{ id: number; code: string; name: string }[]> => {
  const baseURL = process.env.NEXT_PUBLIC_ENVIRONTMENT !== "production"
    ? process.env.NEXT_PUBLIC_DEVELOPMENT_API
    : process.env.NEXT_PUBLIC_PRODUCTION_API;
  const res = await axios.get(`${baseURL}/master/training/attendance-types`);
  return res.data?.responseData ?? [];
};
