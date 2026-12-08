"use client";

/** Trend (prototype 21b): flights against CS and Mech by month, and the customers behind a change. */
import { Fragment, useState, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import * as api from "@/lib/api/roster-platform/manpower/api";
import { useManpower } from "@/lib/api/roster-platform/manpower/hooks";
import type * as T from "@/lib/api/roster-platform/manpower/types";
import { EmptyState, fieldClass } from "../../../flights/_shared/AssignBits";
import { useFlightNav } from "../../../flights/_shared/useFlightFilter";
import { Num, ReportTable } from "../../../reports/_shared/common";
import { Card, Notice, Segmented } from "../../../schedule/_shared/common";
import { Tag, fullDay } from "../../../settings/_shared/common";
import { Loaded, StatCards, useHref, useStationScope } from "../../../staff/_shared/common";
import { isMonth, shortYm, useMpLabel, useMpMenu, useParam, ym } from "./common";

const FIELD: Record<T.Compare, keyof T.TrendChange> = { PREV_MONTH: "prevMonthPct", PREV_YEAR: "prevYearPct", AVG_3M: "avg3mPct" };
const pctText = (v: number | null) => (v === null ? "" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}%`);

export function TrendTab({ plan }: { plan: T.ManpowerPlan }) {
  const t = useTranslations("RosterPlatform.manpower.trend");
  const nav = useFlightNav();
  const href = useHref();
  const menu = useMpMenu();
  const { station } = useStationScope();
  const [rawFrom, rawTo, rawCmp, rawCount] = [useParam("from"), useParam("to"), useParam("compare"), useParam("count")];
  const from = isMonth(rawFrom) ? rawFrom : plan.horizonFrom;
  const to = isMonth(rawTo) ? rawTo : `${plan.planYear}-12`;
  const compare: T.Compare = rawCmp === "PREV_YEAR" || rawCmp === "AVG_3M" ? rawCmp : "PREV_MONTH";
  const countMode: T.CountMode = rawCount === "CURRENT_ONLY" ? rawCount : "CURRENT_AND_DISCUSSING";
  const stationCode = station || "ALL";
  const valid = from <= to && Number(to.slice(0, 4)) - Number(from.slice(0, 4)) <= 2;
  // The server sends every comparison, so `compare` does not reload
  const q = useManpower(["trend", stationCode, from, to, countMode], () => api.getTrend({ stationCode, from, to, countMode, compare }), { keep: true, enabled: valid });
  const file = useManpower(["plan-file-status"], api.getPlanFileStatus);
  const [picked, setMonth] = useState<string | null>(null);
  const importLink = href("/roster/manpower/planning/production-plan");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5"><input type="month" aria-label={t("from")} value={from} onChange={(e) => nav({ from: e.target.value || null })} className={cn(fieldClass, "w-36 sm:w-40")} />–<input type="month" aria-label={t("to")} value={to} onChange={(e) => nav({ to: e.target.value || null })} className={cn(fieldClass, "w-36 sm:w-40")} /></span>
        <Segmented label={t("compare")} value={compare} onChange={(v) => nav({ compare: v })} options={(["PREV_MONTH", "PREV_YEAR", "AVG_3M"] as const).map((v) => ({ value: v, label: t(`vs.${v}`) }))} />
        <Segmented label={t("count")} value={countMode} onChange={(v) => nav({ count: v })} options={(["CURRENT_AND_DISCUSSING", "CURRENT_ONLY"] as const).map((v) => ({ value: v, label: t(`mode.${v}`) }))} />
        <Link href={importLink} className="ml-auto text-sm font-medium text-primary hover:underline">{t(menu.canCreate && file.data?.canImport ? "import" : "versions")}</Link>
      </div>
      {file.data?.isStale && file.data.daysSinceLastImport !== null && <Notice tone="warn">{t("stale", { days: file.data.daysSinceLastImport, limit: file.data.staleThresholdDays })}</Notice>}
      {!valid ? <Notice tone="warn">{t("badPeriod")}</Notice> : (
        <Loaded q={q} rows={8}>
          {(d) => {
            if (!d.productionPlan) return <EmptyState action={menu.canCreate && file.data?.canImport && <Link href={importLink} className="font-medium text-primary hover:underline">{t("import")}</Link>}>{t("noFile")}</EmptyState>;
            const month = d.months.find((m) => m.month === picked) ?? d.months.find((m) => m.month === d.insights[0]?.linkMonth) ?? d.months[0];
            return month ? <TrendBody d={d} month={month} field={FIELD[compare]} pick={setMonth} picked={picked} scope={{ stationCode, from, to, countMode }} /> : <EmptyState>{t("noFile")}</EmptyState>;
          }}
        </Loaded>
      )}
    </div>
  );
}

function TrendBody({ d, month: m, field, pick, picked, scope }: { d: T.Trend; month: T.TrendMonth; field: keyof T.TrendChange; pick: (m: string | null) => void; picked: string | null; scope: { stationCode: string; from: string; to: string; countMode: T.CountMode } }) {
  const t = useTranslations("RosterPlatform.manpower.trend");
  const insight = useMpLabel("insight");
  const nav = useFlightNav();
  const change = (k: T.TrendMetric) => pctText(m.change[k][field]);
  const customers = useManpower(["trend-customers", scope, picked], () => api.getTrendCustomers({ ...scope, month: picked }), { keep: true });
  const n = (v: number) => v.toLocaleString("en-US");
  const cell = (x: T.TrendMonth, k: T.TrendMetric, text: string) => {
    const p = x.change[k][field];
    return <td key={x.month} className={cn("text-right tabular-nums", p !== null && Math.abs(p) > d.highlightPct && "bg-orange-100")}>{text}<span className="block text-[11px] text-muted-foreground">{pctText(p)}</span></td>;
  };
  const row = (label: string, body: (x: T.TrendMonth) => ReactNode, sub = false) => <tr><th scope="row" className={cn("sticky left-0 z-10 min-w-40 border-t border-border bg-card px-3 py-2 text-left", sub ? "pl-6 text-xs font-normal text-muted-foreground" : "font-medium")}>{label}</th>{d.months.map((x) => <Fragment key={x.month}>{body(x)}</Fragment>)}</tr>;
  const plain = (x: T.TrendMonth, v: ReactNode) => <td key={x.month} className="text-right text-xs tabular-nums text-muted-foreground">{v}</td>;
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">{t("fromFile", { date: fullDay(d.productionPlan!.effectiveLabel) })} · {t("notCounted")}</p>
      <StatCards items={[{ label: t("kpi.flights", { month: ym(m.month) }), value: n(m.flights.total), hint: [change("flights"), t("kpi.split", { current: n(m.flights.current), discussing: n(m.flights.discussing) })].filter(Boolean).join(" · ") }, { label: "CS", value: m.cs.value, hint: [change("cs"), m.cs.isEstimated && t("estimated")].filter(Boolean).join(" · ") }, { label: "Mech", value: m.mech.value, hint: [change("mech"), m.mech.isEstimated && t("estimated")].filter(Boolean).join(" · ") }, { label: t("kpi.perCs"), value: m.flightsPerCs, hint: change("flightsPerCs") }, { label: t("kpi.perMech"), value: m.flightsPerMech, hint: change("flightsPerMech") }]} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Chart d={d} picked={m.month} pick={pick} />
        <Card title={t("notes")}>
          <ul className="space-y-2 text-sm">{d.insights.map((i) => <li key={i.code}>{insight(i.code, i.params)} {i.linkMonth && <button type="button" className="font-medium text-primary hover:underline" onClick={() => pick(i.linkMonth!)}>{t("see", { month: ym(i.linkMonth) })}</button>}</li>)}</ul>
          <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => nav({ tab: "plan" })}>{t("toPlan")}</button>
        </Card>
      </div>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{t("table")}</h2>
        <div className="relative overflow-x-auto rounded-md border border-border">
          <table className="w-full border-separate border-spacing-0 text-sm [&_td]:whitespace-nowrap [&_td]:border-t [&_td]:border-border [&_td]:px-2 [&_td]:py-1.5">
            <thead className="text-xs text-muted-foreground"><tr><th scope="col" className="sticky left-0 z-10 bg-muted px-3 py-2 text-left">{t("metric")}</th>{d.months.map((x) => <th key={x.month} scope="col" className="bg-muted px-2 text-right"><button type="button" aria-pressed={picked === x.month} className={cn("font-medium hover:underline", picked === x.month && "text-primary")} onClick={() => pick(picked === x.month ? null : x.month)}>{ym(x.month)}</button></th>)}</tr></thead>
            <tbody>
              {row(t("row.flights"), (x) => cell(x, "flights", n(x.flights.total)))}
              {row(t("row.current"), (x) => plain(x, n(x.flights.current)), true)}
              {scope.countMode !== "CURRENT_ONLY" && row(t("row.discussing"), (x) => plain(x, n(x.flights.discussing)), true)}
              {row(t("row.perDay"), (x) => cell(x, "flightsPerDay", String(x.flightsPerDay)))}
              {row(t("row.cs"), (x) => cell(x, "cs", String(x.cs.value)))}
              {row(t("row.mech"), (x) => cell(x, "mech", String(x.mech.value)))}
              {row(t("row.perCs"), (x) => cell(x, "flightsPerCs", String(x.flightsPerCs)))}
              {row(t("row.perMech"), (x) => cell(x, "flightsPerMech", String(x.flightsPerMech)))}
              {row(t("row.required"), (x) => plain(x, `${x.required.cs} / ${x.required.mech}`), true)}
              {row(t("row.actions"), (x) => plain(x, `${x.plannedActions.hire} / ${x.plannedActions.typeCourse} / ${x.plannedActions.rotateNet}`), true)}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">{t("legend", { pct: d.highlightPct })} {t("total", { flights: n(d.yearTotal.flights), before: n(d.yearTotal.prevYearFlights), pct: pctText(d.yearTotal.changePct) })}</p>
      </section>
      <Loaded q={customers}>
        {(list) => (
          <ReportTable title={picked ? t("customersIn", { month: ym(picked) }) : t("customers")} head={[[t("airline")], [t("status")], [t("types")], [t("what")], [t("row.flights"), true]]}>
            {list.map((c) => <tr key={c.airlineCode} className={cn(!c.counted && "text-muted-foreground")}><td>{c.airlineName} <span className="text-xs text-muted-foreground">{c.airlineCode}</span></td><td><AirlineTag status={c.airlineStatus} /></td><td>{c.aircraftTypeCodes.join(", ")}</td><td>{t.has(`changed.${c.changeCode}`) ? t(`changed.${c.changeCode}`, { month: c.startMonth ? ym(c.startMonth) : "" }) : c.changeCode}</td><Num>{c.counted ? n(c.flightsInRange) : t("no")}</Num></tr>)}
          </ReportTable>
        )}
      </Loaded>
    </div>
  );
}

export function AirlineTag({ status }: { status: string }) {
  const label = useMpLabel("airlineStatus");
  return <Tag tone={status === "CURRENT" ? "green" : status === "DISCUSSING" ? "blue" : "grey"}>{label(status)}</Tag>;
}

/** Flights, then people, one above the other so that each has its own scale */
function Chart({ d, picked, pick }: { d: T.Trend; picked: string; pick: (m: string) => void }) {
  const t = useTranslations("RosterPlatform.manpower.trend");
  const maxF = Math.max(1, ...d.months.map((m) => m.flights.total));
  const maxP = Math.max(1, ...d.months.flatMap((m) => [m.cs.value, m.mech.value]));
  return (
    <Card title={t("chart")}>
      <div className="relative overflow-x-auto overflow-y-hidden">
        <ul className="flex gap-1.5" style={{ minWidth: d.months.length * 48 }}>
          {d.months.map((m) => (
            <li key={m.month} className="min-w-0 flex-1">
              <button type="button" aria-pressed={m.month === picked} aria-label={t("chartMonth", { month: ym(m.month), flights: m.flights.total, cs: m.cs.value, mech: m.mech.value })} onClick={() => pick(m.month)} className={cn("w-full rounded pb-1 text-center text-xs hover:bg-muted", m.month === picked && "bg-muted")}>
                <span className="flex h-32 flex-col justify-end px-1"><span className="tabular-nums">{m.flights.total.toLocaleString("en-US")}</span><span className="rounded-t bg-primary/35" style={{ height: `${(m.flights.discussing / maxF) * 80}%` }} /><span className="bg-primary" style={{ height: `${(m.flights.current / maxF) * 80}%` }} /></span>
                <span className="mt-1 flex h-20 items-end justify-center gap-0.5 border-t border-border">{([["cs", "bg-emerald-600"], ["mech", "bg-amber-500"]] as const).map(([k, cls]) => <span key={k} className="flex h-full w-5 flex-col justify-end"><span className="text-[10px] tabular-nums">{m[k].value}</span><span className={cn("rounded-t", cls)} style={{ height: `${(m[k].value / maxP) * 70}%` }} /></span>)}</span>
                <span className="block text-muted-foreground">{shortYm(m.month)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <ul className="flex flex-wrap gap-4 text-xs text-muted-foreground">{([["bg-primary", t("row.current")], ["bg-primary/35", t("row.discussing")], ["bg-emerald-600", "CS"], ["bg-amber-500", "Mech"]] as const).map(([cls, label]) => <li key={label} className="flex items-center gap-1"><span className={cn("h-3 w-3 rounded-sm", cls)} aria-hidden="true" />{label}</li>)}</ul>
    </Card>
  );
}
