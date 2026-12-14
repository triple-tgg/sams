"use client";

/**
 * Shared filter bar of the Flight Roster (prototype "FlightFilterBar", 6a), used by the day,
 * week, table and all-stations views. State lives in the URL (useFlightFilter).
 * Station = the header picker, LT / UTC = the header switch (not repeated here).
 * Counts come from POST /roster/flights/facets for the current filter.
 */
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, RotateCcw, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useFlightFacets } from "@/lib/api/roster-platform/flight-roster/hooks";
import {
  AIRLINE_STATUSES,
  WORK_TYPES,
  type AirlineStatus,
  type ServiceStatus,
  type WorkType,
} from "@/lib/api/roster-platform/flight-roster/types";
import { activeFilterCount, addDays, weekRange } from "@/lib/roster/flight-roster/filterQuery";
import { airlineColor, familyColor } from "@/lib/roster/flight-roster/colors";
import { formatStationDateTime } from "@/lib/roster/time";
import { FacetDropdown } from "./FacetDropdown";
import { useFlightFilter, useFlightView } from "./useFlightFilter";

const fmtDate = (d: string, f: string) => formatStationDateTime(`${d}T12:00:00Z`, "UTC", "UTC", f);

export function FlightFilterBar({
  showDateNav = true,
  showSearch = true,
  className,
}: {
  /** Prev / today / next (a week range in the week view) */
  showDateNav?: boolean;
  showSearch?: boolean;
  className?: string;
}) {
  const t = useTranslations("RosterPlatform.flights");
  const [filter, setFilter, { date, today, reset }] = useFlightFilter();
  const { view } = useFlightView();
  const { data: facets } = useFlightFacets(filter);
  const isWeek = view === "week";

  // Search box: local text, written to the URL after a short pause
  const [q, setQ] = useState(filter.q);
  useEffect(() => setQ(filter.q), [filter.q]);
  useEffect(() => {
    if (q === filter.q) return;
    const id = setTimeout(() => setFilter({ q }), 400);
    return () => clearTimeout(id);
  }, [q, filter.q, setFilter]);

  const step = isWeek ? 7 : 1;
  const range = weekRange(date);
  const dateLabel = isWeek
    ? `${fmtDate(range.dateFrom, "D MMM")} – ${fmtDate(range.dateTo, "D MMM YYYY")}`
    : fmtDate(date, "ddd D MMM YYYY");
  const atToday = isWeek ? today >= range.dateFrom && today <= range.dateTo : date === today;

  const toggleStatus = (s: AirlineStatus) =>
    setFilter({
      airlineStatuses: filter.airlineStatuses.includes(s) ? filter.airlineStatuses.filter((x) => x !== s) : [...filter.airlineStatuses, s],
    });
  const notServicedOn = filter.serviceStatuses.includes("NOT_SERVICED");
  const toggleNotServiced = () =>
    setFilter({
      serviceStatuses: notServicedOn
        ? filter.serviceStatuses.filter((x) => x !== "NOT_SERVICED")
        : ([...filter.serviceStatuses, "NOT_SERVICED"] as ServiceStatus[]),
    });

  const airlineItems = (facets?.airlines ?? []).map((a) => ({
    code: a.code,
    name: a.name,
    flights: a.flights,
    shortFlights: a.shortFlights,
    isMine: a.isMine,
    marker: <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: airlineColor(a.code) }} aria-hidden="true" />,
  }));
  const typeItems = (facets?.aircraftTypes ?? []).map((a) => ({
    code: a.code,
    flights: a.flights,
    shortFlights: a.shortFlights,
    group: familyColor(a.familyCode).label,
    marker: <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: familyColor(a.familyCode).hex }} aria-hidden="true" />,
  }));

  // Filters that usually arrive from a drilldown link: shown as removable chips
  const extraChips = [
    ...filter.phases.map((p) => ({ key: `phase-${p}`, label: `${t("filter.phase")}: ${t(`phase.${p}`)}`, clear: () => setFilter({ phases: filter.phases.filter((x) => x !== p) }) })),
    ...filter.flags.map((f) => ({ key: `flag-${f}`, label: t(`flagName.${f}`), clear: () => setFilter({ flags: filter.flags.filter((x) => x !== f) }) })),
    ...filter.shortRoles.map((r) => ({
      key: `short-${r}`,
      label: t(`filter.shortChip.${r}`, { count: r === "CS" ? (facets?.short.cs ?? 0) : (facets?.short.mech ?? 0) }),
      clear: () => setFilter({ shortRoles: filter.shortRoles.filter((x) => x !== r) }),
    })),
    ...filter.aircraftFamilyCodes.map((f) => ({
      key: `fam-${f}`,
      label: `${t("filter.family")}: ${familyColor(f).label}`,
      clear: () => setFilter({ aircraftFamilyCodes: filter.aircraftFamilyCodes.filter((x) => x !== f) }),
    })),
  ];
  const active = activeFilterCount(filter);

  return (
    <section className={cn("space-y-2 rounded-lg border border-border bg-muted/20 p-2.5", className)} aria-label={t("filter.label")}>
      <div className="flex flex-wrap items-center gap-2">
        {showDateNav && (
          <div className="flex items-center gap-1" role="group" aria-label={t("filter.date")}>
            <button
              type="button"
              onClick={() => setFilter({ dateFrom: addDays(date, -step) })}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card hover:bg-muted"
              aria-label={isWeek ? t("filter.prevWeek") : t("filter.prevDay")}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <label className="relative flex h-9 items-center rounded-md border border-border bg-card px-3 text-sm font-semibold">
              <span>{dateLabel}</span>
              <input
                type="date"
                value={date}
                onChange={(e) => e.target.value && setFilter({ dateFrom: e.target.value })}
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-label={t("filter.date")}
              />
            </label>
            <button
              type="button"
              onClick={() => setFilter({ dateFrom: addDays(date, step) })}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card hover:bg-muted"
              aria-label={isWeek ? t("filter.nextWeek") : t("filter.nextDay")}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            {!atToday && (
              <button type="button" onClick={() => setFilter({ dateFrom: today })} className="h-9 rounded-md border border-border bg-card px-3 text-sm hover:bg-muted">
                {isWeek ? t("filter.thisWeek") : t("filter.today")}
              </button>
            )}
          </div>
        )}

        <FacetDropdown
          label={t("filter.airline")}
          allLabel={t("filter.allAirlines", { count: airlineItems.length })}
          items={airlineItems}
          selected={filter.airlineCodes}
          filter={filter}
          filterKey="airlineCodes"
          onApply={(codes) => setFilter({ airlineCodes: codes })}
          searchPlaceholder={t("filter.searchAirline")}
          columnLabel={t("filter.colAirline")}
        />
        <FacetDropdown
          label={t("filter.aircraftType")}
          allLabel={t("filter.allTypes", { count: typeItems.length })}
          items={typeItems}
          selected={filter.aircraftTypeCodes}
          filter={filter}
          filterKey="aircraftTypeCodes"
          onApply={(codes) => setFilter({ aircraftTypeCodes: codes })}
          searchPlaceholder={t("filter.searchType")}
          columnLabel={t("filter.colType")}
        />

        <label className="flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-2 text-sm">
          <span className="sr-only">{t("filter.work")}</span>
          <select
            value={filter.workTypes[0] ?? ""}
            onChange={(e) => setFilter({ workTypes: e.target.value ? [e.target.value as WorkType] : [] })}
            className="h-full bg-transparent text-sm outline-none"
            aria-label={t("filter.work")}
          >
            <option value="">{t("filter.workAll")}</option>
            {WORK_TYPES.map((w) => (
              <option key={w} value={w}>
                {t(`workType.${w}`)}
                {facets ? ` (${facets.workTypes[w] ?? 0})` : ""}
              </option>
            ))}
          </select>
        </label>

        <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-3 text-sm">
          <input
            type="checkbox"
            checked={filter.shortStaffedOnly}
            onChange={(e) => setFilter({ shortStaffedOnly: e.target.checked })}
            className="h-4 w-4 accent-primary"
          />
          {t("filter.shortOnly")}
          {facets && facets.short.cs + facets.short.mech > 0 && (
            <span className="text-xs font-semibold text-orange-700">
              {t("filter.shortChip.CS", { count: facets.short.cs })} · {t("filter.shortChip.MECH", { count: facets.short.mech })}
            </span>
          )}
        </label>

        {showSearch && (
          <label className="flex h-9 min-w-[180px] flex-1 items-center gap-2 rounded-md border border-border bg-card px-2 sm:max-w-[240px]">
            <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("filter.search")}
              aria-label={t("filter.searchLabel")}
              className="h-full w-full bg-transparent text-sm outline-none"
            />
            {q && (
              <button type="button" onClick={() => setQ("")} aria-label={t("filter.clear")}>
                <X className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              </button>
            )}
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs font-medium text-muted-foreground">{t("filter.flightStatus")}</span>
        {AIRLINE_STATUSES.map((s) => {
          const on = filter.airlineStatuses.includes(s);
          return (
            <button
              key={s}
              type="button"
              aria-pressed={on}
              onClick={() => toggleStatus(s)}
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium",
                on ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-border bg-card text-muted-foreground",
              )}
            >
              {on && <span aria-hidden="true">✓</span>}
              {t(`airlineStatus.${s}`)}
              <span className="tabular-nums opacity-80">{facets?.airlineStatuses[s] ?? 0}</span>
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={notServicedOn}
          onClick={toggleNotServiced}
          className={cn(
            "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium",
            notServicedOn ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-border bg-card text-muted-foreground",
          )}
        >
          {notServicedOn && <span aria-hidden="true">✓</span>}
          {t("filter.notServiced")}
          <span className="tabular-nums opacity-80">{facets?.serviceStatuses.NOT_SERVICED ?? 0}</span>
        </button>

        {extraChips.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={c.clear}
            className="inline-flex h-7 items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 text-xs font-semibold text-primary"
            aria-label={t("filter.remove", { name: c.label })}
          >
            {c.label}
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        ))}

        {active > 0 && (
          <button type="button" onClick={reset} className="ml-auto inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted">
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            {t("filter.reset")}
          </button>
        )}
      </div>
    </section>
  );
}
