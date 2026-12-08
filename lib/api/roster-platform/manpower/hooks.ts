/** React Query hooks for Manpower planning. Every write reloads all manpower data. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RosterApiError } from "../common/client";
import * as api from "./api";

export const manpowerKeys = { all: ["roster", "manpower"] as const };

/** `key` must name the endpoint and its inputs, e.g. ["summary", planId, station] */
export const useManpower = <R>(key: unknown[], fn: () => Promise<R>, opts: { enabled?: boolean; keep?: boolean; poll?: (data: R) => boolean } = {}) =>
  useQuery({
    queryKey: [...manpowerKeys.all, ...key],
    queryFn: fn,
    retry: (n, err) => n < 2 && !(err instanceof RosterApiError && [400, 403, 404].includes(err.status)),
    enabled: opts.enabled,
    placeholderData: opts.keep ? keepPreviousData : undefined,
    refetchInterval: (q) => (opts.poll && q.state.status === "success" && opts.poll(q.state.data as R) ? 2500 : false),
  });

/** Plans, polled while one is being calculated. `calculatedAt` belongs in the keys of calculated numbers. */
export const usePlans = () => useManpower(["plans"], api.searchPlans, { poll: (d) => d.some((p) => p.calcStatus === "CALCULATING") });

export function useManpowerWrite<V, R>(fn: (vars: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      for (const queryKey of [manpowerKeys.all, ["roster", "dry-run"]]) void qc.invalidateQueries({ queryKey });
    },
  });
}
