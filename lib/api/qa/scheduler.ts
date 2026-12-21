import axiosConfig from "@/lib/axios.config";

export interface SchedulerCalendarRequest {
  month: number | null;
  year: number;
}

export interface SchedulerCalendarResponseData {
  totalSessions: number;
  scheduled: number;
  upcoming: number;
  completed: number;
  full: number;
}

export interface SchedulerCalendarResponse {
  message: string;
  responseData: SchedulerCalendarResponseData;
  error: string;
}

export const getSchedulerDashboardCalendar = async (data: SchedulerCalendarRequest): Promise<SchedulerCalendarResponse> => {
  try {
    const res = await axiosConfig.post("/training/scheduler/dashboard/calendar", data);
    return res.data as SchedulerCalendarResponse;
  } catch (error: any) {
    console.error("Error fetching scheduler calendar dashboard:", error);
    throw new Error(error?.response?.data?.error || error?.response?.data?.message || "Failed to fetch scheduler calendar dashboard");
  }
};

export interface SchedulerSessionData {
  id: number;
  courseId: number;
  courseCode: string;
  courseName: string;
  startDate: string;
  endDate: string;
  instructorName: string;
  courseInstructorId: number;
  venueId?: number | null;
  venueName?: string | null;
  targetDepartmentId: number;
  targetDepartmentName: string;
  trainingDataStatusesId: number;
  statusName: string;
  maxParticipants: number;
  enrolledCount: number;
  trainingAttendanceTypeId?: number;
  note: string;
  createddate: string;
  createdby: string;
  updateddate: string;
  updatedby: string;
}

export interface SchedulerSessionsResponse {
  message: string;
  responseData: SchedulerSessionData[];
  error: string;
}

export const getSchedulerCalendar = async (data: SchedulerCalendarRequest): Promise<SchedulerSessionsResponse> => {
  try {
    const res = await axiosConfig.post("/training/scheduler/calendar", data);
    return res.data as SchedulerSessionsResponse;
  } catch (error: any) {
    console.error("Error fetching scheduler calendar:", error);
    throw new Error(error?.response?.data?.error || error?.response?.data?.message || "Failed to fetch scheduler calendar");
  }
};

export interface SchedulerSessionDetail {
  id: number;
  courseId: number;
  startDate: string;
  endDate: string;
  instructor: string;
  courseInstructorId: number;
  /** Training Venues master id (null = no venue, e.g. online only) */
  venueId?: number | null;
  trainingVenueObj?: {
    id: number;
    code: string;
    name: string;
    description: string | null;
    isdelete?: boolean;
  } | null;
  targetDepartmentId: number;
  trainingDataStatusesId: number;
  maxParticipants: number;
  enrolledCount: number;
  note: string | null;
  totalHours: number | null;
  isdelete: boolean;
  createddate: string;
  createdby: string | null;
  updateddate: string | null;
  updatedby: string | null;
  courseObj?: {
    id: number;
    courseCode: string;
    courseName: string;
    courseCategoryId: number;
    courseType: string;
    recurrenceIntervalYears: number | null;
    additionalNote: string | null;
    isdelete: boolean;
    createddate: string;
    createdby: string | null;
    updateddate: string | null;
    updatedby: string | null;
    aircraftTypeLicenseId: number | null;
    courseObjective: string | null;
  };
  categoryObj?: {
    id: number;
    code: string;
    name: string;
    description: string | null;
    isdelete: boolean;
    createddate: string;
    createdby: string | null;
    updateddate: string | null;
    updatedby: string | null;
  };
  linkUrl?: string;
  linkMaterials?: string;
  requiredFor?: string[];
  format?: 'Online' | 'Onsite';
  link?: string;
  trainingAttendanceTypeObj?: {
    id: number;
    name: string;
  };
  courseInstructorObj?: {
    id: number;
    title: string;
    name: string;
    instructorCode: string | null;
    isdelete: boolean;
  };
}

export interface SchedulerSessionDetailResponse {
  message: string;
  responseData: SchedulerSessionDetail;
  error: string;
}

export const getSchedulerById = async (id: number): Promise<SchedulerSessionDetailResponse> => {
  try {
    const res = await axiosConfig.get(`/training/scheduler/byid/${id}`);
    return res.data as SchedulerSessionDetailResponse;
  } catch (error: any) {
    console.error(`Error fetching scheduler session ${id}:`, error);
    throw new Error(error?.response?.data?.error || error?.response?.data?.message || "Failed to fetch scheduler session");
  }
};

export interface SchedulerUpsertRequest {
  trainingScheduleId: number;
  courseId: number;
  startDate: string;
  endDate: string;
  totalHours: number;
  courseInstructorId: number;
  courseObjective: string;
  linkUrl: string;
  linkMaterials: string;
  /** Training Venues master id; null when the session has no venue */
  venueId: number | null;
  targetDepartmentId: number;
  trainingDataStatusesId: number;
  maxParticipants: number;
  note: string;
  trainingAttendanceTypeId: number;
}

export interface SchedulerUpsertResponse {
  message: string;
  responseData: { scheduleId: number }[];
  error: string;
}

export const upsertScheduler = async (reqData: SchedulerUpsertRequest): Promise<SchedulerUpsertResponse> => {
  try {
    const res = await axiosConfig.post('/training/scheduler/upsert', reqData);
    return res.data;
  } catch (error: any) {
    console.error("Error upserting scheduler session:", error);
    throw new Error(error?.response?.data?.error || error?.response?.data?.message || "Failed to upsert scheduler session");
  }
};

/** Status-only update */
export const updateSchedulerStatus = async (data: { trainingScheduleId: number; trainingDataStatusesId: number }): Promise<SchedulerUpsertResponse> => {
  try {
    const res = await axiosConfig.post('/training/scheduler/update-status', data);
    return res.data;
  } catch (error: any) {
    console.error("Error updating scheduler status:", error);
    throw new Error(error?.response?.data?.error || error?.response?.data?.message || "Failed to update status");
  }
};

export const deleteScheduler = async (reqData: { id: number }): Promise<{ message: string, responseData: string[], error: string }> => {
  try {
    const res = await axiosConfig.post('/training/scheduler/delete', reqData);
    return res.data;
  } catch (error: any) {
    console.error("Error deleting scheduler session:", error);
    throw new Error(error?.response?.data?.error || error?.response?.data?.message || "Failed to delete scheduler session");
  }
};
