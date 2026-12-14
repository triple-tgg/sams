"use client";

/** People view (prototype 12a): who works which flight, grouped by station, plus flights nobody covers yet. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Download, Moon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useRosterContext } from "@/components/roster";
import { usePeopleView, useSaveSavedView } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { StaffPosition } from "@/lib/api/roster-platform/flight-roster/types";
import { FAMILY_COLORS } from "@/lib/roster/flight-roster/colors";
import { addDays } from "@/lib/roster/flight-roster/filterQuery";
import { formatStationDateTime, formatStationTime, utcOffsetLabel } from "@/lib/roster/time";
import { EmptyState, QueryState, fieldClass, useApiErrorToast, useExport, useFlightSelection, useRuleText, type FlightViewProps } from "../../_shared";

export function PeopleView({ filter, onFilterChange }: FlightViewProps) {
  const t = useTranslations("RosterPlatform.flights");
  const { stations, timezone, timeDisplay } = useRosterContext();
  const { openFlight } = useFlightSelection();
  const ruleText = useRuleText();
  const exporter = useExport("PEOPLE");
  const showError = useApiErrorToast();
  const saveView = useSaveSavedView();
  const [positions, setPositions] = useState<"" | StaffPosition>("");
  const [restrict, setRestrict] = useState(true);
  const [viewName, setViewName] = useState<string | null>(null);
  const families = filter.aircraftFamilyCodes;

  const query = usePeopleView({
    date: filter.dateFrom,
    stationCodes: filter.stationCodes,
    aircraftTypeCodes: [],
    aircraftFamilyCodes: families,
    positions: positions ? [positions] : [],
    restrictAssignmentsToFilter: restrict,
  });
  const data = query.data;
  const chip = (active: boolean) => cn("h-8 rounded-full border px-3 text-xs font-medium", active ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted");
  const blocks = (data?.stations ?? []).filter((s) => s.staff.length || s.unstaffed.length);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-2">
        <div className="inline-flex items-center">
          <button type="button" aria-label={t("filter.prevDay")} className="rounded p-1.5 hover:bg-muted" onClick={() => onFilterChange({ dateFrom: addDays(filter.dateFrom, -1) })}>
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-1 text-sm font-semibold">{formatStationDateTime(`${filter.dateFrom}T12:00:00Z`, "UTC", "UTC", "ddd D MMM YYYY")}</span>
          <button type="button" aria-label={t("filter.nextDay")} className="rounded p-1.5 hover:bg-muted" onClick={() => onFilterChange({ dateFrom: addDays(filter.dateFrom, 1) })}>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <button type="button" aria-pressed={!families.length} className={chip(!families.length)} onClick={() => onFilterChange({ aircraftFamilyCodes: [] })}>
          {t("filter.tabAll")}
        </button>
        {Object.entries(FAMILY_COLORS).map(([code, c]) => (
          <button
            key={code}
            type="button"
            aria-pressed={families.includes(code)}
            className={chip(families.includes(code))}
            onClick={() => onFilterChange({ aircraftFamilyCodes: families.includes(code) ? families.filter((x) => x !== code) : [...families, code] })}
          >
            {c.label}
          </button>
        ))}
        <select value={positions} onChange={(e) => setPositions(e.target.value as "" | StaffPosition)} aria-label={t("col.position")} className="h-8 rounded-md border border-border bg-card px-2 text-sm">
          <option value="">CS + Mech</option>
          <option value="CS">CS</option>
          <option value="MECH">Mech</option>
        </select>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" className="accent-primary" checked={restrict} onChange={(e) => setRestrict(e.target.checked)} />
          {t("people.restrict")}
        </label>
        <div className="ml-auto flex flex-wrap gap-2">
          {viewName === null ? (
            <Button type="button" size="md" variant="outline" color="secondary" onClick={() => setViewName("")}>
              {t("filter.saveView")}
            </Button>
          ) : (
            <form
              className="flex gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                if (!viewName.trim()) return;
                saveView.mutate(
                  { scope: "PEOPLE", name: viewName.trim(), filter: { aircraftFamilyCodes: families, stationCodes: filter.stationCodes }, isDefault: false, searchAlias: viewName.trim() },
                  {
                    onSuccess: () => {
                      toast.success(t("filter.saved"));
                      setViewName(null);
                    },
                    onError: showError,
                  },
                );
              }}
            >
              <input autoFocus value={viewName} onChange={(e) => setViewName(e.target.value)} placeholder={t("filter.saveViewName")} aria-label={t("filter.saveViewName")} className={cn(fieldClass, "w-36")} />
              <Button type="submit" size="md" disabled={!viewName.trim() || saveView.isPending}>
                {t("save")}
              </Button>
            </form>
          )}
          {exporter.canExport && (
            <Button type="button" size="md" variant="outline" disabled={exporter.isPending} onClick={() => exporter.run(filter)}>
              <Download className="mr-1 h-4 w-4" aria-hidden="true" />
              {t("export")}
            </Button>
          )}
        </div>
      </div>

      {!data ? (
        <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={8} />
      ) : (
        <>
          <p className="text-sm">
            {t("people.summary", { staff: data.summary.staff, flights: data.summary.flights, stations: data.summary.stations })}
            {data.summary.unstaffedFlights > 0 && (
              <button type="button" className="ml-2 font-semibold text-red-700 hover:underline" onClick={() => document.getElementById("people-unstaffed")?.scrollIntoView({ behavior: "smooth", block: "center" })}>
                {t("people.unstaffed", { count: data.summary.unstaffedFlights })}
              </button>
            )}
          </p>
          {blocks.length === 0 && <EmptyState>{t("people.empty")}</EmptyState>}
          {blocks.map((s) => {
            const tz = stations.find((x) => x.code === s.stationCode)?.timezone ?? timezone;
            const time = (v: string) => formatStationTime(v, tz, timeDisplay);
            const firstUnstaffed = blocks.find((b) => b.unstaffed.length)?.stationCode === s.stationCode;
            return (
              <section key={s.stationCode} className="overflow-x-auto rounded-lg border border-border">
                <h2 className="bg-muted/60 px-3 py-2 text-sm">
                  <b>{s.stationCode}</b> · {t("people.stationCount", { staff: s.staffCount, flights: s.flightCount })}
                  {timeDisplay === "LT" && <span className="ml-2 text-xs text-muted-foreground">{utcOffsetLabel(tz)}</span>}
                </h2>
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="w-52 px-3 py-1.5 font-medium">{t("col.name")}</th>
                      <th className="w-28 px-2 py-1.5 font-medium">{t("col.position")}</th>
                      <th className="w-32 px-2 py-1.5 font-medium">{t("col.shift")}</th>
                      <th className="px-2 py-1.5 font-medium">{t("col.assigned")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.staff.map((p) => (
                      <tr key={p.staff.staffId} className="border-t border-border align-top">
                        <td className="px-3 py-2">
                          <span className="font-semibold">{p.staff.shortName}</span>
                          <span className="block text-xs text-muted-foreground">{[p.staff.employeeNo, p.licenseNo].filter(Boolean).join(" · ")}</span>
                        </td>
                        <td className="px-2 py-2 text-xs">{p.positionLabel.replace("CS_", "CS · ").replace(/_/g, "/")}</td>
                        <td className="px-2 py-2 text-xs">{p.shift ? `${p.shift.code} ${p.shift.start}–${p.shift.end}` : "—"}</td>
                        <td className="px-2 py-1.5">
                          <div className="flex flex-wrap gap-1">
                            {p.assignments.map((a) => (
                              <button
                                key={`${a.flightId}-${a.segmentKind}-${a.duty}`}
                                type="button"
                                onClick={() => openFlight(a.flightId)}
                                className={cn("inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted", a.outsideFilter && "border-dashed opacity-60")}
                                title={a.outsideFilter ? t("people.outside") : undefined}
                              >
                                <span className="font-mono">{time(a.start)}</span>
                                <b>{a.label}</b>
                                <span className="text-muted-foreground">{[a.registration, a.aircraftTypeCode].filter(Boolean).join(" · ")}</span>
                                <span className="rounded bg-blue-100 px-1 text-[10px] font-bold text-blue-800">{t(`people.duty.${a.duty}`)}</span>
                                {a.isOvernight && <Moon className="h-3 w-3 text-indigo-600" aria-label={t("flags.overnight")} />}
                              </button>
                            ))}
                            {p.assignments.length === 0 && <span className="text-xs text-muted-foreground">{t("people.noFlights")}</span>}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {s.unstaffed.map((u, i) => (
                      <tr key={`u-${u.flightId}-${i}`} id={firstUnstaffed && i === 0 ? "people-unstaffed" : undefined} className="border-t border-red-200 bg-red-50">
                        <td colSpan={4} className="px-3 py-2 text-sm">
                          <button type="button" className="font-semibold text-red-800 hover:underline" onClick={() => openFlight(u.flightId)}>
                            {t("people.missing", { role: t(`role.${u.missingRequirement.role}`), type: u.missingRequirement.aircraftTypeCode ?? "—" })} · {time(u.start)} {u.label}
                          </button>
                          {u.blockedCandidates.slice(0, 2).map((b) => (
                            <span key={b.staff.staffId} className="ml-2 text-xs text-red-900/80">
                              {b.staff.shortName}: {ruleText(b.reasonRuleCode, b.params)}
                            </span>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
