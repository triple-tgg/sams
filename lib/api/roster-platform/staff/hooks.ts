/** React Query hooks for the staff pages. Personal data leaves the cache after 5 minutes. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RosterApiError } from "../common/client";

export const staffKeys = { all: ["roster", "staff-platform"] as const };

/** `key` must name the endpoint and its inputs */
export const useStaff = <R>(key: unknown[], fn: () => Promise<R>, opts: { enabled?: boolean; keep?: boolean } = {}) =>
  useQuery({
    queryKey: [...staffKeys.all, ...key],
    queryFn: fn,
    enabled: opts.enabled,
    gcTime: 5 * 60 * 1000,
    placeholderData: opts.keep ? keepPreviousData : undefined,
    // No access and not found do not change by asking again
    retry: (n, err) => n < 2 && !(err instanceof RosterApiError && [403, 404].includes(err.status)),
  });

export function useStaffWrite<V, R>(fn: (vars: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => void qc.invalidateQueries({ queryKey: staffKeys.all }) });
}
