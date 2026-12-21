"use client";

/** Summary (prototype 21): how many people a station needs, how many it has, and what could close the gap. */
import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { useRosterContext } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/manpower/api";
import { useManpower } from "@/lib/api/roster-platform/manpower/hooks";
import type * as T from "@/lib/api/roster-platform/manpower/types";
import { EmptyState, fieldClass } from "../../../flights/_shared/AssignBits";
import { useFlightNav } from "../../../flights/_shared/useFlightFilter";
import { Num, ReportTable } from "../../../reports/_shared/common";
import { Card, Segmented } from "../../../schedule/_shared/common";
import { Tag } from "../../../settings/_shared/common";
import { Loaded, useHref, useStationScope } from "../../../staff/_shared/common";
import { GapTag, gapText, isMonth, shortYm, signed, useMpLabel, useMpMenu, useOneStation, useParam, ym } from "./common";

export function SummaryTab({ plan }: { plan: T.ManpowerPlan }) {
  const t = useTranslations("RosterPlatform.manpower.summary");
  const nav = useFlightNav();
  const station = useOneStation();
  const { today } = useStationScope();
  const raw = useParam("month");
  const now = today.slice(0, 7);
  const month = isMonth(raw) ? raw : now > plan.horizonFrom ? now : plan.horizonFrom;
  const q = useManpower(["summary", plan.planId, plan.calculatedAt, station, month], () => api.getSummary(plan.planId, station, month), { enabled: !!station, keep: true });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">{t("title", { station, month: ym(month) })}</h2>
        <input type="month" aria-label={t("month")} value={month} min={now} max={plan.horizonTo} onChange={(e) => nav({ month: e.target.value || null })} className={cn(fieldClass, "ml-auto w-40")} />
      </div>
      <Loaded q={q} rows={6}>
        {(d) => (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{d.cards.map((c) => <PositionCard key={c.position} card={c} />)}</div>
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
              <Hourly plan={plan} station={station} month={month} csAsMech={d.csAsMech} />
              <Actions plan={plan} station={station} month={month} />
            </div>
            <GapChart series={d.gapSeries} />
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
              <Types rows={d.capabilityShortages} />
              <AllStations d={d} />
            </div>
          </div>
        )}
      </Loaded>
    </div>
  );
}

function PositionCard({ card: c }: { card: T.SummaryCard }) {
  const t = useTranslations("RosterPlatform.manpower.summary");
  const pos = useTranslations("RosterPlatform.manpower.position");
  const nav = useFlightNav();
  const d = c.derivation;
  const steps: [label: string, value: string, hint: string, group: T.AssumptionGroup | null][] = [
    [t("step.positions"), String(d.positionsPerDay), d.positionsByShift.map((x) => `${x.shiftCode} ${x.positions}`).join(" + "), null],
    [t("step.roster"), String(d.rosterStaff), t("step.rosterHint", { days: d.daysPerWeek, shifts: d.shiftsPerPersonPerWeek }), "SHIFT_PATTERN"],
    [t("step.allowance"), `+${d.allowancePct}%`, t("step.allowanceHint"), "ALLOWANCE"],
    [t("required"), String(c.required), `${d.rosterStaff} × ${Math.round((1 + d.allowancePct / 100) * 1000) / 1000} = ${d.requiredRaw}`, null],
  ];
  return (
    <Card title={pos(c.position)} action={<GapTag gap={c.gap} status={c.status} />}>
      <dl className="grid grid-cols-3 gap-2">
        {([["required", c.required], ["available", c.available], ["gap", signed(c.gap)]] as const).map(([k, v]) => <div key={k}><dt className="text-xs text-muted-foreground">{t(k)}</dt><dd className={cn("text-2xl font-semibold tabular-nums", k === "gap" && c.gap < 0 && "text-red-700")}>{v}</dd></div>)}
      </dl>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-primary">{t("why")}</summary>
        <ol className="mt-2 grid gap-2 sm:grid-cols-4">
          {steps.map(([label, value, hint, group], i) => (
            <li key={label} className="rounded-md border border-border p-2">
              <span className="block text-xs text-muted-foreground">{i + 1}. {label}</span>
              <b className="block text-lg tabular-nums">{value}</b>
              <span className="block text-xs text-muted-foreground">{hint}</span>
              {group && <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => nav({ tab: "assumptions", group })}>{t("seeAssumption")}</button>}
            </li>
          ))}
        </ol>
      </details>
    </Card>
  );
}

function Hourly({ plan, station, month, csAsMech }: { plan: T.ManpowerPlan; station: string; month: string; csAsMech: T.PlanSummary["csAsMech"] }) {
  const t = useTranslations("RosterPlatform.manpower.summary");
  const pos = useTranslations("RosterPlatform.manpower.position");
  const [position, setPosition] = useState<T.Position>("CS");
  const q = useManpower(["hourly", plan.planId, plan.calculatedAt, station, position, month], () => api.getHourlyDemand(plan.planId, station, position, month), { keep: true });
  return (
    <Card title={t("hourlyTitle")} action={<Segmented label={t("position")} value={position} onChange={setPosition} options={(["CS", "MECH"] as const).map((v) => ({ value: v, label: pos(v) }))} />}>
      <Loaded q={q}>
        {(d) => {
          const max = Math.max(1, ...d.hours.flatMap((h) => [h.requiredPeak, h.shiftCapacity]));
          const hh = (n: number) => String(n).padStart(2, "0");
          return (
            <div className="space-y-2">
              <div className="relative overflow-x-auto">
                <ul className="flex h-40 min-w-96 items-end gap-0.5 border-b border-border" aria-label={t("hourlyTitle")}>
                  {d.hours.map((h) => (
                    <li key={h.hour} className="relative h-full flex-1" title={t("hourHint", { hour: `${hh(h.hour)}:00`, need: h.requiredPeak, have: h.shiftCapacity })}>
                      <span className="sr-only">{t("hourHint", { hour: `${hh(h.hour)}:00`, need: h.requiredPeak, have: h.shiftCapacity })}</span>
                      <span className={cn("absolute inset-x-0 bottom-0 rounded-t", h.exceeds ? "bg-red-600" : "bg-primary/60")} style={{ height: `${(h.requiredPeak / max) * 92}%` }} aria-hidden="true" />
                      <span className="absolute -inset-x-px border-t-2 border-slate-800" style={{ bottom: `${(h.shiftCapacity / max) * 92}%` }} aria-hidden="true" />
                    </li>
                  ))}
                </ul>
                <div className="flex min-w-96 gap-0.5 text-[10px] text-muted-foreground" aria-hidden="true">{d.hours.map((h) => <span key={h.hour} className="flex-1 text-center">{h.hour % 3 === 0 ? hh(h.hour) : ""}</span>)}</div>
              </div>
              <ul className="flex flex-wrap gap-4 text-xs text-muted-foreground"><li className="flex items-center gap-1"><span className="h-3 w-3 rounded-sm bg-primary/60" aria-hidden="true" />{t("needed")}</li><li className="flex items-center gap-1"><span className="h-3 w-3 rounded-sm bg-red-600" aria-hidden="true" />{t("over")}</li><li className="flex items-center gap-1"><span className="w-4 border-t-2 border-slate-800" aria-hidden="true" />{t("onShift")}</li></ul>
              {d.exceedWindows.map((w) => <p key={w.from} className="text-sm font-medium text-red-700">{t(w.shiftCode ? "overWindow" : "noShift", { from: w.from, to: w.to, need: w.requiredPeak, have: w.shiftCapacity, shift: w.shiftCode })}</p>)}
            </div>
          );
        }}
      </Loaded>
      {csAsMech && <p className="text-sm text-muted-foreground">{t("csAsMech", { hours: csAsMech.hours, month: ym(csAsMech.month), fte: csAsMech.fteEquivalent })}</p>}
    </Card>
  );
}

function Actions({ plan, station, month }: { plan: T.ManpowerPlan; station: string; month: string }) {
  const t = useTranslations("RosterPlatform.manpower.summary");
  const label = useMpLabel("action");
  const detail = useMpLabel("actionDetail");
  const owner = useMpLabel("owner");
  const menu = useMpMenu();
  const nav = useFlightNav();
  const q = useManpower(["gap-actions", plan.planId, plan.calculatedAt, station, month], () => api.getGapActions(plan.planId, station, month), { keep: true });
  return (
    <Card title={t("actionsTitle")}>
      <Loaded q={q} rows={3}>
        {(list) => (!list.length ? <p className="text-sm text-muted-foreground">{t("noActions")}</p> : (
          <ul className="space-y-2">
            {list.map((a, i) => (
              <li key={i} className="rounded-md border border-border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2"><b>{label(a.actionCode)}</b>{a.effect?.cs && <Tag tone="green">{signed(a.effect.cs)} CS</Tag>}{a.effect?.mech && <Tag tone="green">{signed(a.effect.mech)} Mech</Tag>}{a.pendingWith && <Tag tone="amber">{t("pendingWith", { owner: owner(a.pendingWith) })}</Tag>}</div>
                <p className="text-muted-foreground">{a.staff?.length ? a.staff.map((s) => `${s.shortName} (${s.detail})`).join(", ") : detail(a.actionCode, a.params) !== a.actionCode && detail(a.actionCode, a.params)}</p>
                {a.scenarioTemplate && menu.canCreate && <button type="button" className="font-medium text-primary hover:underline" onClick={() => nav({ tab: "scenarios", new: a.scenarioTemplate! })}>{t("tryScenario")}</button>}
              </li>
            ))}
          </ul>
        ))}
      </Loaded>
    </Card>
  );
}

function GapChart({ series }: { series: T.PlanSummary["gapSeries"] }) {
  const t = useTranslations("RosterPlatform.manpower.summary");
  const event = useMpLabel("event");
  const nav = useFlightNav();
  const max = Math.max(1, ...series.flatMap((s) => [Math.abs(s.csGap), Math.abs(s.mechGap)]));
  const bar = (v: number, cls: string) => (
    <span className="relative h-full flex-1" aria-hidden="true">
      <span className={cn("absolute inset-x-0 rounded-sm", cls)} style={v < 0 ? { top: "50%", height: `${(-v / max) * 40}%` } : { bottom: "50%", height: `${(v / max) * 40}%` }} />
      <span className="absolute inset-x-0 text-center text-[11px] tabular-nums" style={v < 0 ? { top: `${50 + (-v / max) * 40}%` } : { bottom: `${50 + (v / max) * 40}%` }}>{signed(v)}</span>
    </span>
  );
  return (
    <Card title={t("gapTitle")} action={<button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => nav({ tab: "plan", view: "station" })}>{t("toPlan")}</button>}>
      <p className="text-xs text-muted-foreground">{t("gapHint")}</p>
      <div className="relative overflow-x-auto overflow-y-hidden">
        <ul className="flex min-w-[46rem] gap-2">
          {series.map((s) => (
            <li key={s.month} className="min-w-0 flex-1 text-center text-xs">
              <span className="sr-only">{t("gapMonth", { month: ym(s.month), cs: signed(s.csGap), mech: signed(s.mechGap) })}</span>
              <div className="relative flex h-40 gap-0.5 before:absolute before:inset-x-0 before:top-1/2 before:border-t before:border-slate-400" aria-hidden="true">{bar(s.csGap, "bg-primary")}{bar(s.mechGap, "bg-amber-500")}</div>
              <div className="text-muted-foreground" aria-hidden="true">{shortYm(s.month)}</div>
              {s.events.map((e) => <div key={e.code} className="font-medium leading-tight">{event(e.code, e.params)}</div>)}
            </li>
          ))}
        </ul>
      </div>
      <ul className="flex gap-4 text-xs text-muted-foreground"><li className="flex items-center gap-1"><span className="h-3 w-3 rounded-sm bg-primary" aria-hidden="true" />CS</li><li className="flex items-center gap-1"><span className="h-3 w-3 rounded-sm bg-amber-500" aria-hidden="true" />Mech</li></ul>
    </Card>
  );
}

function Types({ rows }: { rows: T.PlanSummary["capabilityShortages"] }) {
  const t = useTranslations("RosterPlatform.manpower.summary");
  const href = useHref();
  const head = t("typesTitle");
  if (!rows.length) return <Card title={head}><EmptyState>{t("noTypes")}</EmptyState></Card>;
  return (
    <ReportTable title={head} head={[[t("type")], [t("category")], [t("have"), true], [t("need"), true], [""]]} action={<Link href={href("/roster/certifying-staff")} className="text-sm font-medium text-primary hover:underline">{t("toStaff")}</Link>}>
      {rows.map((r) => <tr key={`${r.aircraftTypeCode}${r.engineCode}${r.category}`}><td>{[r.aircraftTypeCode, r.engineCode].filter(Boolean).join(" · ")}</td><td>{r.category}</td><Num>{r.capable}</Num><Num>{r.requiredMin}</Num><td>{r.gap < 0 ? <Tag tone="red">{r.capable ? t("short", { count: -r.gap }) : t("nobody")}</Tag> : <Tag tone="green">{t(r.gap ? "enough" : "exact")}</Tag>}</td></tr>)}
    </ReportTable>
  );
}

function AllStations({ d }: { d: T.PlanSummary }) {
  const t = useTranslations("RosterPlatform.manpower.summary");
  const { setStationCode } = useRosterContext();
  const o = d.orgTotal;
  return (
    <ReportTable title={t("allStations")} hint={t("allStationsHint")} head={[[t("station")], [t("required"), true], [t("available"), true], [t("gap"), true], [""]]}>
      {d.allStations.map((s) => <tr key={s.stationCode}><td><button type="button" className="font-medium text-primary hover:underline" onClick={() => setStationCode(s.stationCode)}>{s.stationCode}</button></td><Num>{s.required}</Num><Num>{s.available}</Num><Num>{gapText(s.gap)}</Num><td><GapTag gap={s.gap} status={s.status} /></td></tr>)}
      <tr className="bg-muted/40 font-semibold"><td>{t("total")}</td><Num>{o.required}</Num><Num>{o.available}</Num><Num>{gapText(o.gap)}</Num><td>{o.shortageType && <Tag tone={o.shortageType === "ORG_WIDE" ? "red" : "amber"}>{t(`shortage.${o.shortageType}`)}</Tag>}</td></tr>
    </ReportTable>
  );
}
