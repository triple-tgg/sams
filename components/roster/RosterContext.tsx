"use client";

/**
 * Station and time-display context for Roster Platform pages.
 * - Station: ?station= in the URL, else the user's default station, else the first station.
 * - Time display (LT / UTC): the user's saved preference; changes are saved to /roster/me/preferences.
 * Wrap a page with <RosterPageShell>, which provides this context.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { RosterMe, RosterRole, Station, TimeDisplay } from "@/lib/api/roster-platform/common/types";
import { useRosterMe, useRosterStations, useUpdateRosterPreferences } from "@/lib/api/roster-platform/me/hooks";
import { canDo, hasRole } from "@/lib/roster/access";
import { DEFAULT_TIMEZONE } from "@/lib/roster/time";

interface RosterContextValue {
  me: RosterMe | null;
  stations: Station[];
  station: Station | null;
  stationCode: string | null;
  /** IANA zone of the selected station */
  timezone: string;
  setStationCode: (code: string) => void;
  timeDisplay: TimeDisplay;
  setTimeDisplay: (display: TimeDisplay) => void;
  isLoading: boolean;
  error: unknown;
}

const RosterContext = createContext<RosterContextValue | null>(null);

export function RosterProvider({ children, allowAllStations = false }: { children: ReactNode; allowAllStations?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const meQuery = useRosterMe();
  const stationsQuery = useRosterStations();
  const savePrefs = useUpdateRosterPreferences();

  const me = meQuery.data ?? null;
  const stations = useMemo(() => stationsQuery.data ?? [], [stationsQuery.data]);

  const urlStation = searchParams.get("station");
  const fallbackStation = me?.preferences.defaultStationCode ?? stations[0]?.code ?? null;
  // "ALL" is only meaningful on pages that list every station
  const stationCode =
    urlStation && (stations.some((s) => s.code === urlStation) || (allowAllStations && urlStation === "ALL"))
      ? urlStation
      : fallbackStation;
  const station = stations.find((s) => s.code === stationCode) ?? null;

  const [timeDisplay, setTimeDisplayState] = useState<TimeDisplay>("LT");
  useEffect(() => {
    if (me?.preferences.timeDisplay) setTimeDisplayState(me.preferences.timeDisplay);
  }, [me?.preferences.timeDisplay]);

  const setStationCode = useCallback(
    (code: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("station", code);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const setTimeDisplay = useCallback(
    (display: TimeDisplay) => {
      setTimeDisplayState(display);
      savePrefs.mutate({ timeDisplay: display });
    },
    [savePrefs],
  );

  const value = useMemo<RosterContextValue>(
    () => ({
      me,
      stations,
      station,
      stationCode,
      timezone: station?.timezone ?? DEFAULT_TIMEZONE,
      setStationCode,
      timeDisplay,
      setTimeDisplay,
      isLoading: meQuery.isLoading || stationsQuery.isLoading,
      error: meQuery.error ?? stationsQuery.error,
    }),
    [
      me,
      stations,
      station,
      stationCode,
      setStationCode,
      timeDisplay,
      setTimeDisplay,
      meQuery.isLoading,
      stationsQuery.isLoading,
      meQuery.error,
      stationsQuery.error,
    ],
  );

  return <RosterContext.Provider value={value}>{children}</RosterContext.Provider>;
}

export function useRosterContext(): RosterContextValue {
  const ctx = useContext(RosterContext);
  if (!ctx) throw new Error("useRosterContext must be used inside <RosterPageShell>");
  return ctx;
}

/**
 * Role × station access for buttons. Defaults to the selected station.
 * Use together with useMenuPermission (page / CRUD access from the SAMS menu permissions).
 */
export function useRosterAccess(stationCode?: string | null) {
  const { me, stationCode: selected, isLoading } = useRosterContext();
  const station = stationCode === undefined ? selected : stationCode;
  return useMemo(
    () => ({
      me,
      isLoading,
      /** Permission code from 06 appendix A, e.g. "ASSIGNMENT_EDIT" */
      can: (code: string, ownerRole?: RosterRole | string) => canDo(me, code, station, ownerRole),
      hasRole: (role: RosterRole) => hasRole(me, role, station),
    }),
    [me, isLoading, station],
  );
}
