"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getQAStaffList, type QAStaffItem } from "@/lib/api/qa/staff-management";
import {
  deleteAssignment,
  getAssignments,
  getAssignmentsOnDates,
  MAX_PER_PAGE,
  upsertAssignment,
  type AssignmentListRequest,
  type AssignmentUpsertRequest,
} from "./staff-time-table-assignment";
import { deleteLeave, getLeaves, upsertLeave, type LeaveListRequest, type LeaveUpsertRequest } from "./staff-leave";

export const timeLeaveKeys = {
  assignments: ["staff-time-table-assignments"] as const,
  week: (dates: string[]) => [...timeLeaveKeys.assignments, "dates", dates.join(",")] as const,
  assignmentList: (params: AssignmentListRequest) => [...timeLeaveKeys.assignments, "list", params] as const,
  leaves: ["staff-leaves"] as const,
  leaveList: (params: LeaveListRequest) => [...timeLeaveKeys.leaves, "list", params] as const,
  staffOptions: ["staff-options", "active"] as const,
};

// ── Staff (for pickers, names and the schedule rows) ──

export type StaffOption = Pick<QAStaffItem, "id" | "employeeId" | "fullNameEn" | "name"> & {
  label: string;
  stationCode: string | null;
};

const staffLabel = (s: QAStaffItem) =>
  [s.employeeId, s.fullNameEn || s.name].filter(Boolean).join(" · ") || `Staff ${s.id}`;

/** Every active staff member, sorted by employee id */
export function useStaffOptions() {
  return useQuery({
    queryKey: timeLeaveKeys.staffOptions,
    queryFn: async (): Promise<StaffOption[]> => {
      // The API pages at most 100 rows, so follow the pages
      const all: QAStaffItem[] = [];
      for (let page = 1; page <= 50; page++) {
        const res = await getQAStaffList({
          name: "",
          employeeId: "",
          departmentId: 0,
          staffstypeId: [],
          isActive: true,
          sortBy: "employeeId",
          sortDirection: "asc",
          page,
          perPage: MAX_PER_PAGE,
        });
        const data = res.responseData ?? [];
        all.push(...data);
        if (data.length < MAX_PER_PAGE || all.length >= (res.total ?? 0)) break;
      }
      return all
        .map((s) => ({
          id: s.id,
          employeeId: s.employeeId,
          fullNameEn: s.fullNameEn,
          name: s.name,
          label: staffLabel(s),
          stationCode: (s as { stationObj?: { code?: string | null } | null }).stationObj?.code ?? null,
        }))
        .sort((a, b) => (a.employeeId ?? "").localeCompare(b.employeeId ?? ""));
    },
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}

// ── Shift assignments ──

export function useAssignmentsOnDates(dateKeys: string[]) {
  return useQuery({
    queryKey: timeLeaveKeys.week(dateKeys),
    queryFn: () => getAssignmentsOnDates(dateKeys),
    enabled: dateKeys.length > 0,
    refetchOnWindowFocus: false,
  });
}

export function useAssignmentList(params: AssignmentListRequest, enabled = true) {
  return useQuery({
    queryKey: timeLeaveKeys.assignmentList(params),
    queryFn: () => getAssignments(params),
    enabled,
    refetchOnWindowFocus: false,
  });
}

export function useUpsertAssignment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: AssignmentUpsertRequest) => upsertAssignment(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: timeLeaveKeys.assignments }),
  });
}

export function useDeleteAssignment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteAssignment(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: timeLeaveKeys.assignments }),
  });
}

// ── Leaves ──

export function useLeaveList(params: LeaveListRequest) {
  return useQuery({
    queryKey: timeLeaveKeys.leaveList(params),
    queryFn: () => getLeaves(params),
    refetchOnWindowFocus: false,
  });
}

export function useUpsertLeave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: LeaveUpsertRequest) => upsertLeave(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: timeLeaveKeys.leaves }),
  });
}

export function useDeleteLeave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteLeave(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: timeLeaveKeys.leaves }),
  });
}
