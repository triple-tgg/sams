"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CodeNameMasterApi,
  CodeNameMasterDeleteRequest,
  CodeNameMasterUpsertRequest,
} from "@/lib/api/master/code-name-master";

export const codeNameMasterKeys = {
  all: (api: CodeNameMasterApi) => ["code-name-master", api.basePath] as const,
  list: (api: CodeNameMasterApi) => [...codeNameMasterKeys.all(api), "list"] as const,
  detail: (api: CodeNameMasterApi, id: number) =>
    [...codeNameMasterKeys.all(api), "detail", id] as const,
};

/** Fetch all rows of one master */
export function useCodeNameMasterList(api: CodeNameMasterApi) {
  return useQuery({
    queryKey: codeNameMasterKeys.list(api),
    queryFn: api.getList,
    refetchOnWindowFocus: false,
  });
}

/** Fetch one row (enabled only for a real id) */
export function useCodeNameMasterById(api: CodeNameMasterApi, id: number, enabled = true) {
  return useQuery({
    queryKey: codeNameMasterKeys.detail(api, id),
    queryFn: () => api.getById(id),
    enabled: enabled && id > 0,
    refetchOnWindowFocus: false,
  });
}

/** Create or update a row */
export function useUpsertCodeNameMaster(api: CodeNameMasterApi) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CodeNameMasterUpsertRequest) => api.upsert(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: codeNameMasterKeys.all(api) });
    },
  });
}

/** Delete a row */
export function useDeleteCodeNameMaster(api: CodeNameMasterApi) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CodeNameMasterDeleteRequest) => api.remove(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: codeNameMasterKeys.all(api) });
    },
  });
}
