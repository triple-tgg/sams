"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteDepartmentChief,
  getDepartmentChiefs,
  upsertDepartmentChief,
  type DepartmentChiefUpsertRequest,
} from "@/lib/api/master/department-chiefs";

const KEY = ["department-chiefs"] as const;

export function useDepartmentChiefs(enabled = true) {
  return useQuery({ queryKey: KEY, queryFn: getDepartmentChiefs, enabled, refetchOnWindowFocus: false });
}

export function useUpsertDepartmentChief() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: DepartmentChiefUpsertRequest) => upsertDepartmentChief(body),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteDepartmentChief() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteDepartmentChief(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
