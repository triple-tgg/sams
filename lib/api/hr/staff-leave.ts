import axiosConfig from "@/lib/axios.config";
import { dateKeyOf, fromDateKey, toApiDateTime } from "./staff-time-table-assignment";

// ──────────────────────────────────────────────────────────────
// Staff leaves
//   POST /staffs/leaves/listdata { staffId, staffLeaveTypeId, staffLeaveStatusId, page, perPage }
//   GET  /staffs/leaves/{id} · POST /upsert · POST /delete { id }
// ──────────────────────────────────────────────────────────────

const BASE = "/staffs/leaves";

/**
 * The backend has no leave status endpoint yet, so the ids are fixed here. They match the backend's
 * status list as given in /migration/leaves-template (sheet _staffLeaveStatus, read 2026-12-22):
 * 2 PENDING, 3 APPROVED, 4 REJECTED. The backend has no Cancelled status.
 * Replace with the master once the backend adds an endpoint.
 */
export const LEAVE_STATUSES = [
  { id: 2, label: "Pending", tone: "warning" },
  { id: 3, label: "Approved", tone: "success" },
  { id: 4, label: "Rejected", tone: "destructive" },
] as const;

export const LEAVE_STATUS = { PENDING: 2, APPROVED: 3, REJECTED: 4 } as const;

export const leaveStatusOf = (id?: number | null) => LEAVE_STATUSES.find((s) => s.id === id);

export interface StaffLeave {
  id: number;
  staffId: number;
  staffLeaveTypeId: number;
  staffLeaveStatusId: number;
  reason: string | null;
  /** date-time */
  startDate: string;
  endDate: string;
  amountDay: number;
  approverNote: string | null;
  reviewedBy: string | null;
  reviewedDate: string | null;
  isdelete?: boolean;
  createddate?: string | null;
  createdby?: string | null;
  updateddate?: string | null;
  updatedby?: string | null;
}

export interface LeaveListRequest {
  staffId?: number | null;
  staffLeaveTypeId?: number | null;
  staffLeaveStatusId?: number | null;
  page: number;
  perPage: number;
}

export interface LeaveListResponse {
  message: string;
  responseData: StaffLeave[] | null;
  page: number;
  perPage: number;
  total: number;
  totalAll: number;
  error: string;
}

export interface LeaveResponse {
  message: string;
  responseData: StaffLeave | null;
  error: string;
}

export interface LeaveUpsertRequest {
  id: number; // 0 = add
  staffId: number;
  staffLeaveTypeId: number;
  staffLeaveStatusId: number;
  reason: string | null;
  startDate: string | null;
  endDate: string | null;
  amountDay: number | null;
  approverNote: string | null;
  reviewedBy: string | null;
  reviewedDate: string | null;
}

/** What the leave form edits; dates are "YYYY-MM-DD" */
export interface LeaveFormValues {
  staffId: number | null;
  staffLeaveTypeId: number | null;
  startDate: string;
  endDate: string;
  amountDay: number | null;
  reason: string;
}

/** Calendar days from start to end, both included; 0 when a date is missing or end is before start */
export function countLeaveDays(startKey?: string | null, endKey?: string | null): number {
  if (!startKey || !endKey) return 0;
  const days = Math.round((fromDateKey(endKey).getTime() - fromDateKey(startKey).getTime()) / 86_400_000) + 1;
  return days > 0 ? days : 0;
}

const nowDateTime = (now: Date) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(
    now.getMinutes()
  )}:${pad(now.getSeconds())}`;
};

/**
 * Body for saving the request part of a leave. An existing leave keeps its status and review;
 * a new one starts as Pending.
 */
export function toLeaveUpsertRequest(values: LeaveFormValues, existing?: StaffLeave | null): LeaveUpsertRequest {
  return {
    id: existing?.id ?? 0,
    staffId: values.staffId ?? 0,
    staffLeaveTypeId: values.staffLeaveTypeId ?? 0,
    staffLeaveStatusId: existing?.staffLeaveStatusId ?? LEAVE_STATUS.PENDING,
    reason: values.reason.trim() || null,
    startDate: values.startDate ? toApiDateTime(values.startDate) : null,
    endDate: values.endDate ? toApiDateTime(values.endDate) : null,
    amountDay: values.amountDay,
    approverNote: existing?.approverNote ?? null,
    reviewedBy: existing?.reviewedBy ?? null,
    reviewedDate: existing?.reviewedDate ?? null,
  };
}

/** Body for approving or rejecting a leave: everything else is sent back unchanged */
export function toLeaveReviewRequest(
  leave: StaffLeave,
  statusId: number,
  reviewer: string,
  note: string,
  now: Date = new Date()
): LeaveUpsertRequest {
  return {
    id: leave.id,
    staffId: leave.staffId,
    staffLeaveTypeId: leave.staffLeaveTypeId,
    staffLeaveStatusId: statusId,
    reason: leave.reason,
    startDate: leave.startDate ? toApiDateTime(dateKeyOf(leave.startDate)) : null,
    endDate: leave.endDate ? toApiDateTime(dateKeyOf(leave.endDate)) : null,
    amountDay: leave.amountDay,
    approverNote: note.trim() || null,
    reviewedBy: reviewer || null,
    reviewedDate: nowDateTime(now),
  };
}

// ── API ──

const errorMessage = (error: any, fallback: string): string =>
  error?.response?.data?.error || error?.response?.data?.message || error?.message || fallback;

export const getLeaves = async (params: LeaveListRequest): Promise<LeaveListResponse> => {
  try {
    const res = await axiosConfig.post(`${BASE}/listdata`, {
      staffId: params.staffId || null,
      staffLeaveTypeId: params.staffLeaveTypeId || null,
      staffLeaveStatusId: params.staffLeaveStatusId || null,
      page: params.page,
      perPage: params.perPage,
    });
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to load leaves"));
  }
};

export const upsertLeave = async (data: LeaveUpsertRequest): Promise<LeaveResponse> => {
  try {
    const res = await axiosConfig.post(`${BASE}/upsert`, data);
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to save leave"));
  }
};

export const deleteLeave = async (id: number): Promise<LeaveResponse> => {
  try {
    const res = await axiosConfig.post(`${BASE}/delete`, { id });
    return res.data;
  } catch (error) {
    throw new Error(errorMessage(error, "Failed to delete leave"));
  }
};
