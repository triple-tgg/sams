import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRosterMe, getRosterStations, putRosterPreferences } from "./api";
import type { RosterPreferences } from "../common/types";

export const rosterMeKey = ["roster", "me"] as const;
export const rosterStationsKey = ["roster", "stations"] as const;

/** Spec S-01: the frontend may cache /roster/me for 5 minutes */
export const useRosterMe = () => useQuery({ queryKey: rosterMeKey, queryFn: getRosterMe, staleTime: 5 * 60 * 1000 });

export const useRosterStations = () =>
  useQuery({ queryKey: rosterStationsKey, queryFn: getRosterStations, staleTime: 30 * 60 * 1000 });

export const useUpdateRosterPreferences = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (prefs: Partial<RosterPreferences>) => putRosterPreferences(prefs),
    onSuccess: () => qc.invalidateQueries({ queryKey: rosterMeKey }),
  });
};
