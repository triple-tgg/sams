"use client";

/** Presentation mode (prototype 11): the week's workload for a meeting. No people's names. Full screen, printable. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { createPortal } from "react-dom";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronLeft, ChevronRight, Link2, Printer, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { StationPicker, useRosterAccess, useRosterContext } from "@/components/roster";
import { useCreateShareLink, useWeekSummary } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { WeekSummary } from "@/lib/api/roster-platform/flight-roster/types";
import { addDays } from "@/lib/roster/flight-roster/filterQuery";
import { formatStationDateTime } from "@/lib/roster/time";
import { EmptyState, QueryState, StatCard, useApiErrorToast, useFlightView, type FlightViewProps } from "../../_shared";

const SERIES = ["#2563eb", "#0d9488", "#7c3aed", "#c026d3", "#d97706", "#0369a1", "#94a3b8"];
const day = (d: string, f = "ddd D") => formatStationDateTime(`${d}T12:00:00Z`, "UTC", "UTC", f);
const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;

export function PresentationView({ filter, onFilterChange }: FlightViewProps) {
  const t = useTranslations("RosterPlatform.flights.present");
  const { stationCode } = useRosterContext();
  const access = useRosterAccess();
  const { setView } = useFlightView();
  const showError = useApiErrorToast();
  const share = useCreateShareLink();
  const single = !!stationCode && stationCode !== "ALL";
  const range = { stationCode: single ? stationCode : "", dateFrom: filter.dateFrom, dateTo: filter.dateTo };
  const query = useWeekSummary({ ...range, topAirlines: 6 });
  const canShare = access.hasRole("PLANNER") || access.hasRole("STATION_MANAGER") || access.hasRole("EXECUTIVE");

  // Into <body>, so the app's sidebar and header are covered and can be left out of the print
  return createPortal(
    <div id="roster-presentation" className="fixed inset-0 z-[60] overflow-y-auto bg-background p-4 md:p-6 print:static print:overflow-visible">
      <style>{`@media print { body > *:not(#roster-presentation) { display: none !important } }`}</style>
      <div className="mx-auto max-w-[1400px] space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">{t("title", { station: stationCode ?? "—" })}</h1>
            <p className="text-sm text-muted-foreground">{t("week", { range: `${day(filter.dateFrom, "D MMM")} – ${day(filter.dateTo, "D MMM YYYY")}` })}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <StationPicker allowAll={stationCode === "ALL"} />
            <Button type="button" size="icon" variant="outline" aria-label={t("prev")} onClick={() => onFilterChange({ dateFrom: addDays(filter.dateFrom, -7) })}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button type="button" size="icon" variant="outline" aria-label={t("next")} onClick={() => onFilterChange({ dateFrom: addDays(filter.dateFrom, 7) })}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button type="button" size="md" variant="outline" onClick={() => window.print()}>
              <Printer className="mr-1 h-4 w-4" aria-hidden="true" />
              {t("print")}
            </Button>
            {canShare && single && (
              <Button
                type="button"
                size="md"
                variant="outline"
                disabled={share.isPending}
                onClick={() =>
                  share.mutate(
                    { ...range, expiresInDays: 7 },
                    {
                      onSuccess: (link) => {
                        const url = new URL(link.url, window.location.origin).toString();
                        navigator.clipboard.writeText(url).then(
                          () => toast.success(t("copied")),
                          () => toast.info(url),
                        );
                      },
                      onError: showError,
                    },
                  )
                }
              >
                <Link2 className="mr-1 h-4 w-4" aria-hidden="true" />
                {t("share")}
              </Button>
            )}
            <Button type="button" size="md" onClick={() => setView("day")}>
              <X className="mr-1 h-4 w-4" aria-hidden="true" />
              {t("exit")}
            </Button>
          </div>
        </header>
        {!single ? (
          <EmptyState>{t("pickStation")}</EmptyState>
        ) : !query.data ? (
          <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={8} />
        ) : query.data.totals.flights === 0 ? (
          <EmptyState>{t("empty")}</EmptyState>
        ) : (
          <Charts data={query.data} />
        )}
      </div>
    </div>,
    document.body,
  );
}

function Charts({ data }: { data: WeekSummary }) {
  const t = useTranslations("RosterPlatform.flights.present");
  const airlines = data.airlineTotals.map((a) => a.code);
  const daily = data.dailyByAirline.map((d) => ({ day: day(d.date), ...d.byAirline }));
  const hourly = data.hourlyOnGround.average.map((avg, h) => ({
    hour: String(h).padStart(2, "0"),
    avg: Math.round(avg * 10) / 10,
    ...Object.fromEntries(data.hourlyOnGround.perDay.map((d) => [d.date, d.values[h]])),
  }));
  const max = Math.max(1, ...data.hourlyOnGround.perDay.flatMap((d) => d.values));
  // 0–1 is sent as a share, e.g. 0.69
  const share = data.totals.topAirlinesShare <= 1 ? data.totals.topAirlinesShare * 100 : data.totals.topAirlinesShare;
  const insights = data.insights.filter((i) => t.has(`insight.${i.code}`));
  const insightText = (i: WeekSummary["insights"][number]) => {
    const p = { ...i.params } as Record<string, string | number>;
    for (const k of ["hour", "hourFrom", "hourTo"]) if (typeof p[k] === "number") p[k] = hh(p[k] as number);
    if (typeof p.date === "string") p.date = day(p.date, "dddd D MMM");
    return t(`insight.${i.code}`, p);
  };
  const panel = "rounded-lg border border-border bg-card p-4 break-inside-avoid";
  const [hidden, setHidden] = useState<string[]>([]);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={t("flights")} value={data.totals.flights}>
          {t("perDay", { avg: Math.round(data.totals.avgPerDay) })}
        </StatCard>
        <StatCard label={t("airlines")} value={data.totals.airlines}>
          {t("topShare", { share: Math.round(share) })}
        </StatCard>
        <StatCard label={t("maxOnGround")} value={data.maxOnGround?.aircraft ?? "—"}>
          {data.maxOnGround && `${day(data.maxOnGround.date, "ddd D MMM")} ${hh(data.maxOnGround.hour)}`}
        </StatCard>
        <StatCard label={t("dense")} value={data.densePeriod ? `${hh(data.densePeriod.hourFrom)}–${hh(data.densePeriod.hourTo)}` : "—"}>
          {data.densePeriod && t("denseAvg", { avg: Math.round(data.densePeriod.avgAircraft * 10) / 10 })}
        </StatCard>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <section className={panel}>
          <h2 className="mb-2 text-sm font-semibold">{t("daily")}</h2>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={daily}>
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis tickLine={false} axisLine={false} fontSize={12} width={32} />
              <Tooltip />
              <Legend
                wrapperStyle={{ fontSize: 12, cursor: "pointer" }}
                onClick={(e: { dataKey?: unknown }) => {
                  const key = String(e.dataKey);
                  setHidden((h) => (h.includes(key) ? h.filter((x) => x !== key) : [...h, key]));
                }}
              />
              {airlines.map((code, i) => (
                <Bar
                  key={code}
                  dataKey={code}
                  name={`${code === "OTHER" ? t("other") : code} (${data.airlineTotals[i].flights})`}
                  stackId="a"
                  fill={code === "OTHER" ? SERIES[6] : SERIES[i % 6]}
                  hide={hidden.includes(code)}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </section>
        <section className={panel}>
          <h2 className="mb-2 text-sm font-semibold">{t("hourly")}</h2>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={hourly}>
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="hour" tickLine={false} axisLine={false} fontSize={12} interval={1} />
              <YAxis tickLine={false} axisLine={false} fontSize={12} width={32} />
              <Tooltip labelFormatter={(h: string) => `${h}:00`} />
              {data.hourlyOnGround.perDay.map((d) => (
                <Line key={d.date} dataKey={d.date} name={day(d.date)} stroke="#cbd5e1" strokeWidth={1} dot={false} isAnimationActive={false} />
              ))}
              <Line dataKey="avg" name={t("average")} stroke="#1d4ed8" strokeWidth={3} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </section>
        <section className={panel}>
          <h2 className="mb-2 text-sm font-semibold">{t("heatmap")}</h2>
          <div className="space-y-1">
            {data.hourlyOnGround.perDay.map((d) => (
              <div key={d.date} className="flex items-center gap-1">
                <span className="w-14 shrink-0 text-xs">{day(d.date)}</span>
                {d.values.map((v, h) => (
                  <span key={h} className="h-5 flex-1 rounded-sm" style={{ backgroundColor: `rgb(29 78 216 / ${0.05 + (v / max) * 0.9})` }} title={`${day(d.date)} ${hh(h)} · ${v}`} />
                ))}
              </div>
            ))}
            <div className="flex justify-between pl-14 text-[10px] text-muted-foreground">
              <span>00</span>
              <span>06</span>
              <span>12</span>
              <span>18</span>
              <span>24</span>
            </div>
          </div>
        </section>
        {insights.length > 0 && (
          <section className={panel}>
            <h2 className="mb-2 text-sm font-semibold">{t("insights")}</h2>
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              {insights.map((i) => (
                <li key={i.code}>{insightText(i)}</li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </>
  );
}
