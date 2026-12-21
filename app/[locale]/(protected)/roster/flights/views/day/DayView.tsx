"use client";

/** Flight Roster day view (prototype 7b): summary cards, by aircraft family, hourly strip and one row per aircraft. */
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataFreshnessBadge, useRosterAccess, useRosterContext } from "@/components/roster";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { useDayView } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { StatusCounts } from "@/lib/api/roster-platform/flight-roster/types";
import { dayWindow, packLanes } from "@/lib/roster/flight-roster/timeline";
import { formatStationDateTime, stationToday } from "@/lib/roster/time";
import {
  AircraftTypeSwatch,
  EmptyState,
  FlightBar,
  HourAxis,
  HourlyStrip,
  NowLine,
  QueryState,
  StatCard,
  TimelineLegend,
  useFlightFilter,
  useFlightNav,
  useFlightSelection,
  type FlightViewProps,
} from "../../_shared";
import { AddFlightDialog } from "./AddFlightDialog";

const shortDate = (d: string) => formatStationDateTime(`${d}T12:00:00Z`, "UTC", "UTC", "D MMM");

function StatusChips({ counts }: { counts: StatusCounts }) {
  const t = useTranslations("RosterPlatform.flights.airlineStatus");
  return (
    <span className="flex flex-wrap gap-1">
      {Object.entries(counts)
        .filter(([, n]) => n)
        .map(([status, n]) => (
          <span key={status} className="rounded bg-muted px-1.5 py-px font-medium">
            {t(status)} {n}
          </span>
        ))}
    </span>
  );
}

export function DayView({ filter, onFilterChange }: FlightViewProps) {
  const t = useTranslations("RosterPlatform.flights");
  const { timezone, timeDisplay, stationCode } = useRosterContext();
  const access = useRosterAccess();
  const { canCreate } = useMenuPermission(MENU.FLIGHT_ROSTER);
  const { openFlight } = useFlightSelection();
  const nav = useFlightNav();
  const [, , { reset }] = useFlightFilter();
  const [adding, setAdding] = useState(false);
  const date = filter.dateFrom;
  const query = useDayView(filter, { poll: date === stationToday(timezone) });
  const win = useMemo(() => dayWindow(date, timezone, timeDisplay), [date, timezone, timeDisplay]);
  const data = query.data;

  if (!data) return <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={8} />;
  const { cards } = data;
  const canAdd = canCreate && (access.can("FLIGHT_ADD_PLANNING") || access.can("ASSIGNMENT_EDIT"));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <DataFreshnessBadge syncedAt={data.aogSyncedAt} sourceLabel={t("source.schedule")} timezone={timezone} timeDisplay={timeDisplay} />
        {canAdd && (
          <Button type="button" size="md" onClick={() => setAdding(true)}>
            <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
            {t("addFlight.title")}
          </Button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label={t("day.flights")} value={cards.today.total}>
          <StatusChips counts={cards.today.byAirlineStatus} />
        </StatCard>
        <StatCard
          label={t("day.week", { range: `${shortDate(cards.thisWeek.dateFrom)} – ${shortDate(cards.thisWeek.dateTo)}` })}
          value={cards.thisWeek.total}
          onClick={() => nav({ view: "week" })}
        >
          <StatusChips counts={cards.thisWeek.byAirlineStatus} />
        </StatCard>
        <StatCard label={t("day.customers")} value={cards.customers.airlines}>
          {t("day.customersDetail", { aircraft: cards.customers.aircraft, issues: cards.customers.airlinesWithIssues })}
        </StatCard>
        <StatCard label={t("day.short")} value={cards.short.flights} tone={cards.short.flights ? "bad" : undefined} onClick={() => onFilterChange({ shortStaffedOnly: !filter.shortStaffedOnly })}>
          {t("day.shortDetail", { partial: cards.short.partial, both: cards.short.both })}
        </StatCard>
      </div>

      {data.aircraftRows.length === 0 ? (
        <EmptyState
          action={
            <Button type="button" size="md" variant="outline" onClick={reset}>
              {t("filter.reset")}
            </Button>
          }
        >
          {t("empty")}
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-2 lg:grid-cols-2">
            <section className="overflow-x-auto rounded-lg border border-border">
              <h2 className="px-3 pt-3 text-sm font-semibold">{t("day.byFamily")}</h2>
              <table className="mt-1 w-full text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-1.5 text-left font-medium">{t("col.type")}</th>
                    <th className="px-2 py-1.5 text-right font-medium">{t("col.flights")}</th>
                    <th className="px-2 py-1.5 text-right font-medium">{t("col.aircraft")}</th>
                    <th className="px-2 py-1.5 text-left font-medium">{t("col.peak")}</th>
                    <th className="px-3 py-1.5 text-right font-medium">{t("col.short")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byAircraftFamily.map((f) => (
                    <tr key={f.familyCode} className="border-t border-border">
                      <td className="px-3 py-1.5">
                        <AircraftTypeSwatch familyCode={f.familyCode} />
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{f.flights}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{f.aircraft}</td>
                      <td className="px-2 py-1.5 text-xs">{f.peak ? `${f.peak.hourStart} · ${t("day.aircraft", { count: f.peak.aircraftOnGround })}` : "—"}</td>
                      <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-orange-700">{f.shortFlights || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className="rounded-lg border border-border p-3">
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className="text-sm font-semibold">{t("hourly.label")}</h2>
                {data.hourly.peak && (
                  <span className="text-xs text-muted-foreground">
                    {t("hourly.peak", { hour: `${String(data.hourly.peak.hour).padStart(2, "0")}:00`, count: data.hourly.peak.total })}
                  </span>
                )}
              </div>
              <HourlyStrip buckets={data.hourly.buckets} peakHour={data.hourly.peak?.hour} />
              <HourAxis />
            </section>
          </div>

          <section className="rounded-lg border border-border p-3">
            <div className="overflow-x-auto">
              <div className="min-w-[860px]">
                <div className="flex">
                  <div className="w-20 shrink-0" />
                  <div className="flex-1">
                    <HourAxis />
                  </div>
                </div>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-20 right-0">
                    <NowLine window={win} />
                  </div>
                  {data.aircraftRows.map((a) => (
                    <div key={a.rowKey} className="flex border-t border-border/60">
                      <div className="w-20 shrink-0 truncate py-1.5 pr-2 font-mono text-[11px] text-muted-foreground" title={a.registration ?? undefined}>
                        {a.registration ?? "—"}
                      </div>
                      <div className="min-w-0 flex-1">
                        {packLanes(a.flights).map((lane, i) => (
                          <div key={i} className="relative h-7" style={{ backgroundImage: "linear-gradient(to right, rgb(148 163 184 / 0.18) 1px, transparent 1px)", backgroundSize: `${100 / 24}% 100%` }}>
                            {lane.map((row) => (
                              <FlightBar key={row.flight.flightId} row={row} window={win} onOpen={openFlight} />
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-3">
              <TimelineLegend families={data.byAircraftFamily.map((f) => f.familyCode)} />
            </div>
          </section>
        </>
      )}
      {stationCode && canAdd && <AddFlightDialog open={adding} onOpenChange={setAdding} stationCode={stationCode} date={date} />}
    </div>
  );
}
