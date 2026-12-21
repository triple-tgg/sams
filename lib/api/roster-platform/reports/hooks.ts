/** React Query hooks for the reports. Reports with personal data leave the cache after 5 minutes. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RosterApiError } from "../common/client";

export const reportKeys = { all: ["roster", "reports"] as const };

/** `key` must name the endpoint and its inputs */
export const useReport = <R>(key: unknown[], fn: () => Promise<R>, opts: { enabled?: boolean; keep?: boolean } = {}) =>
  useQuery({
    queryKey: [...reportKeys.all, ...key],
    queryFn: fn,
    enabled: opts.enabled,
    gcTime: 5 * 60 * 1000,
    placeholderData: opts.keep ? keepPreviousData : undefined,
    retry: (n, err) => n < 2 && !(err instanceof RosterApiError && [400, 403, 404].includes(err.status)),
  });

export function useReportWrite<V, R>(fn: (vars: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => void qc.invalidateQueries({ queryKey: [...reportKeys.all, "subscriptions"] }) });
}
