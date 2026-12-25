"use client";
import { useMemo } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { getQAStaffList, getStaffById, type QAStaffItem } from "@/lib/api/qa/staff-management";
import {
  deleteAssignment,
  runAutoRoster,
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

/**
 * Every active staff member, sorted by employee id. Pages are followed until one comes back short:
 * staff-management/listdata sends `total` as the rows on that page (100), not the overall count
 * (that is `totalAll`), so stopping at `total` loaded only the first 100 staff (checked 2026-12-25).
 */
export async function fetchActiveStaffOptions(): Promise<StaffOption[]> {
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
    if (data.length < MAX_PER_PAGE) break;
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
}

/** Every active staff member, sorted by employee id */
export function useStaffOptions() {
  return useQuery({
    queryKey: timeLeaveKeys.staffOptions,
    queryFn: fetchActiveStaffOptions,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}

/** Label for a staff member who is not in the active list, e.g. "0037 · Jane Doe (inactive)" */
export function inactiveStaffLabel(s: {
  id: number;
  employeeId?: string | null;
  fullNameEn?: string | null;
  name?: string | null;
  isActive?: boolean;
}) {
  const base = [s.employeeId, s.fullNameEn || s.name].filter(Boolean).join(" · ") || `Staff ${s.id}`;
  return s.isActive === false ? `${base} (inactive)` : base;
}

/**
 * Labels for staff ids that are not in the active list (inactive or left staff still have leave
 * and shifts). Each id is fetched once by id and cached; ids that fail stay out of the map.
 */
export function useStaffLabelsById(ids: number[]): Map<number, string> {
  const unique = useMemo(() => [...new Set(ids.filter((id) => id > 0))].sort((a, b) => a - b), [ids]);
  const results = useQueries({
    queries: unique.map((id) => ({
      queryKey: ["staff-by-id", id] as const,
      queryFn: async () => {
        const res = await getStaffById(id);
        return res.responseData ? inactiveStaffLabel(res.responseData) : null;
      },
      staleTime: 10 * 60_000,
      retry: false,
      refetchOnWindowFocus: false,
    })),
  });
  const labels = results.map((r) => r.data ?? null);
  const key = labels.join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(
    () => new Map(unique.flatMap((id, i) => (labels[i] ? [[id, labels[i]!] as [number, string]] : []))),
    [unique, key]
  );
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

/** Runs the automatic roster again, then reloads every shift assignment query. */
export function useRunAutoRoster() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => runAutoRoster(),
    onSettled: () => qc.invalidateQueries({ queryKey: timeLeaveKeys.assignments }),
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
