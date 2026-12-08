/** React Query hooks for Auto-roster. Keys sit under ["roster", "schedule"], so a roster change also reloads runs. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { scheduleKeys } from "../schedule/hooks";
import * as api from "./api";

const key = (...parts: unknown[]) => [...scheduleKeys.all, "auto", ...parts];
export const isRunning = (status?: string) => status === "QUEUED" || status === "COMPUTING" || status === "INPUT_CHECK";

export const useRuns = (station: string | null) => useQuery({ queryKey: key("runs", station), queryFn: () => api.searchRuns(station) });
export const useRun = (id: number) =>
  useQuery({ queryKey: key("run", id), queryFn: () => api.getRun(id), refetchInterval: (q) => (q.state.status !== "error" && (q.state.data?.status === "QUEUED" || q.state.data?.status === "COMPUTING") ? 3000 : false) });
/** `computedAt` is in the key so a new calculation never shows the old result */
export const useRunResult = (id: number, computedAt: string | undefined) => useQuery({ queryKey: key("result", id, computedAt), queryFn: () => api.getRunResult(id), enabled: !!computedAt });
export const useRunChanges = (id: number, computedAt: string | undefined, enabled: boolean) => useQuery({ queryKey: key("changes", id, computedAt), queryFn: () => api.searchRunChanges(id), enabled: enabled && !!computedAt });

export function useRunWrite<V, R>(fn: (vars: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => void qc.invalidateQueries({ queryKey: scheduleKeys.all }) });
}
