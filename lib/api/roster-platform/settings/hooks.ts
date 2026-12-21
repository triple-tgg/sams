/** React Query hooks for the settings pages. Every write reloads all settings data. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rosterStationsKey } from "../me/hooks";

export const settingsKeys = { all: ["roster", "settings"] as const };

/** `key` must name the endpoint and its inputs, e.g. ["profile", stationCode] */
export const useSettings = <R>(key: unknown[], fn: () => Promise<R>, opts: { enabled?: boolean; refetchInterval?: number; keep?: boolean } = {}) =>
  useQuery({ queryKey: [...settingsKeys.all, ...key], queryFn: fn, enabled: opts.enabled, refetchInterval: opts.refetchInterval, placeholderData: opts.keep ? keepPreviousData : undefined });

export function useSettingsWrite<V, R>(fn: (vars: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      for (const queryKey of [settingsKeys.all, rosterStationsKey, ["roster", "dry-run"]]) void qc.invalidateQueries({ queryKey });
    },
  });
}
