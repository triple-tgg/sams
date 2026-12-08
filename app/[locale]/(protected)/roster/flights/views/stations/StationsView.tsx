"use client";

/** All stations (prototype 12): station cards and one table grouped by station or time. Times are each station's LT. */
import { Fragment, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, ChevronRight, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useRosterContext } from "@/components/roster";
import { useFlightSearch, useStationSummary } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { FlightRow, ShortRole } from "@/lib/api/roster-platform/flight-roster/types";
import { flightLabel } from "@/lib/roster/flight-roster/timeline";
import { AircraftTypeSwatch, EmptyState, FlagChips, QueryState, TimeCell, useExport, useFlightNav, useFlightSelection, type FlightViewProps } from "../../_shared";

const PER_PAGE = 100;

export function StationsView({ filter, onFilterChange }: FlightViewProps) {
  const t = useTranslations("RosterPlatform.flights");
  const { stations, timezone, setStationCode } = useRosterContext();
  const { openFlight } = useFlightSelection();
  const nav = useFlightNav();
  const exporter = useExport("STATIONS");
  const [groupBy, setGroupBy] = useState<"STATION" | "TIME">("STATION");
  const [closed, setClosed] = useState<string[]>([]);
  // The page number belongs to one filter; a new filter starts at page 1
  const filterKey = JSON.stringify([filter, groupBy]);
  const [paging, setPaging] = useState({ key: filterKey, page: 1 });
  const page = paging.key === filterKey ? paging.page : 1;
  const setPage = (p: number) => setPaging({ key: filterKey, page: p });

  const summary = useStationSummary(filter);
  const query = useFlightSearch({ filter, groupBy, include: ["assignees"], page, perPage: PER_PAGE, sort: groupBy === "STATION" ? [{ field: "stationCode", dir: "asc" }, { field: "sta", dir: "asc" }] : [{ field: "sta", dir: "asc" }] });
  const tzOf = (code: string) => stations.find((s) => s.code === code)?.timezone ?? timezone;
  const toggleShort = (r: ShortRole) => onFilterChange({ shortRoles: filter.shortRoles.includes(r) ? filter.shortRoles.filter((x) => x !== r) : [...filter.shortRoles, r] });
  const short = (cs: number | null, mech: number | null) =>
    cs || mech ? <span className="text-red-700">{t("week.dayShort", { cs: cs ?? 0, mech: mech ?? 0 })}</span> : <span className="text-emerald-700">{t("staffing.status.COVERED")}</span>;

  const names = (row: FlightRow, cs: boolean) => {
    const list = row.assignees.filter((a) => (a.role === "B1" || a.role === "B2") === cs).map((a) => a.staff.shortName);
    const need = cs ? row.staffing.cs.required : row.staffing.mech.required;
    const have = cs ? row.staffing.cs.assigned : row.staffing.mech.assigned + row.staffing.mech.csAsMech;
    return (
      <>
        {[...new Set(list)].join(", ") || (need ? "" : "—")}
        {have < need && !row.flags.isCancelled && !row.flags.isNotServiced && (
          <span className="ml-1 rounded bg-orange-100 px-1 text-xs font-bold text-orange-800">
            {have}/{need}
          </span>
        )}
      </>
    );
  };

  return (
    <div className="space-y-3">
      {summary.data ? (
        <div className="flex gap-2 overflow-x-auto pb-1">
          <div className="min-w-[160px] rounded-lg border-2 border-primary p-3">
            <p className="text-xs font-semibold">{t("views.stations")}</p>
            <p className="text-xl font-bold">{summary.data.all.flights}</p>
            <p className="text-xs">{short(summary.data.all.shortCs, summary.data.all.shortMech)}</p>
          </div>
          {summary.data.stations.map((s) => (
            <button
              key={s.stationCode}
              type="button"
              disabled={s.status !== "ACTIVE"}
              onClick={() => setStationCode(s.stationCode)}
              className="min-w-[140px] rounded-lg border border-border p-3 text-left enabled:hover:bg-muted/50 disabled:opacity-60"
            >
              <p className="text-xs font-semibold">
                {s.stationCode} <span className="font-normal text-muted-foreground">{s.name}</span>
              </p>
              <p className="text-xl font-bold">{s.flights ?? "—"}</p>
              <p className="text-xs">{s.status === "ACTIVE" ? short(s.shortCs, s.shortMech) : t(`stations.status.${s.status}`)}</p>
            </button>
          ))}
        </div>
      ) : (
        <QueryState isError={summary.isError} onRetry={() => void summary.refetch()} rows={2} />
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(["CS", "MECH"] as const).map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={filter.shortRoles.includes(r)}
            onClick={() => toggleShort(r)}
            className={cn("h-8 rounded-full border border-orange-300 px-3 text-xs font-semibold text-orange-700", filter.shortRoles.includes(r) && "ring-2 ring-primary/40")}
          >
            {t(`filter.shortChip.${r}`, { count: (r === "CS" ? summary.data?.all.shortCs : summary.data?.all.shortMech) ?? 0 })}
          </button>
        ))}
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t("stations.groupBy")}</span>
          <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as "STATION" | "TIME")} className="h-8 rounded-md border border-border bg-card px-2">
            <option value="STATION">{t("col.station")}</option>
            <option value="TIME">{t("col.time")}</option>
          </select>
        </label>
        {exporter.canExport && (
          <Button type="button" size="md" variant="outline" className="ml-auto" disabled={exporter.isPending} onClick={() => exporter.run(filter)}>
            <Download className="mr-1 h-4 w-4" aria-hidden="true" />
            {t("export")}
          </Button>
        )}
      </div>

      {!query.data ? (
        <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={8} />
      ) : query.data.groups.length === 0 ? (
        <EmptyState>{t("empty")}</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[960px] text-sm">
            <thead className="bg-muted/50 text-left text-[11px] uppercase text-muted-foreground">
              <tr>
                {(["station", "flight", "reg", "route", "type", "sta", "std", "cs", "mech"] as const).map((c) => (
                  <th key={c} className="px-2 py-2 font-semibold">
                    {t(`col.${c}`)}
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {query.data.groups.map((g) => {
                const open = !closed.includes(g.key);
                return (
                  <Fragment key={g.key}>
                    <tr className="bg-muted/60">
                      <td colSpan={10} className="px-3 py-1.5 text-xs">
                        <button type="button" aria-expanded={open} onClick={() => setClosed((c) => (open ? [...c, g.key] : c.filter((k) => k !== g.key)))} className="inline-flex items-center gap-1">
                          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                          <b>{g.key}</b> · {t("week.dayFlights", { count: g.count })} {g.rows.length < g.count && `(${t("stations.showing", { count: g.rows.length })})`} · {short(g.short.cs, g.short.mech)}
                        </button>
                      </td>
                    </tr>
                    {open &&
                      g.rows.map((row) => {
                        const f = row.flight;
                        return (
                          <tr key={f.flightId} className={cn("border-t border-border hover:bg-muted/30", row.flags.isCancelled && "opacity-60")}>
                            <td className="px-2 py-1.5 font-semibold">{f.stationCode}</td>
                            <td className="px-2 py-1.5">
                              <button type="button" className="font-semibold hover:underline" onClick={() => openFlight(f.flightId)}>
                                {flightLabel(f)}
                              </button>{" "}
                              <FlagChips flags={row.flags} />
                            </td>
                            <td className="px-2 py-1.5 font-mono text-xs">{f.registration ?? "—"}</td>
                            <td className="whitespace-nowrap px-2 py-1.5 text-xs">{[row.routeFrom, f.stationCode, row.routeTo].filter(Boolean).join(" → ")}</td>
                            <td className="px-2 py-1.5">
                              <AircraftTypeSwatch familyCode={row.aircraftFamilyCode} typeCode={f.aircraftTypeCodes.join(" / ")} />
                            </td>
                            <td className="px-2 py-1.5">
                              <TimeCell scheduled={f.sta} estimated={f.eta} actual={f.ata} timezone={tzOf(f.stationCode)} />
                            </td>
                            <td className="px-2 py-1.5">
                              <TimeCell scheduled={f.std} estimated={f.etd} actual={f.atd} timezone={tzOf(f.stationCode)} />
                            </td>
                            <td className="px-2 py-1.5 text-xs">{names(row, true)}</td>
                            <td className="px-2 py-1.5 text-xs">{names(row, false)}</td>
                            <td className="px-2 py-1.5">
                              <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => nav({ station: f.stationCode, view: null })}>
                                {t("open")}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {query.data && query.data.total > PER_PAGE && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            {t("prev")}
          </Button>
          {t("pageOf", { page, total: Math.ceil(query.data.total / PER_PAGE) })}
          <Button type="button" size="sm" variant="outline" disabled={page * PER_PAGE >= query.data.total} onClick={() => setPage(page + 1)}>
            {t("next")}
          </Button>
        </div>
      )}
    </div>
  );
}
