"use client";

/** Flight Roster week view: heatmap (prototype 8) and timeline (prototype 10), chosen by ?mode=. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRosterContext } from "@/components/roster";
import { useWeekView } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { CellCoverage, WeekCellMetric, WeekDay, WeekView as WeekData } from "@/lib/api/roster-platform/flight-roster/types";
import { dayWindow, packLanes } from "@/lib/roster/flight-roster/timeline";
import { formatStationDateTime, stationToday } from "@/lib/roster/time";
import { addDays } from "@/lib/roster/flight-roster/filterQuery";
import { EmptyState, FlightBar, HourAxis, HourlyStrip, NowLine, QueryState, StatCard, TimelineLegend, useFlightNav, useFlightSelection, useFlightView, type ColorBy, type FlightViewProps } from "../../_shared";

const METRICS: WeekCellMetric[] = ["AIRCRAFT_ON_GROUND", "CS_REQUIRED", "MECH_REQUIRED"];
const COVERAGES: CellCoverage[] = ["COVERED", "PARTIAL", "SEVERE", "NOT_YET_PLANNED"];
const CELL_CLASS: Record<CellCoverage, string> = {
  COVERED: "bg-emerald-100 text-emerald-900",
  PARTIAL: "bg-orange-200 text-orange-900",
  SEVERE: "bg-red-300 text-red-950",
  NOT_YET_PLANNED: "bg-slate-100 text-slate-600",
};
const dayName = (d: string) => formatStationDateTime(`${d}T12:00:00Z`, "UTC", "UTC", "ddd D MMM");
const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;

export function WeekView({ filter, onFilterChange }: FlightViewProps) {
  const t = useTranslations("RosterPlatform.flights");
  const { mode } = useFlightView();
  const [metric, setMetric] = useState<WeekCellMetric>("AIRCRAFT_ON_GROUND");
  const query = useWeekView({ filter, mode: mode === "timeline" ? "TIMELINE" : "HEATMAP", cellMetric: metric });
  const data = query.data;
  if (!data) return <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={8} />;
  const { cards } = data;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label={t("week.flights")} value={cards.flights.total}>
          {t("week.airlines", { count: cards.flights.airlines })}
        </StatCard>
        <StatCard label={t("week.shortCs")} value={cards.shortCs48h.count} tone={cards.shortCs48h.count ? "bad" : undefined} onClick={() => onFilterChange({ shortRoles: ["CS"] })}>
          {t("week.notPlanned", { count: cards.shortCs48h.notYetPlanned })}
        </StatCard>
        <StatCard label={t("week.shortMech")} value={cards.shortMech48h.count} tone={cards.shortMech48h.count ? "bad" : undefined} onClick={() => onFilterChange({ shortRoles: ["MECH"] })}>
          {t("week.notPlanned", { count: cards.shortMech48h.notYetPlanned })}
        </StatCard>
        <StatCard label={t("week.incomplete")} value={cards.dataIncomplete.count} tone={cards.dataIncomplete.count ? "warn" : undefined} onClick={() => onFilterChange({ flags: ["DATA_INCOMPLETE"] })} />
      </div>
      {cards.flights.total === 0 ? (
        <EmptyState>{t("empty")}</EmptyState>
      ) : mode === "timeline" ? (
        <Timeline days={data.days} />
      ) : (
        <>
          <Heatmap days={data.days} metric={metric} onMetric={setMetric} />
          <Insights insights={data.insights} />
        </>
      )}
    </div>
  );
}

function useOpenDay() {
  const nav = useFlightNav();
  return (date: string) => nav({ date, view: null, mode: null });
}

function DayState({ day }: { day: WeekDay }) {
  const t = useTranslations("RosterPlatform.flights.week");
  if (day.staffingState === "ALL_COVERED") return <span className="text-emerald-700">{t("allCovered")}</span>;
  if (day.staffingState === "NOT_YET_PLANNED") return <span>{t("dayNotPlanned")}</span>;
  return <span className="text-red-700">{t("dayShort", { cs: day.short.cs, mech: day.short.mech })}</span>;
}

function Heatmap({ days, metric, onMetric }: { days: WeekDay[]; metric: WeekCellMetric; onMetric: (m: WeekCellMetric) => void }) {
  const t = useTranslations("RosterPlatform.flights");
  const { timezone, timeDisplay } = useRosterContext();
  const openDay = useOpenDay();
  const nowHour = Number(formatStationDateTime(new Date().toISOString(), timezone, timeDisplay, "H"));
  return (
    <section className="rounded-lg border border-border p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap overflow-hidden rounded-md border border-border" role="group" aria-label={t("week.metricLabel")}>
          {METRICS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={metric === m}
              onClick={() => onMetric(m)}
              className={cn("h-8 px-3 text-xs font-medium", metric === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
            >
              {t(`week.metric.${m}`)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          {COVERAGES.map((c) => (
            <span key={c} className="inline-flex items-center gap-1.5">
              <span className={cn("h-3 w-4 rounded-sm", CELL_CLASS[c])} />
              {t(`week.coverage.${c}`)}
            </span>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-separate border-spacing-0.5 text-center text-[11px]">
          <thead className="font-mono text-[10px] text-muted-foreground">
            <tr>
              <th className="w-36" />
              {Array.from({ length: 24 }, (_, h) => (
                <th key={h} className="font-normal">
                  {String(h).padStart(2, "0")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <th className="text-left font-normal">
                  <button type="button" onClick={() => openDay(d.date)} className="text-left hover:underline">
                    <span className="block whitespace-nowrap text-xs font-semibold">
                      {dayName(d.date)}
                      {d.isToday && <span className="ml-1 text-primary">· {t("filter.today")}</span>}
                    </span>
                    <span className="block whitespace-nowrap text-[10px] text-muted-foreground">
                      {t("week.dayFlights", { count: d.flights })} · <DayState day={d} />
                    </span>
                  </button>
                </th>
                {d.cells.map((c) => (
                  <td key={c.hour} className="p-0">
                    <button
                      type="button"
                      onClick={() => openDay(d.date)}
                      title={`${dayName(d.date)} ${hh(c.hour)} · ${c.value} · ${t(`week.coverage.${c.coverage}`)}`}
                      className={cn("h-9 w-full rounded-sm tabular-nums", c.value ? CELL_CLASS[c.coverage] : "bg-muted/40 text-muted-foreground/50", d.isToday && c.hour === nowHour && "ring-2 ring-blue-600")}
                    >
                      {c.value || ""}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Insights({ insights }: { insights: WeekData["insights"] }) {
  const t = useTranslations("RosterPlatform.flights.week");
  const openDay = useOpenDay();
  const peak = insights.weeklyPeak;
  return (
    <div className="grid gap-2 md:grid-cols-3">
      <section className="rounded-lg border border-border p-3 text-sm">
        <h2 className="mb-1 font-semibold">{t("peakTitle")}</h2>
        <p className="text-muted-foreground">
          {peak ? t("peakText", { from: hh(peak.hourFrom), to: hh(peak.hourTo), max: peak.maxAircraft, at: `${dayName(peak.at.date)} ${hh(peak.at.hour)}`, cs: peak.csRequiredAtMax }) : "—"}
        </p>
      </section>
      <section className="rounded-lg border border-border p-3 text-sm">
        <h2 className="mb-1 font-semibold">{t("firstTitle")}</h2>
        {insights.mustStaffFirst.length === 0 && <p className="text-muted-foreground">{t("firstNone")}</p>}
        <ul className="space-y-1">
          {insights.mustStaffFirst.map((m, i) => (
            <li key={i}>
              <button type="button" className="text-left text-primary hover:underline" onClick={() => openDay(m.date)}>
                {dayName(m.date)} {hh(m.hourFrom)}–{hh(m.hourTo)}
              </button>{" "}
              <span className="text-red-700">{t("dayShort", { cs: m.shortCs, mech: m.shortMech })}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="rounded-lg border border-border p-3 text-sm">
        <h2 className="mb-1 font-semibold">{t("capacityTitle")}</h2>
        {insights.shiftCapacity.length === 0 && <p className="text-muted-foreground">—</p>}
        {insights.shiftCapacity.map((c) => (
          <p key={c.shiftCode} className="text-muted-foreground">
            {t("capacityText", { shift: c.shiftCode, cs: c.cs, short: c.shortfallAtPeak, nights: c.nightsAffected, total: c.nightsTotal })}
          </p>
        ))}
      </section>
    </div>
  );
}

function Timeline({ days }: { days: WeekDay[] }) {
  const t = useTranslations("RosterPlatform.flights");
  const { timezone, timeDisplay } = useRosterContext();
  const { openFlight } = useFlightSelection();
  const today = stationToday(timezone);
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const [colorBy, setColorBy] = useState<ColorBy>("type");
  const [strip, setStrip] = useState(true);
  const [labels, setLabels] = useState(true);
  // Today and tomorrow start open; a week without them opens its first day
  const inWeek = days.some((d) => d.date === today);
  const isOpen = (d: WeekDay, i: number) => toggled[d.date] ?? (inWeek ? d.date === today || d.date === addDays(today, 1) : i === 0);
  const families = [...new Set(days.flatMap((d) => d.rows.flatMap((r) => (r.aircraftFamilyCode ? [r.aircraftFamilyCode] : []))))].sort();

  return (
    <section className="space-y-3 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2">
          <span className="text-muted-foreground">{t("week.colorBy")}</span>
          <select value={colorBy} onChange={(e) => setColorBy(e.target.value as ColorBy)} className="h-8 rounded-md border border-border bg-card px-2">
            <option value="type">{t("filter.aircraftType")}</option>
            <option value="airline">{t("filter.airline")}</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={strip} onChange={(e) => setStrip(e.target.checked)} className="accent-primary" />
          {t("hourly.label")}
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} className="accent-primary" />
          {t("week.showLabels")}
        </label>
      </div>
      <div className="overflow-x-auto">
        <div className="min-w-[860px] space-y-1">
          {days.map((d, i) => {
            const open = isOpen(d, i);
            const win = dayWindow(d.date, timezone, timeDisplay);
            return (
              <div key={d.date} className="rounded-md border border-border">
                <button type="button" aria-expanded={open} onClick={() => setToggled((p) => ({ ...p, [d.date]: !open }))} className="flex w-full items-center gap-2 bg-muted/40 px-3 py-2 text-left text-sm">
                  {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  <b>{dayName(d.date)}</b>
                  {d.isToday && <span className="text-xs font-semibold text-primary">{t("filter.today")}</span>}
                  <span className="text-xs text-muted-foreground">
                    {t("week.dayFlights", { count: d.flights })}
                    {d.peak && ` · ${t("hourly.peak", { hour: hh(d.peak.hour), count: d.peak.aircraftOnGround })}`} · <DayState day={d} />
                  </span>
                </button>
                {open && (
                  <div className="p-2">
                    {strip && <HourlyStrip buckets={d.hourlyByFamily} peakHour={d.peak?.hour} height={48} />}
                    <HourAxis />
                    <div className="relative">
                      <NowLine window={win} />
                      {packLanes(d.rows).map((lane, k) => (
                        <div key={k} className="relative h-7">
                          {lane.map((row) => (
                            <FlightBar key={row.flight.flightId} row={row} window={win} colorBy={colorBy} showLabel={labels} onOpen={openFlight} />
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <TimelineLegend families={families} colorBy={colorBy} />
    </section>
  );
}
