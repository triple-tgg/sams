"use client";

/** Work days, shifts, hours and fairness per person (prototype 25e). All numbers come from the server. */
import { Fragment, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { DataFreshnessBadge, useRosterContext } from "@/components/roster";
import { useSummary } from "@/lib/api/roster-platform/schedule/hooks";
import type { SummaryRequest, SummaryRow } from "@/lib/api/roster-platform/schedule/types";
import { addDays, dayMonth, hours, isDate, mondayOf, monthLabel, rangeOf, type ScheduleState } from "@/lib/roster/schedule/grid";
import { EmptyState, QueryState, StatCard } from "../../flights/_shared/AssignBits";
import { Notice, Segmented } from "./common";

export function SummaryView({ state, onRange }: { state: ScheduleState; onRange: (from: string) => void }) {
  const t = useTranslations("RosterPlatform.schedule.summary");
  const { stationCode, timezone, timeDisplay } = useRosterContext();
  const month = rangeOf("month", state.anchor);
  const [mode, setMode] = useState<SummaryRequest["range"]["mode"]>("MONTH");
  const [start, setStart] = useState(mondayOf(state.anchor));
  const [end, setEnd] = useState(month.to);
  const range = mode === "MONTH" ? month : { from: start, to: mode === "ROLLING_7D" && isDate(start) ? addDays(start, 6) : end };
  const valid = isDate(range.from) && isDate(range.to) && range.from <= range.to && addDays(range.from, 61) >= range.to;
  const query = useSummary({ stationCode: valid ? (stationCode ?? "") : "", range: { mode, ...range }, versionSelector: "WORKING", groupBy: state.groupBy, filters: state.filters, hours: "PLAN_AND_ACTUAL" });
  const d = query.data;
  const actual = d?.kpis.actualDutyMinutes != null;
  const nameOf = (id?: number) => d?.groups.flatMap((g) => g.rows).find((r) => r.staff?.staffId === id)?.staff?.shortName ?? "";
  const codes = Array.from(new Set(d?.groups.flatMap((g) => g.rows.flatMap((r) => Object.keys(r.shiftCounts).filter((c) => r.shiftCounts[c] > 0))) ?? []));

  const head = [t("col.work"), t("col.off"), t("col.holiday"), ...codes, t("col.leave"), t("col.training"), t("col.consecutive"), t("col.rest"), t("col.plan"), ...(actual ? [t("col.actual")] : []), t("col.net"), t("col.ot"), t("col.max7"), t("col.nights"), t("col.issues"), t("col.notes")];
  const cells = (r: SummaryRow) => {
    const def = d!.definitions;
    const m = r.maxRolling7d;
    const row: { v: React.ReactNode; bad?: boolean }[] = [
      { v: r.workDays }, { v: r.offDays }, { v: r.publicHolidayWorkDays || "—" }, ...codes.map((c) => ({ v: r.shiftCounts[c] ?? 0 })), { v: r.leaveDays || "—" }, { v: r.trainingDays || "—" }, { v: r.maxConsecutiveNights || "—" },
      { v: hours(r.minRestMinutes), bad: r.minRestMinutes !== null && r.minRestMinutes < def.minRestLimitMinutes }, { v: hours(r.plannedDutyMinutes) }, ...(actual ? [{ v: hours(r.actualDutyMinutes) }] : []), { v: hours(r.netMinutes) }, { v: r.otMinutes ? hours(r.otMinutes) : "—" },
      { v: m ? <button type="button" className="whitespace-nowrap hover:underline" onClick={() => onRange(m.from)}>{hours(m.dutyMinutes)} <span className="text-muted-foreground">· {dayMonth(m.from)}–{dayMonth(m.to)}</span></button> : "", bad: !!m && m.dutyMinutes > def.rolling7dLimitMinutes },
      { v: r.nightVsTeamAvg === null ? "" : `${r.nightVsTeamAvg > 0 ? "+" : ""}${r.nightVsTeamAvg}` }, { v: r.ruleViolationCount || "—", bad: r.ruleViolationCount > 0 },
      { v: <span className="whitespace-nowrap text-xs">{r.notes.map((n) => (t.has(`note.${n.code}`) ? t(`note.${n.code}`) : n.code)).join(" · ")}</span> },
    ];
    return row.map((c, i) => <td key={i} className={cn("px-2 py-1 text-right tabular-nums", c.bad && "font-semibold text-red-700")}>{c.v}</td>);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label={t("range")} value={mode} onChange={setMode} options={[{ value: "MONTH", label: t("month", { month: monthLabel(state.anchor) }) }, { value: "ROLLING_7D", label: t("seven") }, { value: "CUSTOM", label: t("custom") }]} />
        {mode !== "MONTH" && <input type="date" aria-label={t("from")} value={start} onChange={(e) => setStart(e.target.value)} className="h-9 rounded-md border border-border bg-card px-2 text-sm" />}
        {mode === "CUSTOM" && <input type="date" aria-label={t("to")} value={end} min={start} onChange={(e) => setEnd(e.target.value)} className="h-9 rounded-md border border-border bg-card px-2 text-sm" />}
        {d?.attendanceSyncedAt && actual && <DataFreshnessBadge syncedAt={d.attendanceSyncedAt} sourceLabel={t("attendance")} timezone={timezone} timeDisplay={timeDisplay} />}
      </div>
      {!valid ? <Notice tone="warn">{t("badRange")}</Notice> : !d ? <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={8} /> : !d.groups.length ? <EmptyState>{t("none")}</EmptyState> : (
        <>
          {!d.periodClosed && <Notice tone="warn">{d.actualsUntil ? t("notClosed", { date: dayMonth(d.actualsUntil) }) : t("planOnly")}</Notice>}
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
            <StatCard label={t("kpi.hours")} value={hours(d.kpis.plannedDutyMinutes)}>{[actual && t("kpi.actual", { hours: hours(d.kpis.actualDutyMinutes) }), t("kpi.net", { hours: hours(d.kpis.netMinutes) })].filter(Boolean).join(" · ")}</StatCard>
            <StatCard label={t("kpi.ot")} value={hours(d.kpis.otMinutes)}>{d.kpis.otTop && t("kpi.otTop", { name: nameOf(d.kpis.otTop.staffId), hours: hours(d.kpis.otTop.otMinutes) })}</StatCard>
            <StatCard label={t("kpi.nights")} value={d.kpis.nightShiftsPerPerson.avg}>{t("kpi.spread", d.kpis.nightShiftsPerPerson)}</StatCard>
            <StatCard label={t("kpi.holiday")} value={d.kpis.publicHolidayWork.personDays}>{d.kpis.publicHolidayWork.dates.map(dayMonth).join(" · ")}</StatCard>
            <StatCard label={t("kpi.issues")} value={d.kpis.ruleViolations.staffCount} tone={d.kpis.ruleViolations.staffCount ? "bad" : undefined}>{d.kpis.ruleViolations.ruleCodes.map((c) => (t.has(`rule.${c}`) ? t(`rule.${c}`) : c)).join(" · ")}</StatCard>
          </div>
          <div className={cn("max-h-[65vh] overflow-auto rounded-lg border border-border", query.isPlaceholderData && "opacity-60")}>
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-muted text-xs">
                <tr><th className="sticky left-0 z-10 bg-muted px-2 py-2 text-left">{t("col.person")}</th>{head.map((h) => <th key={h} className="px-2 py-2 text-right font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>
                {d.groups.map((g) => (
                  <Fragment key={g.groupKey}>
                    <tr className="border-t border-border bg-muted/60 font-semibold"><th className="sticky left-0 whitespace-nowrap bg-muted px-2 py-1 text-left">{g.label} · {g.memberCount}</th>{cells(g.subtotal)}</tr>
                    {g.rows.map((r) => (
                      <tr key={r.staff!.staffId} className={cn("border-t border-border", r.highlight && "bg-orange-50")}>
                        <th className={cn("sticky left-0 whitespace-nowrap px-2 py-1 text-left font-medium", r.highlight ? "bg-orange-50" : "bg-card")}>{r.staff!.shortName}</th>
                        {cells(r)}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">
            {t.has(`otBasis.${d.definitions.otBasis}`) ? t(`otBasis.${d.definitions.otBasis}`) : d.definitions.otBasis} · {t("foot", { limit: hours(d.definitions.rolling7dLimitMinutes), rest: hours(d.definitions.minRestLimitMinutes) })}
          </p>
        </>
      )}
    </div>
  );
}
