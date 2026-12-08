/** React Query hooks for Requests & events and My Work. Any write reloads requests, My Work and the schedule. */
import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { flightKeys } from "../flight-roster/hooks";
import { scheduleKeys } from "../schedule/hooks";
import * as api from "./api";
import type { RequestSearch } from "./types";

export const requestKeys = { all: ["roster", "requests"] as const };
const key = (...parts: unknown[]) => [...requestKeys.all, ...parts];

const MINUTE = 60_000;

export const useRequests = (req: RequestSearch, enabled = true) =>
  useQuery({ queryKey: key("list", req), queryFn: () => api.searchRequests(req), enabled, placeholderData: keepPreviousData, refetchInterval: MINUTE });
export const useRequest = (id: number | null) =>
  useQuery({
    queryKey: key("detail", id),
    queryFn: () => api.getRequest(id!),
    enabled: !!id,
    // An open urgent event moves fast
    refetchInterval: (q) => (q.state.data?.request.type === "CALLOUT" && q.state.data.request.status === "PENDING" ? 15_000 : false),
  });
export const useRequestDetails = (ids: number[]) => useQueries({ queries: ids.map((id) => ({ queryKey: key("detail", id), queryFn: () => api.getRequest(id) })) });
export const useLeaveImpact = (ref: string | null, refresh = false) => useQuery({ queryKey: key("leave", ref, refresh), queryFn: () => api.getLeaveImpact(ref!, refresh), enabled: !!ref, retry: 1 });
export const useCandidates = (id: number, includeIneligible: boolean) => useQuery({ queryKey: key("candidates", id, includeIneligible), queryFn: () => api.getCandidates(id, includeIneligible), placeholderData: keepPreviousData });
export const useCalloutCandidates = (id: number, enabled: boolean) => useQuery({ queryKey: key("callout", id), queryFn: () => api.getCalloutCandidates(id), enabled });
export const useSwapCandidates = (staffId: number | null, date: string | null, from: string, to: string) =>
  useQuery({
    queryKey: key("swap-candidates", staffId, date, from, to),
    queryFn: () => api.getSwapCandidates({ staffId: staffId!, date: date!, targetDateFrom: from, targetDateTo: to, sameQualificationOnly: true }),
    enabled: !!staffId && !!date,
  });

export const useMyWork = () => useQuery({ queryKey: key("my-work"), queryFn: api.getMyWork, refetchInterval: MINUTE, refetchOnWindowFocus: true });
export const useMyRoster = (from: string, to: string, enabled = true) => useQuery({ queryKey: key("my-roster", from, to), queryFn: () => api.getMyRoster(from, to), enabled });
export const useMyOpenShifts = (enabled: boolean) => useQuery({ queryKey: key("my-open-shifts"), queryFn: api.getMyOpenShifts, enabled });
export const useMyNotifications = (enabled: boolean) => useQuery({ queryKey: key("my-notifications"), queryFn: api.searchMyNotifications, enabled });
export const useMyCalendar = (enabled: boolean) => useQuery({ queryKey: key("my-calendar"), queryFn: api.getMyCalendar, enabled });

export function useRequestWrite<V, R>(fn: (vars: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      for (const queryKey of [requestKeys.all, scheduleKeys.all, flightKeys.all]) void qc.invalidateQueries({ queryKey });
    },
  });
}
