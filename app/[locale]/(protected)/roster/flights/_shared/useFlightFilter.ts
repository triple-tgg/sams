"use client";

/**
 * URL-backed state for /roster/flights: the shared FlightFilter, the active view / week mode,
 * and the flight whose detail panel is open. Keeping all of it in the query means views,
 * drilldown links from Today and shared links open the same screen.
 */
import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRosterContext } from "@/components/roster";
import { stationToday } from "@/lib/roster/time";
import {
  applyFilterPatch,
  clearFilterParams,
  filterFromParams,
  parseDate,
  parseView,
  parseWeekMode,
  type FlightView,
  type WeekModeParam,
} from "@/lib/roster/flight-roster/filterQuery";
import type { FlightFilter } from "@/lib/api/roster-platform/flight-roster/types";

/** Reads the latest query at call time so two quick updates do not overwrite each other */
const currentParams = (fallback: URLSearchParams) =>
  typeof window === "undefined" ? new URLSearchParams(fallback.toString()) : new URLSearchParams(window.location.search);

function useReplaceQuery() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return useCallback(
    (update: (params: URLSearchParams) => URLSearchParams | void) => {
      const params = currentParams(searchParams);
      const next = update(params) ?? params;
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );
}

export interface FlightFilterExtras {
  /** The page's anchor date (?date=, else today at the station) */
  date: string;
  /** Today at the selected station */
  today: string;
  /** Clears every filter except view, mode, station and date */
  reset: () => void;
}

/**
 * The shared filter of the Flight Roster, from the URL.
 * `setFilter(patch)` changes only the keys in the patch (dateFrom → ?date=).
 * Station comes from the header picker (?station=) and the time basis from the LT / UTC switch.
 */
export function useFlightFilter(): [FlightFilter, (patch: Partial<FlightFilter>) => void, FlightFilterExtras] {
  const searchParams = useSearchParams();
  const { stationCode, timezone, timeDisplay } = useRosterContext();
  const replace = useReplaceQuery();
  const query = searchParams.toString();
  const today = stationToday(timezone);

  const filter = useMemo(() => {
    const params = new URLSearchParams(query);
    return filterFromParams(params, { stationCode, today, timeBasis: timeDisplay, view: parseView(params) });
  }, [query, stationCode, today, timeDisplay]);

  const setFilter = useCallback((patch: Partial<FlightFilter>) => replace((p) => applyFilterPatch(p, patch)), [replace]);
  const reset = useCallback(() => replace((p) => clearFilterParams(p)), [replace]);
  const date = parseDate(new URLSearchParams(query), today);

  return [filter, setFilter, { date, today, reset }];
}

/** Active view (?view=, default day) and week display (?mode=heatmap|timeline) */
export function useFlightView() {
  const searchParams = useSearchParams();
  const replace = useReplaceQuery();
  const view = parseView(searchParams);
  const mode = parseWeekMode(searchParams);

  const setView = useCallback(
    (next: FlightView) =>
      replace((p) => {
        if (next === "day") p.delete("view");
        else p.set("view", next);
        if (next !== "week") p.delete("mode");
      }),
    [replace],
  );
  const setMode = useCallback(
    (next: WeekModeParam) =>
      replace((p) => {
        if (next === "heatmap") p.delete("mode");
        else p.set("mode", next);
      }),
    [replace],
  );
  return { view, mode, setView, setMode };
}

/** Flight whose detail panel is open (?flight=<id>), so a link can open it directly */
export function useFlightSelection() {
  const searchParams = useSearchParams();
  const replace = useReplaceQuery();
  const raw = Number(searchParams.get("flight"));
  const flightId = Number.isFinite(raw) && raw > 0 ? raw : null;
  const openFlight = useCallback((id: number) => replace((p) => p.set("flight", String(id))), [replace]);
  const closeFlight = useCallback(() => replace((p) => p.delete("flight")), [replace]);
  return { flightId, openFlight, closeFlight };
}

/** Changes several query keys in one step (null removes a key); two separate updates could overwrite each other */
export function useFlightNav() {
  const replace = useReplaceQuery();
  return useCallback(
    (patch: Record<string, string | null>) =>
      replace((p) => {
        for (const [key, value] of Object.entries(patch)) {
          if (value === null) p.delete(key);
          else p.set(key, value);
        }
      }),
    [replace],
  );
}
