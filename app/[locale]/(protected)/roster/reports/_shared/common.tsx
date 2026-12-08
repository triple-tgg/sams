"use client";

/** Frame and small pieces shared by the reports (prototype 33–33e). */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import type { UseQueryResult } from "@tanstack/react-query";
import { CalendarClock, Download, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useRosterContext } from "@/components/roster";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import type * as T from "@/lib/api/roster-platform/reports/types";
import { searchTeams } from "@/lib/api/roster-platform/settings/api";
import { useSettings } from "@/lib/api/roster-platform/settings/hooks";
import { addMonths, dayMonth, hours, monthLabel } from "@/lib/roster/schedule/grid";
import { ROSTER_REPORT_SECTIONS } from "@/lib/roster/sections";
import { fieldClass } from "../../flights/_shared/AssignBits";
import { useFlightNav } from "../../flights/_shared/useFlightFilter";
import { Notice, Segmented } from "../../schedule/_shared/common";
import { useDateTime } from "../../settings/_shared/common";
import { Loaded, useHref, useStationScope } from "../../staff/_shared/common";
import { ExportDialog, SavedReports, ScheduleDialog } from "./SaveDialogs";

// ── Text ───────────────────────────────────────────────────

/** Server code as text, or the code itself when there is no text for it */
export function useReportLabel(ns: string) {
  const t = useTranslations(`RosterPlatform.reports.${ns}`);
  return (code: string, params?: T.Params) => {
    if (!t.has(code)) return code;
    const text = t(code, params);
    // A missing value makes next-intl return the key path
    return text.startsWith("RosterPlatform.") ? code : text;
  };
}
/** Values that end in "Min" are minutes; sentences show hours */
const inHours = (p: Record<string, string | number>): T.Params => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, /Min$/.test(k) ? hours(Number(v)) : v]));
export const shortMonth = (m: string) => monthLabel(`${m}-01`).slice(0, 3);
export const periodLabel = (p: T.ReportFilter["period"]) => (p.from === p.to ? monthLabel(`${p.from}-01`) : `${monthLabel(`${p.from}-01`)} – ${monthLabel(`${p.to}-01`)}`);

// ── Filter in the URL ──────────────────────────────────────

const isMonth = (v: string | null): v is string => !!v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const KINDS: T.QualKind[] = ["TRAINING", "CUSTOMER_AUTH", "COMPANY_AUTH", "LICENSE"];
export const MAX_MONTHS = 24;

export function useReportFilter(kinds: FilterKind[]) {
  const p = useSearchParams();
  const { station, today } = useStationScope();
  const month = today.slice(0, 7);
  const back = (n: number) => addMonths(`${month}-01`, -n).slice(0, 7);
  const to = isMonth(p.get("to")) ? p.get("to")! : month;
  const from = isMonth(p.get("from")) ? p.get("from")! : back(5);
  const pos = p.get("pos");
  const kind = p.get("kind") as T.QualKind;
  const team = Number(p.get("team"));
  const filter: T.ReportFilter = {
    period: { from, to },
    stationCodes: station ? [station] : [],
    positions: kinds.includes("position") && (pos === "CS" || pos === "MECH") ? [pos] : [],
    ...(kinds.includes("airline") && p.get("airline") ? { airlineCodes: [p.get("airline")!] } : {}),
    ...(kinds.includes("team") && station && team > 0 ? { teamIds: [team] } : {}),
    ...(kinds.includes("kind") && KINDS.includes(kind) ? { qualificationKinds: [kind] } : {}),
  };
  return { filter, valid: from <= to && addMonths(`${from}-01`, MAX_MONTHS).slice(0, 7) > to };
}

export type FilterKind = "position" | "airline" | "team" | "kind";
export function FilterBar({ filter, kinds, airlines }: { filter: T.ReportFilter; kinds: FilterKind[]; airlines: string[] }) {
  const t = useTranslations("RosterPlatform.reports.filter");
  const nav = useFlightNav();
  const { station } = useStationScope();
  const teams = useSettings(["teams", station], () => searchTeams(station), { enabled: kinds.includes("team") && !!station });
  const month = (key: "from" | "to") => <input type="month" aria-label={t(key)} value={filter.period[key]} onChange={(e) => nav({ [key]: e.target.value || null, page: null })} className={cn(fieldClass, "w-36 sm:w-40")} />;
  const airline = filter.airlineCodes?.[0] ?? "";
  const set = (key: string, value: string) => nav({ [key]: value || null, page: null });
  return (
    <>
      <span className="flex items-center gap-1.5">{month("from")}<span aria-hidden="true">–</span>{month("to")}</span>
      {kinds.includes("airline") && <select aria-label={t("airline")} value={airline} onChange={(e) => set("airline", e.target.value)} className={cn(fieldClass, "w-auto")}><option value="">{t("allAirlines")}</option>{[...new Set([...airlines, airline])].filter(Boolean).sort().map((a) => <option key={a}>{a}</option>)}</select>}
      {kinds.includes("team") && teams.data && teams.data.teams.length > 0 && <select aria-label={t("team")} value={filter.teamIds?.[0] ?? ""} onChange={(e) => set("team", e.target.value)} className={cn(fieldClass, "w-auto")}><option value="">{t("allTeams")}</option>{teams.data.teams.map((x) => <option key={x.teamId} value={x.teamId}>{t("teamName", { name: x.name })}</option>)}</select>}
      {kinds.includes("kind") && <KindSelect value={filter.qualificationKinds?.[0] ?? ""} onChange={(v) => set("kind", v)} />}
      {kinds.includes("position") && <Segmented label={t("position")} value={filter.positions?.[0] ?? "ALL"} options={(["ALL", "CS", "MECH"] as const).map((v) => ({ value: v, label: t(`pos.${v}`) }))} onChange={(v) => set("pos", v === "ALL" ? "" : v)} />}
    </>
  );
}
function KindSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useTranslations("RosterPlatform.reports.filter");
  const kind = useTranslations("RosterPlatform.staff.kind");
  return <select aria-label={t("kind")} value={value} onChange={(e) => onChange(e.target.value)} className={cn(fieldClass, "w-auto")}><option value="">{t("allKinds")}</option>{KINDS.map((k) => <option key={k} value={k}>{kind(k)}</option>)}</select>;
}

// ── Frame ──────────────────────────────────────────────────

/** Links between the reports, the saved ones, and the export buttons */
export function ReportFrame({ slug, code, exportFilter, filters, relativeFilter, children }: { slug: string; code: T.ReportCode; exportFilter: object | null; filters: ReactNode; relativeFilter: Omit<T.ReportFilter, "period">; children: ReactNode }) {
  const t = useTranslations("RosterPlatform.reports");
  const tm = useTranslations("Menu");
  const href = useHref();
  const { stationCode } = useRosterContext();
  const reports = useMenuPermission(MENU.ROSTER_REPORTS);
  const audit = useMenuPermission(MENU.ROSTER_AUDIT_LOG);
  const { canExport } = slug === "audit" ? audit : reports;
  const [dialog, setDialog] = useState<"export" | "schedule" | null>(null);
  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap items-center gap-x-1 gap-y-2 border-b border-border pb-2 text-sm" aria-label={t("nav")}>
        {ROSTER_REPORT_SECTIONS.filter((s) => (s.slug === "audit" ? audit.canView : reports.canView)).map((s) => (
          <Link key={s.slug} href={href(`/roster/reports/${s.slug}${stationCode ? `?station=${stationCode}` : ""}`)} aria-current={s.slug === slug ? "page" : undefined} className={cn("rounded-md px-3 py-1.5 font-medium", s.slug === slug ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted")}>{tm(s.labelKey)}</Link>
        ))}
        <span className="ml-auto"><SavedReports canEdit={canExport} /></span>
      </nav>
      <div className="flex flex-wrap items-center gap-2">
        {filters}
        {canExport && (
          <span className="ml-auto flex gap-2">
            <Button type="button" size="md" variant="outline" onClick={() => setDialog("schedule")}><CalendarClock className="mr-1 h-4 w-4" aria-hidden="true" />{t("schedule")}</Button>
            <Button type="button" size="md" disabled={!exportFilter} onClick={() => setDialog("export")}><Download className="mr-1 h-4 w-4" aria-hidden="true" />{t("export")}</Button>
          </span>
        )}
      </div>
      {children}
      {dialog === "export" && exportFilter && <ExportDialog code={code} filter={exportFilter} onClose={() => setDialog(null)} />}
      {dialog === "schedule" && <ScheduleDialog code={code} filter={relativeFilter} onClose={() => setDialog(null)} />}
    </div>
  );
}

/** A whole report: filters, numbers, trend, notes, then `children` */
export function ReportView<R extends T.Report>({ slug, code, kinds, state, q, airlines = [], trend, kpiLinks, noteLinks, children }: { slug: string; code: T.ReportCode; kinds: FilterKind[]; state: ReturnType<typeof useReportFilter>; q: UseQueryResult<R>; airlines?: string[]; trend: Omit<TrendProps, "points" | "title">; kpiLinks?: Record<string, string>; noteLinks?: Record<string, { href: string; label: string }>; children: (d: R) => ReactNode }) {
  const t = useTranslations("RosterPlatform.reports");
  const { filter, valid } = state;
  const { period, ...rest } = filter;
  return (
    <ReportFrame slug={slug} code={code} exportFilter={valid ? filter : null} relativeFilter={rest} filters={<FilterBar filter={filter} kinds={kinds} airlines={airlines} />}>
      {!valid ? <Notice tone="warn">{t("badPeriod", { max: MAX_MONTHS })}</Notice> : (
        <Loaded q={q} rows={6}>
          {(d) => (
            <div className="space-y-4">
              <KpiRow kpis={d.kpis} links={kpiLinks} />
              <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <TrendChart {...trend} title={t(`trend.${code}`)} points={d.trend} />
                <Notes notes={d.insights} links={noteLinks} />
              </div>
              {children(d)}
              <FreshLine meta={d.meta} />
            </div>
          )}
        </Loaded>
      )}
    </ReportFrame>
  );
}

// ── Numbers ────────────────────────────────────────────────

function useKpiValue() {
  const t = useTranslations("RosterPlatform.reports.unit");
  return (k: Pick<T.Kpi, "unit">, v: number | null) => (v === null ? "—" : k.unit === "PCT" ? `${v}%` : t(k.unit, { value: k.unit === "MIN" ? hours(v) : v }));
}
export function KpiRow({ kpis, links }: { kpis: T.Kpi[]; links?: Record<string, string> }) {
  const t = useTranslations("RosterPlatform.reports");
  const label = useReportLabel("kpi");
  const hint = useReportLabel("hint");
  const value = useKpiValue();
  const { canView } = useMenuPermission(MENU.ROSTER_SETTINGS);
  const href = useHref();
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {kpis.map((k) => {
        const d = k.delta;
        const size = d && (d.unit === "MIN" ? `${hours(Math.abs(d.value))} h` : `${Math.abs(d.value)}${d.unit === "PCT" ? "%" : ""}`);
        const number = <span className={cn("text-2xl font-semibold tabular-nums", k.status === "BAD" && "text-red-700", k.status === "WARN" && "text-amber-700", k.status === "OK" && "text-emerald-700")}>{value(k, k.value)}</span>;
        return (
          <div key={k.code} className="rounded-lg border border-border p-3">
            <div className="text-xs font-medium text-muted-foreground">
              {label(k.code)}{" "}
              {k.glossaryKey && canView && <Link href={href(`/roster/settings/glossary#${k.glossaryKey}`)} title={t("howCounted")} aria-label={t("howCounted")} className="inline-block align-middle hover:text-primary"><Info className="h-3.5 w-3.5" /></Link>}
            </div>
            {links?.[k.code] && k.value ? <Link href={links[k.code]} className="underline-offset-4 hover:underline">{number}</Link> : number}
            {d && d.value !== 0 && <div className={cn("text-xs font-medium", d.isImprovement ? "text-emerald-700" : "text-red-700")}>{d.value > 0 ? "▲" : "▼"} {size}{d.unit === "PCT_POINT" && ` ${t("points")}`} <span className="font-normal text-muted-foreground">{t("vsBefore")}</span></div>}
            {k.value === null ? <div className="text-xs text-muted-foreground">{t("notConnected")}</div> : k.secondary && <div className="text-xs text-muted-foreground">{hint(k.code, inHours(k.secondary))}</div>}
          </div>
        );
      })}
    </div>
  );
}

// ── Trend ──────────────────────────────────────────────────

interface TrendProps {
  title: string;
  points: T.TrendPoint[];
  format: (v: number) => string;
  targetLabel?: string;
  /** The axis starts here instead of 0 (percentages that are all close to 100) */
  floor?: number;
  /** Months to draw darker */
  strong?: (p: T.TrendPoint) => boolean;
}
export function TrendChart({ title, points, format, targetLabel, floor = 0, strong }: TrendProps) {
  const t = useTranslations("RosterPlatform.reports");
  const target = points.find((p) => p.target !== undefined)?.target;
  const low = Math.min(floor, ...points.map((p) => p.value));
  const high = Math.max(low + 1, target ?? 0, ...points.map((p) => p.value));
  const pct = (v: number) => ((v - low) / (high - low)) * 100;
  const partial = points.find((p) => p.isPartial);
  return (
    <section className="rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-sm font-semibold">{title}</h2>{target !== undefined && <span className="text-xs text-muted-foreground">{targetLabel}</span>}</div>
      {!points.length ? <p className="py-8 text-center text-sm text-muted-foreground">{t("noData")}</p> : (
        <div className="overflow-x-auto">
          <div style={{ minWidth: points.length * 44 }}>
            <div className="relative mt-7 h-36 border-b border-border">
              {target !== undefined && <div className="absolute inset-x-0 z-10 border-t-2 border-dashed border-slate-700" style={{ bottom: `${pct(target)}%` }} aria-hidden="true" />}
              <ul className="flex h-full items-end gap-2">
                {points.map((p) => (
                  <li key={p.month} className="flex h-full min-w-0 flex-1 flex-col justify-end text-center" title={`${monthLabel(`${p.month}-01`)}: ${format(p.value)}`}>
                    <span className="sr-only">{monthLabel(`${p.month}-01`)}</span>
                    <span className="relative z-20 mx-auto mb-0.5 rounded bg-card/80 px-0.5 text-xs font-medium tabular-nums">{format(p.value)}</span>
                    <span className={cn("mx-auto w-full max-w-14 shrink-0 rounded-t", strong?.(p) ? "bg-primary" : "bg-primary/45")} style={{ height: `${pct(p.value)}%` }} aria-hidden="true" />
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-1 flex gap-2 text-xs text-muted-foreground" aria-hidden="true">{points.map((p) => <span key={p.month} className="min-w-0 flex-1 text-center">{shortMonth(p.month)}{p.isPartial && "*"}</span>)}</div>
          </div>
        </div>
      )}
      <p className="mt-2 text-xs text-muted-foreground">{[partial && t("partial", { month: monthLabel(`${partial.month}-01`) }), low > 0 && t("axisFrom", { value: format(low) })].filter(Boolean).join(" · ")}</p>
    </section>
  );
}

function Notes({ notes, links }: { notes: T.Insight[]; links?: Record<string, { href: string; label: string }> }) {
  const t = useTranslations("RosterPlatform.reports");
  const text = useReportLabel("insight");
  return (
    <section className="rounded-lg border border-amber-200 bg-amber-50/60 p-4 text-sm">
      <h2 className="mb-2 font-semibold">{t("notes")}</h2>
      {!notes.length && <p className="text-muted-foreground">{t("noNotes")}</p>}
      <ul className="space-y-2">
        {notes.map((n) => <li key={n.code} className={n.severity === "WARN" ? "font-medium" : "text-muted-foreground"}>{text(n.code, inHours(n.params))} {links?.[n.code] && <Link href={links[n.code].href} className="font-medium text-primary hover:underline">{links[n.code].label}</Link>}</li>)}
      </ul>
    </section>
  );
}

/** "Data from HR 8 Dec 06:00"; orange when old, grey when a system is not connected */
export function FreshLine({ meta }: { meta: T.ReportMeta }) {
  const t = useTranslations("RosterPlatform.reports");
  const name = useTranslations("RosterPlatform.staff.source");
  const at = useDateTime();
  const stale = meta.dataFreshness.some((f) => f.status === "STALE");
  return <p className={cn("text-xs", stale ? "font-medium text-orange-700" : "text-muted-foreground")}>{t(stale ? "staleFrom" : "dataFrom")} {meta.dataFreshness.map((f) => `${name.has(f.source) ? name(f.source) : f.source} ${f.status === "NOT_CONNECTED" ? t("off") : at(f.syncedAt)}`).join(" · ")}{meta.partialPeriod && ` · ${t("until", { date: dayMonth(meta.partialPeriod.asOfDate) })}`}</p>;
}

// ── Tables ─────────────────────────────────────────────────

/** Table with right-aligned number columns */
export function ReportTable({ title, hint, head, children, action }: { title: ReactNode; hint?: ReactNode; head: [label: string, numeric?: boolean][]; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-sm font-semibold">{title}</h2>{action}</div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <div className="relative overflow-x-auto rounded-md border border-border">
        <table className="w-full text-sm [&_td]:whitespace-nowrap [&_td]:px-3 [&_td]:py-2 [&_tbody_tr]:border-t [&_tbody_tr]:border-border">
          <thead className="bg-muted/50 text-xs text-muted-foreground"><tr>{head.map(([h, num], i) => <th key={i} scope="col" className={cn("whitespace-nowrap px-3 py-2 font-medium", num ? "text-right" : "text-left")}>{h}</th>)}</tr></thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </section>
  );
}
export function Num({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={cn("text-right tabular-nums", className)}>{children}</td>;
}
/** Name, with a link for people who may open the profile */
export function Person({ id, name, sub }: { id: number; name: string; sub?: string }) {
  const href = useHref();
  const cs = useMenuPermission(MENU.CERTIFYING_STAFF).canView;
  const mech = useMenuPermission(MENU.MECH_STAFF).canView;
  const qual = useMenuPermission(MENU.ROSTER_QUALIFICATIONS).canView;
  return <>{cs || mech || qual ? <Link href={href(`/roster/staff/${id}`)} className="font-medium text-primary hover:underline">{name}</Link> : <span className="font-medium">{name}</span>}{sub && <span className="ml-1.5 text-xs text-muted-foreground">{sub}</span>}</>;
}
/** "31 / 36 h" with a bar, orange when near the limit */
export function CapBar({ value, cap, near }: { value: number; cap: number; near: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-2 w-16 overflow-hidden rounded bg-muted" aria-hidden="true"><span className={cn("block h-full", near ? "bg-orange-500" : "bg-primary/60")} style={{ width: `${Math.min(100, (value / cap) * 100)}%` }} /></span>
      <span className={cn("tabular-nums", near && "font-semibold text-orange-700")}>{hours(value)} / {hours(cap)}</span>
    </span>
  );
}
