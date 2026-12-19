"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteStaffTimeTable,
  getStaffTimeTables,
  upsertStaffTimeTable,
  type StaffTimeTableUpsertRequest,
} from "./staff-time-table";

export const staffTimeTableKeys = {
  all: ["staff-time-tables"] as const,
  list: () => [...staffTimeTableKeys.all, "list"] as const,
};

/** Every time table (77 on staging; small enough to load once and filter in the browser) */
export function useStaffTimeTables() {
  return useQuery({
    queryKey: staffTimeTableKeys.list(),
    queryFn: getStaffTimeTables,
    refetchOnWindowFocus: false,
  });
}

export function useUpsertStaffTimeTable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: StaffTimeTableUpsertRequest) => upsertStaffTimeTable(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: staffTimeTableKeys.all }),
  });
}

export function useDeleteStaffTimeTable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteStaffTimeTable(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: staffTimeTableKeys.all }),
  });
}
