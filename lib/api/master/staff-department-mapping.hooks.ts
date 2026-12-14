"use client";

import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteStaffDepartmentMapping,
  getStaffDepartmentMappingById,
  getStaffDepartmentMappings,
  toPositionMappingOptions,
  upsertStaffDepartmentMapping,
  type StaffDepartmentMappingUpsertRequest,
} from "@/lib/api/master/staff-department-mapping";

export const staffDepartmentMappingKeys = {
  all: ["staff-department-mapping"] as const,
  list: ["staff-department-mapping", "list"] as const,
  detail: (id: number) => ["staff-department-mapping", "detail", id] as const,
};

export function useStaffDepartmentMappings() {
  return useQuery({
    queryKey: staffDepartmentMappingKeys.list,
    queryFn: getStaffDepartmentMappings,
    refetchOnWindowFocus: false,
  });
}

/** Mappings as position choices, for staff forms and the staff import */
export function usePositionMappingOptions() {
  const { data, isLoading } = useStaffDepartmentMappings();
  return { options: useMemo(() => toPositionMappingOptions(data?.responseData), [data]), isLoading };
}

/** Fetch one mapping. No background refetch, so an open form keeps what the user typed. */
export function useStaffDepartmentMappingById(id: number, enabled = true) {
  return useQuery({
    queryKey: staffDepartmentMappingKeys.detail(id),
    queryFn: () => getStaffDepartmentMappingById(id),
    enabled: enabled && id > 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export function useUpsertStaffDepartmentMapping() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: StaffDepartmentMappingUpsertRequest) => upsertStaffDepartmentMapping(data),
    onSuccess: (res) => {
      // Rejected with HTTP 200: nothing changed, and a refetch would reset the open form
      if (res?.error) return;
      qc.invalidateQueries({ queryKey: staffDepartmentMappingKeys.all });
    },
  });
}

export function useDeleteStaffDepartmentMapping() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteStaffDepartmentMapping(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: staffDepartmentMappingKeys.all });
    },
  });
}
