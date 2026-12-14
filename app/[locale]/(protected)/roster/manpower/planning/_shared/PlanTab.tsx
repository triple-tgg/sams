"use client";

/** Workforce plan (prototypes 22B and 22): every station by month, or one station in detail. Dashed cells are the planner's own numbers. */
import { Fragment, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, ChevronRight, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useRosterContext } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/manpower/api";
import { useManpower } from "@/lib/api/roster-platform/manpower/hooks";
import type * as T from "@/lib/api/roster-platform/manpower/types";
import { useFlightNav } from "../../../flights/_shared/useFlightFilter";
import { ReportTable } from "../../../reports/_shared/common";
import { Card, Notice, Segmented } from "../../../schedule/_shared/common";
import { Tag } from "../../../settings/_shared/common";
import { Loaded, StatCards, useStationScope } from "../../../staff/_shared/common";
import { fieldClass } from "../../../flights/_shared/AssignBits";
import { CellPanel } from "./CellPanel";
import { LineModal } from "./PlanDialogs";
import { FileButton, GAP_CELL, GapLegend, gapText, shortYm, signed, useMpLabel, useMpMenu, useMpSave, useOneStation, useParam, ym } from "./common";

export interface Cell {
  station: string;
  position: T.Position;
  month: string;
}
type Pick = (c: Cell) => void;

export function PlanTab({ plan }: { plan: T.ManpowerPlan }) {
  const t = useTranslations("RosterPlatform.manpower.plan");
  const pos = useTranslations("RosterPlatform.manpower.position");
  const nav = useFlightNav();
  const menu = useMpMenu();
  const { station } = useStationScope();
  const one = useOneStation();
  const isOne = useParam("view") === "station";
  const rawPos = useParam("pos");
  const position: T.PositionFilter = rawPos === "CS" || rawPos === "MECH" ? rawPos : isOne && rawPos !== "TOTAL" ? "CS" : "TOTAL";
  const rawRange = useParam("range");
  const range: T.PlanRange = rawRange === "NEXT_12M" || rawRange === "MULTI_YEAR" ? rawRange : "YEAR";
  const rawYear = Number(useParam("year"));
  const years = [plan.planYear, plan.planYear + 1, plan.planYear + 2];
  const year = years.includes(rawYear) ? rawYear : plan.planYear;
  const [cell, setCell] = useState<Cell | null>(null);
  const from = `${year}-01`;
  const to = `${year}-12`;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label={t("view")} value={isOne ? "station" : "all"} onChange={(v) => (setCell(null), nav({ view: v, pos: null }))} options={[{ value: "all", label: t("all") }, { value: "station", label: t("one", { station: one }) }]} />
        <Segmented label={t("position")} value={position} onChange={(v) => nav({ pos: v })} options={(["TOTAL", "CS", "MECH"] as const).map((v) => ({ value: v, label: pos(v) }))} />
        {isOne && <Segmented label={t("rangeLabel")} value={range} onChange={(v) => nav({ range: v })} options={(["NEXT_12M", "YEAR", "MULTI_YEAR"] as const).map((v) => ({ value: v, label: t(`range.${v}`) }))} />}
        {(!isOne || range === "YEAR") && <select aria-label={t("year")} value={year} onChange={(e) => nav({ year: e.target.value })} className={cn(fieldClass, "w-auto")}>{years.map((y) => <option key={y} value={y}>{y}{y > plan.planYear ? ` ${t("forecast")}` : ""}</option>)}</select>}
        {menu.canExport && <span className="ml-auto"><FileButton run={() => api.exportPlan(plan.planId, isOne ? { scope: "STATION", stationCode: one, position, range } : { scope: "ALL_STATIONS", position, from, to })}>{t("export")}</FileButton></span>}
      </div>
      <div className={cn("grid items-start gap-4", cell && "xl:grid-cols-[minmax(0,1fr)_24rem]")}>
        <div className="min-w-0">{isOne ? <OneStation plan={plan} station={one} position={position} range={range} year={year} cell={cell} pick={setCell} /> : <AllStations plan={plan} only={station} position={position} from={from} to={to} cell={cell} pick={setCell} />}</div>
        {cell && <CellPanel key={`${cell.station}${cell.position}${cell.month}`} plan={plan} cell={cell} onClose={() => setCell(null)} />}
      </div>
    </div>
  );
}

// ── Table pieces ───────────────────────────────────────────

const first = "sticky left-0 z-10 min-w-40 max-w-52 bg-card px-3 py-1.5 text-left";
function MonthTable({ months, last, children }: { months: string[]; last?: string; children: ReactNode }) {
  const t = useTranslations("RosterPlatform.manpower.plan");
  const years = new Set(months.map((m) => m.slice(0, 4))).size > 1;
  return (
    <div className="relative overflow-x-auto rounded-md border border-border">
      <table className="w-full border-separate border-spacing-0 text-sm [&_td]:border-t [&_td]:border-border [&_th[scope=row]]:border-t [&_th[scope=row]]:border-border">
        <thead className="text-xs text-muted-foreground"><tr><th scope="col" className={cn(first, "bg-muted")}>{t("people")}</th>{months.map((m) => <th key={m} scope="col" className="min-w-14 bg-muted px-1 py-1.5 text-center font-medium">{years ? ym(m) : shortYm(m)}</th>)}{last && <th scope="col" className="min-w-24 bg-muted px-2 text-right font-medium">{last}</th>}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
const same = (a: Cell | null, b: Cell) => !!a && a.station === b.station && a.position === b.position && a.month === b.month;

function FigureRow({ label, cells, at, cell, pick, bold }: { label: ReactNode; cells: T.FigureCell[]; at?: { station: string; position: T.Position }; cell: Cell | null; pick: Pick; bold?: boolean }) {
  const t = useTranslations("RosterPlatform.manpower.plan");
  return (
    <tr>
      <th scope="row" className={cn(first, bold ? "font-semibold" : "pl-6 font-medium")}>{label}</th>
      {cells.map((c) => {
        const me = at && { ...at, month: c.month };
        const title = [t("figure", { have: c.available, need: c.required }), c.hasNamedNotes && t("named"), c.hasPendingTransfer && t("pendingTransfer"), c.riskTags?.includes("HIGH_OT") && t("highOt")].filter(Boolean).join(" · ");
        const body = <>{c.available}{c.gap < 0 && <span className="block text-[11px] font-semibold text-red-700">{signed(c.gap)}</span>}{(c.hasNamedNotes || c.hasPendingTransfer) && <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />}{c.riskTags?.includes("HIGH_OT") && <span className="block text-[10px] font-semibold text-violet-700">OT</span>}</>;
        const cls = cn("relative block h-full min-h-9 w-full px-1 py-1 text-center tabular-nums leading-tight", bold && "font-semibold");
        return <td key={c.month} title={title} className={cn("p-0", GAP_CELL[c.status], me && same(cell, me) && "outline outline-2 -outline-offset-2 outline-primary")}>{me ? <button type="button" aria-label={`${me.station} ${me.position} ${ym(c.month)} · ${title}`} className={cn(cls, "hover:brightness-95")} onClick={() => pick(me)}>{body}</button> : <span className={cls}>{body}</span>}</td>;
      })}
    </tr>
  );
}
function LineRowView({ row, months, station, pick, total, canEdit, indent = "pl-10" }: { row: T.LineRow; months: string[]; station: string; pick: Pick; total?: string; canEdit: boolean; indent?: string }) {
  const t = useTranslations("RosterPlatform.manpower.plan");
  const transfer = useTranslations("RosterPlatform.manpower.transferStatus");
  const editable = row.editable && canEdit;
  return (
    <tr>
      <th scope="row" className={cn(first, indent, "text-xs font-normal text-muted-foreground")}>{t(`row.${row.kind}`)}</th>
      {months.map((month) => {
        const c = row.cells.find((x) => x.month === month);
        const text = c && <>{signed(c.value)}{c.counterpartStationCode && <span className="block text-[10px]">{c.value > 0 ? "←" : "→"} {c.counterpartStationCode}</span>}{c.locked && <Lock className="mx-auto h-3 w-3" aria-label={t("locked")} />}</>;
        return (
          <td key={month} className="p-0.5 text-center text-xs" title={c?.transferStatus && transfer(c.transferStatus)}>
            {c || editable ? <button type="button" aria-label={`${station} ${row.position} ${t(`row.${row.kind}`)} ${ym(month)} ${c ? signed(c.value) : ""}`} onClick={() => pick({ station, position: row.position, month })} className={cn("block min-h-7 w-full rounded px-0.5 tabular-nums leading-tight hover:bg-muted", editable && !c?.locked && "border border-dashed border-slate-300", c && "font-semibold", c?.transferStatus === "PENDING_APPROVAL" && "bg-amber-50")}>{text}</button> : null}
          </td>
        );
      })}
      {total !== undefined && <td className="px-2 text-right text-xs tabular-nums">{total}</td>}
    </tr>
  );
}

// ── All stations (22B) ─────────────────────────────────────

function AllStations({ plan, only, position, from, to, cell, pick }: { plan: T.ManpowerPlan; only: string; position: T.PositionFilter; from: string; to: string; cell: Cell | null; pick: Pick }) {
  const t = useTranslations("RosterPlatform.manpower.plan");
  const pos = useTranslations("RosterPlatform.manpower.position");
  const menu = useMpMenu();
  const q = useManpower(["overview", plan.planId, plan.calculatedAt, position, from, to], () => api.getOverview(plan.planId, position, from, to), { keep: true });
  const [open, setOpen] = useState<string[]>([only || "BKK"]);
  const toggle = (s: string) => setOpen((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]));
  return (
    <Loaded q={q} rows={8}>
      {(d) => {
        const opener = (key: string, label: ReactNode) => <button type="button" className="flex w-full items-center gap-1 text-left" aria-expanded={open.includes(key)} onClick={() => toggle(key)}>{open.includes(key) ? <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" /> : <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />}<span>{label}</span></button>;
        return (
          <div className="space-y-2">
            <MonthTable months={d.months}>
              {d.stations.map((s) => (
                <Fragment key={s.stationCode}>
                  <FigureRow bold cells={s.rows[0].cells} at={position === "TOTAL" ? undefined : { station: s.stationCode, position }} cell={cell} pick={pick} label={opener(s.stationCode, <>{s.stationCode} <span className="text-xs font-normal text-muted-foreground">{t("home", { count: s.homeHeadcount })}</span></>)} />
                  {open.includes(s.stationCode) && (position === "TOTAL" ? (["CS", "MECH"] as const) : [position]).map((p) => (
                    <Fragment key={p}>
                      {position === "TOTAL" && <FigureRow label={pos(p)} cells={s.rows.find((r) => r.position === p)?.cells ?? []} at={{ station: s.stationCode, position: p }} cell={cell} pick={pick} />}
                      {s.lineRows.filter((r) => r.position === p).map((r) => <LineRowView key={r.kind} row={r} months={d.months} station={s.stationCode} pick={pick} canEdit={menu.canEdit} />)}
                    </Fragment>
                  ))}
                </Fragment>
              ))}
              {d.orgTotal.rows.map((r, i) => (i === 0 || open.includes("ORG")) && <FigureRow key={r.position} bold={i === 0} cells={r.cells} cell={cell} pick={pick} label={i === 0 ? (d.orgTotal.rows.length > 1 ? opener("ORG", t("org")) : t("org")) : pos(r.position)} />)}
            </MonthTable>
            <GapLegend />
            <p className="text-xs text-muted-foreground">{t("legend")}</p>
          </div>
        );
      }}
    </Loaded>
  );
}

// ── One station (22) ───────────────────────────────────────

function OneStation({ plan, station, position, range, year, cell, pick }: { plan: T.ManpowerPlan; station: string; position: T.PositionFilter; range: T.PlanRange; year: number; cell: Cell | null; pick: Pick }) {
  const t = useTranslations("RosterPlatform.manpower.plan");
  const known = useMpLabel("known");
  const menu = useMpMenu();
  const { setStationCode, stations } = useRosterContext();
  const q = useManpower(["station-plan", plan.planId, plan.calculatedAt, station, position, range, year], () => api.getStationPlan(plan.planId, station, { position, range, year }), { keep: true });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1 lg:hidden">{stations.map((s) => <Button key={s.code} type="button" size="sm" variant={s.code === station ? undefined : "outline"} onClick={() => setStationCode(s.code)}>{s.code}</Button>)}</div>
      <Loaded q={q} rows={8}>
        {(d) => {
          const { kpis, rows, totals } = d;
          const calc = (label: string, list: { month: string; value: number; isForecast?: boolean; title?: string; cls?: string }[], total: string, isGap = false) => (
            <tr>
              <th scope="row" className={cn(first, "font-medium")}>{label}</th>
              {list.map((x) => <td key={x.month} title={x.title} className={cn("px-1 py-1.5 text-center tabular-nums", x.isForecast && "italic text-muted-foreground", x.cls)}>{isGap ? gapText(x.value) : x.value}</td>)}
              <td className="px-2 text-right text-xs font-medium tabular-nums">{total}</td>
            </tr>
          );
          const group = (label: string) => <tr><th scope="row" className={cn(first, "bg-muted/60 text-xs font-semibold")}>{label}</th><td colSpan={d.months.length + 1} className="bg-muted/60" /></tr>;
          const lineTotal: Record<T.LineRowKind, string> = { HIRE: signed(totals.hire), TYPE_COURSE: signed(totals.typeCourse), ROTATE_IN: t("personMonths", { count: totals.rotateInPersonMonths }), ROTATE_OUT: t("personMonths", { count: totals.rotateOutPersonMonths }), TRANSFER: signed(totals.transferNet) };
          return (
            <div className="space-y-4">
              <StatCards items={[{ label: t("kpi.peak"), value: kpis.peakRequired.value, hint: ym(kpis.peakRequired.month) }, { label: t("kpi.worst"), value: signed(kpis.worstGapNoAction.value), hint: ym(kpis.worstGapNoAction.month), tone: kpis.worstGapNoAction.value < 0 ? "red" : undefined }, { label: t("kpi.short"), value: t("months", { count: kpis.monthsShortAfterPlan.count }), hint: kpis.monthsShortAfterPlan.months.slice(0, 6).map(shortYm).join(", "), tone: kpis.monthsShortAfterPlan.count ? "amber" : undefined }, { label: t("kpi.added"), value: signed(kpis.plannedAdditions.total), hint: t("kpi.addedHint", { hire: kpis.plannedAdditions.hire, course: kpis.plannedAdditions.typeCourse }) }]} />
              <div className="space-y-2">
                <MonthTable months={d.months} last={t("full")}>
                  {group(t("group.demand"))}
                  {calc(t("calc.required"), rows.required, t("max", { n: totals.requiredMax }))}
                  {group(t("group.current"))}
                  {calc(t("calc.known"), rows.knownChange.map((x) => ({ ...x, title: x.items.map((i) => known(i.code, i.params)).join(", ") })), signed(totals.knownChangeNet))}
                  {calc(t("calc.available"), rows.availableNoAction, t("end", { n: totals.availableEnd }))}
                  {calc(t("calc.before"), rows.gapBeforeAction, t("worst", { n: signed(totals.gapWorst) }), true)}
                  {group(t("group.action"))}
                  {d.lineRows.map((r) => <LineRowView key={`${r.position}${r.kind}`} row={r} months={d.months} station={station} pick={pick} total={position === "TOTAL" ? r.position : lineTotal[r.kind]} canEdit={menu.canEdit} indent="" />)}
                  <tr>
                    <th scope="row" className={cn(first, "font-semibold")}>{t("calc.after")}</th>
                    {rows.gapAfterPlan.map((x) => {
                      const me = position === "TOTAL" ? null : { station, position, month: x.month };
                      return <td key={x.month} className={cn("p-0 text-center", GAP_CELL[x.status], me && same(cell, me) && "outline outline-2 -outline-offset-2 outline-primary")}>{me ? <button type="button" aria-label={`${t("calc.after")} ${ym(x.month)} ${signed(x.value)}`} className="block min-h-9 w-full" onClick={() => pick(me)}>{gapText(x.value)}</button> : gapText(x.value)}</td>;
                    })}
                    <td className="px-2 text-right text-xs font-medium">{t("shortMonths", { count: totals.monthsShortAfterPlan })}</td>
                  </tr>
                </MonthTable>
                <GapLegend />
                <p className="text-xs text-muted-foreground">{t("oneLegend")}</p>
              </div>
              {d.shortageReason && <Notice tone="warn">{t(`shortage.${d.shortageReason}`)}</Notice>}
              <p className="text-xs text-muted-foreground">{t("budget")}</p>
            </div>
          );
        }}
      </Loaded>
      <div className="grid grid-cols-1 items-start gap-4 2xl:grid-cols-2">
        <LeadTimes plan={plan} station={station} />
        {position !== "TOTAL" && <Suggestions plan={plan} station={station} position={position} from={range === "YEAR" ? `${year}-01` : plan.horizonFrom} to={range === "YEAR" ? `${year}-12` : range === "MULTI_YEAR" ? plan.horizonTo : `${plan.planYear}-12`} />}
      </div>
    </div>
  );
}

function LeadTimes({ plan, station }: { plan: T.ManpowerPlan; station: string }) {
  const t = useTranslations("RosterPlatform.manpower.plan");
  const pos = useTranslations("RosterPlatform.manpower.position");
  const step = useMpLabel("assumption.key");
  const owner = useMpLabel("owner");
  const q = useManpower(["lead-times", plan.planId, station], () => api.getLeadTimes(plan.planId, station));
  return (
    <Loaded q={q} rows={3}>
      {(list) => (!list.length ? <Card title={t("lead.title")}><p className="text-sm text-muted-foreground">{t("lead.none")}</p></Card> : (
        <ReportTable title={t("lead.title")} hint={t("lead.hint")} head={[[t("lead.action")], [t("lead.time")], [t("lead.ready")], [t("lead.start")]]}>
          {list.map((x) => (
            <tr key={x.lineId}>
              <td>{t(`row.${x.action}`)} {x.quantity} {pos(x.position)}</td>
              <td className="!whitespace-normal">{t("lead.months", { n: x.totalMonths })}<span className="block text-xs text-muted-foreground">{x.steps.map((s) => `${step(s.key)} (${owner(s.owner)})`).join(" → ")}</span></td>
              <td>{ym(x.readyMonth)}</td>
              <td><span className={cn(x.alert === "OVERDUE" && "font-semibold text-red-700", x.alert === "DUE_SOON" && "font-semibold text-amber-700")}>{ym(x.mustStartBy)}</span> {x.alert !== "NONE" && <Tag tone={x.alert === "OVERDUE" ? "red" : "amber"}>{t(`lead.${x.alert}`)}</Tag>}</td>
            </tr>
          ))}
        </ReportTable>
      ))}
    </Loaded>
  );
}

function Suggestions({ plan, station, position, from, to }: { plan: T.ManpowerPlan; station: string; position: T.Position; from: string; to: string }) {
  const t = useTranslations("RosterPlatform.manpower.plan.suggest");
  const reason = useMpLabel("suggestReason");
  const menu = useMpMenu();
  const q = useManpower(["suggestions", plan.planId, plan.calculatedAt, station, position, from, to], () => api.getRotateSuggestions(plan.planId, station, { position, from, to }));
  const dismiss = useMpSave((id: string) => api.dismissSuggestion(plan.planId, id));
  const [adding, setAdding] = useState<T.RotateSuggestion | null>(null);
  const canEdit = menu.canEdit && plan.allowedActions.includes("EDIT");
  return (
    <Card title={t("title")}>
      <Loaded q={q} rows={3}>
        {(list) => (!list.length ? <p className="text-sm text-muted-foreground">{t("none")}</p> : (
          <ul className="space-y-2">
            {list.map((s) => (
              <li key={s.suggestionId} className="flex flex-wrap items-center gap-2 rounded-md border border-border p-3 text-sm">
                <div className="min-w-0 flex-1"><b>{s.months.map(ym).join(", ")}</b>{s.fromStationCode && ` · ${t("from", { station: s.fromStationCode, count: s.quantity ?? 1 })}`}<span className="block text-xs text-muted-foreground">{s.reasonCodes.map((r) => reason(r.code, r.params)).join(" · ")}</span></div>
                {s.status !== "NEW" ? <Tag tone={s.status === "IN_PLAN" ? "green" : "grey"}>{t(`status.${s.status}`)}</Tag> : canEdit && <><Button type="button" size="sm" onClick={() => setAdding(s)}>{t("add")}</Button><Button type="button" size="sm" variant="outline" disabled={dismiss.pending} onClick={() => dismiss.save(s.suggestionId)}>{t("dismiss")}</Button></>}
              </li>
            ))}
          </ul>
        ))}
      </Loaded>
      {adding && <LineModal plan={plan} kind="ROTATE" at={{ station, position, month: adding.months[0] }} fromStation={adding.fromStationCode} suggestionId={adding.suggestionId} onClose={() => setAdding(null)} />}
    </Card>
  );
}
