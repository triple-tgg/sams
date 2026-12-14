"use client";

/** Staff profile (prototypes 14b and 4). Tabs load their own data, so a personal-data view is logged only when the tab is opened. */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Check as CheckIcon, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useRosterAccess, useRosterContext } from "@/components/roster";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import * as api from "@/lib/api/roster-platform/staff/api";
import { useStaff, useStaffWrite } from "@/lib/api/roster-platform/staff/hooks";
import type * as T from "@/lib/api/roster-platform/staff/types";
import type { CheckResult } from "@/lib/api/roster-platform/common/types";
import { addDays, dayMonth, dowLabel, hours, isDate, monthLabel } from "@/lib/roster/schedule/grid";
import { formatStationTime, stationLocalToUtc, stationToday } from "@/lib/roster/time";
import { useFlightNav } from "../../flights/_shared/useFlightFilter";
import { Card, Field, Notice, ShiftChip } from "../../schedule/_shared/common";
import { Tag, DataTable, useDateTime } from "../../settings/_shared/common";
import { EmptyState, Loaded, NotifyButton, Pager, QualTag, Sources, StatCards, TabBar, dateParams, fieldClass, fullDay, useHref, useLabel, useStaffError, useTab } from "./common";
import { Layers, Licences, OverallTag, TypeRatings } from "./StaffDrawer";

const TABS = ["overview", "qualifications", "schedule", "hours", "history"] as const;

export function ProfileView({ id }: { id: number }) {
  const t = useTranslations("RosterPlatform.staff.profile");
  const href = useHref();
  const q = useStaff(["profile", id], () => api.getProfile(id), { enabled: id > 0 });
  const cs = useMenuPermission(MENU.CERTIFYING_STAFF);
  const mech = useMenuPermission(MENU.MECH_STAFF);
  if (!id) return <EmptyState>{t("badId")}</EmptyState>;
  return (
    <Loaded q={q} rows={8}>
      {(p) => {
        const isMech = p.staff.position === "MECH";
        return (
          <div className="space-y-4">
            {(isMech ? mech : cs).canView && <Link href={href(isMech ? "/roster/mech-staff" : "/roster/certifying-staff")} className="text-sm text-primary hover:underline">‹ {t(isMech ? "backMech" : "backCs")}</Link>}
            <Header p={p} id={id} />
            <Body p={p} id={id} />
          </div>
        );
      }}
    </Loaded>
  );
}

function Header({ p, id }: { p: T.StaffProfile; id: number }) {
  const t = useTranslations("RosterPlatform.staff.profile");
  const tc = useTranslations("RosterPlatform.staff");
  const training = useLabel("training");
  const href = useHref();
  const { canView: canAudit } = useMenuPermission(MENU.ROSTER_AUDIT_LOG);
  const s = p.staff;
  const suspended = p.alerts.find((a): a is Extract<T.StaffProfile["alerts"][number], { code: "CRS_SUSPENDED" }> => a.code === "CRS_SUSPENDED");
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary" aria-hidden="true">{s.displayName.split(" ").map((x) => x[0]).slice(0, 2).join("")}</span>
        <div className="min-w-0 space-y-1">
          <h2 className="text-lg font-semibold">{s.displayName}</h2>
          <p className="text-sm text-muted-foreground">{[s.employeeNo, tc(`position.${s.position}`), s.licenseCategories.join(" + "), s.homeStationCode ? t("home", { station: s.homeStationCode }) : tc("noStation"), s.isRotating && t("now", { station: s.currentStationCode ?? "" }), s.team && t("team", { name: s.team.name }), t("since", { month: monthLabel(`${s.employmentStart}-01`) })].filter(Boolean).join(" · ")}</p>
          <div className="flex flex-wrap gap-1">
            {p.alerts.map((a) => <Tag key={a.code} tone={a.code === "CRS_SUSPENDED" ? "red" : "blue"}>{a.code === "CRS_SUSPENDED" ? t("suspended", { date: fullDay(a.from), training: training(a.trainingCode) }) : t("transferAlert", { station: a.toStationCode, date: fullDay(a.effectiveDate) })}</Tag>)}
            {!p.alerts.length && <OverallTag d={p.qualificationSummary} />}
          </div>
          <p className="text-xs text-muted-foreground">{t("logged")}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-2">
        {canAudit && p.allowedActions.includes("VIEW_AUDIT") && <Link href={href(`/roster/reports/audit?entity=Staff&entityId=${id}`)} className="inline-flex h-8 items-center rounded-md border border-border px-3 text-sm hover:bg-muted">{t("audit")}</Link>}
        {suspended?.renewal === "NOT_REGISTERED" && p.allowedActions.includes("NOTIFY_OWNER") && <NotifyButton stationCode={s.currentStationCode} ownerRole="TRAINING" topic="REQUEST_TRAINING_ENROLMENT" label={t("enrol", { training: suspended.trainingCode })} targets={[{ refType: "QUALIFICATION", refId: suspended.qualificationId, staffId: id }]} items={[`${s.displayName} · ${training(suspended.trainingCode)}`]} />}
      </div>
    </header>
  );
}

function Body({ p, id }: { p: T.StaffProfile; id: number }) {
  const t = useTranslations("RosterPlatform.staff.profile");
  const tc = useTranslations("RosterPlatform.staff");
  const can = { overview: true, qualifications: true, schedule: p.allowedActions.includes("VIEW_SCHEDULE"), hours: p.allowedActions.includes("VIEW_HOURS"), history: true };
  const tabs = TABS.filter((x) => can[x]);
  const tab = useTab(tabs);
  return (
    <>
      <TabBar label={tc("tabsLabel")} value={tab} tabs={tabs.map((v) => ({ value: v, label: t(`tab.${v}`) }))} />
      {tab === "overview" && <Overview p={p} id={id} can={can} />}
      {tab === "qualifications" && <Registry p={p} id={id} />}
      {tab === "schedule" && <Schedule p={p} id={id} />}
      {tab === "hours" && <Hours id={id} p={p} />}
      {tab === "history" && <History id={id} />}
    </>
  );
}

const useToday = (p: T.StaffProfile) => {
  const { stations } = useRosterContext();
  const tz = stations.find((s) => s.code === p.staff.currentStationCode)?.timezone ?? "Asia/Bangkok";
  return { tz, today: stationToday(tz) };
};
function More({ tab, children }: { tab: string; children: ReactNode }) {
  const nav = useFlightNav();
  return <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => nav({ tab })}>{children}</button>;
}

// ── Overview ───────────────────────────────────────────────

function Overview({ p, id, can }: { p: T.StaffProfile; id: number; can: { schedule: boolean } }) {
  const t = useTranslations("RosterPlatform.staff.profile");
  const d = p.qualificationSummary;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-4 text-sm"><Card title={t("rights")} action={<More tab="qualifications">{t("details")}</More>}><Licences d={d} /><TypeRatings d={d} /><Layers layers={d.layers.map((l) => ({ ...l, items: l.items.filter((i) => !i.qualification || i.qualification.status !== "VALID" || l.layer !== "PERSON").slice(0, 8) }))} /></Card></div>
        <div className="min-w-0 space-y-4">
          <PendingCard p={p} />
          {p.transferPlan && <Transfer plan={p.transferPlan} />}
          {can.schedule && <Card title={t("next14")} action={<More tab="schedule">{t("details")}</More>}><Days p={p} id={id} /></Card>}
          <Card title={t("recent")} action={<More tab="history">{t("details")}</More>}><Events id={id} perPage={3} /></Card>
        </div>
      </div>
      <Sources list={p.sources} />
    </div>
  );
}

function PendingCard({ p }: { p: T.StaffProfile }) {
  const t = useTranslations("RosterPlatform.staff.profile");
  const tt = useTranslations("RosterPlatform.staff.tracking");
  const tc = useTranslations("RosterPlatform.staff");
  const kind = useLabel("kind");
  const effect = useLabel("effect");
  const origin = useLabel("origin");
  if (!p.pendingConfirmations.length) return null;
  return (
    <Card title={t("pending", { count: p.pendingConfirmations.length })}>
      {p.pendingConfirmations.map((x) => (
        <div key={x.pendingId} className="flex flex-wrap items-start justify-between gap-2 text-sm">
          <div><p>{[kind(x.label.kind), x.label.code ?? x.label.stationCode].filter(Boolean).join(" ")}</p><p className="text-xs text-muted-foreground">{[tc(`owner.${x.ownerRole}`), origin(x.origin), tt("daysCount", { count: x.waitingDays })].join(" · ")}</p><p className="text-xs text-muted-foreground">{effect(x.effect)}</p></div>
          {p.allowedActions.includes("NOTIFY_OWNER") && <NotifyButton stationCode={p.staff.currentStationCode} ownerRole={x.ownerRole} topic="PENDING_CONFIRMATION" label={tt("remind", { owner: tc(`owner.${x.ownerRole}`) })} targets={[{ refType: x.refType, refId: x.pendingId, staffId: p.staff.staffId }]} items={[`${p.staff.displayName} · ${kind(x.label.kind)}`]} />}
        </div>
      ))}
    </Card>
  );
}

function Transfer({ plan }: { plan: NonNullable<T.StaffProfile["transferPlan"]> }) {
  const t = useTranslations("RosterPlatform.staff.profile");
  const item = useLabel("profile.readiness");
  const role = useLabel("owner");
  const href = useHref();
  return (
    <Card title={t("transfer", { from: plan.fromStationCode, to: plan.toStationCode })} action={<Link href={href("/roster/manpower/planning")} className="text-sm font-medium text-primary hover:underline">{t("manpower")}</Link>}>
      <p className="text-sm">{fullDay(plan.effectiveDate)} <Tag tone="blue">{t.has(`plan.${plan.status}`) ? t(`plan.${plan.status}`) : plan.status}</Tag></p>
      <ul className="space-y-1 text-sm">{plan.readiness.map((r, i) => <li key={i} className="flex justify-between gap-2"><span>{item(r.code, r.params)}</span><Tag tone={r.status === "OK" ? "green" : r.status === "MUST_RENEW_BEFORE" ? "red" : "amber"}>{t(`ready.${r.status}`)}{r.ownerRole ? ` · ${role(r.ownerRole)}` : ""}</Tag></li>)}</ul>
      <p className="text-xs text-muted-foreground">{t("onEffect", { assignments: plan.onEffect.futureAssignmentsAfterDate, exceptions: plan.onEffect.personalExceptionsToReview })}</p>
    </Card>
  );
}

// ── Qualifications (registry, prototype 4) ─────────────────

function Registry({ p, id }: { p: T.StaffProfile; id: number }) {
  const t = useTranslations("RosterPlatform.staff.profile");
  const source = useLabel("source");
  const at = useDateTime();
  const access = useRosterAccess(p.staff.currentStationCode);
  const [view, setView] = useState<"ALL" | "HISTORY">("ALL");
  const q = useStaff(["qualifications", id, "FULL"], () => api.getQualifications(id, "FULL"));
  return (
    <Loaded q={q} rows={8}>
      {(d) => {
        const recency = d.layers.flatMap((l) => l.items).filter((i) => i.recency);
        return (
          <div className="grid gap-4 text-sm lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1" role="group" aria-label={t("tab.qualifications")}>{(["ALL", "HISTORY"] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn("h-9 rounded-md px-3 font-medium", view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>{t(`registry.${v}`)}</button>)}</div>
                <div className="flex flex-wrap items-center gap-2">
                  {p.allowedActions.includes("NOTIFY_OWNER") && (["QA", "TRAINING"] as const).map((o) => <NotifyButton key={o} stationCode={p.staff.currentStationCode} ownerRole={o} topic="REQUEST_ADD_OR_RENEW" label={t(`ask.${o}`)} targets={[{ refType: "STAFF", staffId: id }]} items={[p.staff.displayName]} />)}
                  {d.ownerLinks.map((l) => <OwnerLink key={l.href} link={l} />)}
                </div>
              </div>
              {view === "ALL" ? <><Licences d={d} /><TypeRatings d={d} /><Layers layers={d.layers} evidence /></> : !d.history?.length ? <EmptyState>{t("noHistory")}</EmptyState> : (
                <DataTable head={[t("when"), t("what"), t("change"), t("from")]}>{[...d.history].sort((a, b) => b.changedAt.localeCompare(a.changedAt)).map((h, i) => <tr key={i}><td className="whitespace-nowrap">{at(h.changedAt, "D MMM YYYY")}</td><td>{h.item} · {t.has(`field.${h.field}`) ? t(`field.${h.field}`) : h.field}</td><td>{h.oldValue ?? "—"} → {h.newValue ?? "—"}</td><td>{source(h.source)}</td></tr>)}</DataTable>
              )}
            </div>
            <div className="min-w-0 space-y-4">
              <PendingCard p={p} />
              {(["PLANNER", "STATION_MANAGER", "SHIFT_LEAD", "QA"] as const).some((r) => access.hasRole(r)) && <CheckCard p={p} id={id} />}
              {recency.length > 0 && <Card title={t("recency")}>{recency.map((r) => <div key={r.qualification!.id} className="flex justify-between gap-2"><span>{r.qualification!.aircraftTypeCode} <span className="text-muted-foreground">{t("recencyLine", { worked: r.recency!.monthsWorked, window: r.recency!.windowMonths, need: r.recency!.thresholdMonths })}</span></span><QualTag status={r.qualification!.status} /></div>)}{recency.some((r) => r.recency!.estimated) && <p className="text-xs text-muted-foreground">{t("recencyHint")}</p>}</Card>}
            </div>
          </div>
        );
      }}
    </Loaded>
  );
}

/** Only for people who can open the owner's page */
function OwnerLink({ link }: { link: T.StaffQualifications["ownerLinks"][number] }) {
  const t = useTranslations("RosterPlatform.staff.profile");
  const href = useHref();
  const { canView } = useMenuPermission(link.menuCode);
  return canView ? <Link href={href(link.href)} className="font-medium text-primary hover:underline">{t(`open.${link.ownerRole}`)}</Link> : null;
}

/** May this person do the job at a given time? The server decides. */
function CheckCard({ p, id }: { p: T.StaffProfile; id: number }) {
  const t = useTranslations("RosterPlatform.staff.profile");
  const { stations } = useRosterContext();
  const { today } = useToday(p);
  const onError = useStaffError();
  const all = { stationCode: "", stationBasis: "HOME" as const, date: today };
  const engines = useStaff(["engine-summary", all], () => api.getEngineSummary(all));
  const airlines = useStaff(["airlines", all], () => api.searchAirlines(all));
  const options = (engines.data?.families ?? []).flatMap((f) => f.engines.map((e) => ({ type: f.familyCode, engine: e.engineCode })));
  const [f, setF] = useState({ aircraft: "", station: p.staff.currentStationCode ?? "", airline: "", date: today, time: "08:00", role: p.staff.position === "MECH" ? "MECH" : (p.staff.licenseCategories[0] ?? "B1") });
  const [result, setResult] = useState<CheckResult | null>(null);
  const check = useStaffWrite(api.checkQualification);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setResult(null); };
  const ready = f.aircraft && f.station && isDate(f.date) && /^\d\d:\d\d$/.test(f.time);
  const run = () => {
    const [type, engine] = f.aircraft.split("|");
    const tz = stations.find((s) => s.code === f.station)?.timezone ?? "Asia/Bangkok";
    check.mutate({ staffIds: [id], role: f.role as "B1", at: stationLocalToUtc(f.date, f.time, tz), gates: [3, 4, 5], context: { stationCode: f.station, airlineCode: f.airline || null, aircraftTypeCodes: [type], engineCode: engine, workType: "FULL_CRS" } }, { onSuccess: (r) => setResult(r.results[0]?.checkResult ?? null), onError });
  };
  return (
    <Card title={t("check.title")}>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label={t("check.aircraft")} required><select value={f.aircraft} onChange={set("aircraft")} className={fieldClass}><option value="">{t("check.choose")}</option>{options.map((o) => <option key={`${o.type}|${o.engine}`} value={`${o.type}|${o.engine}`}>{o.type} {o.engine}</option>)}</select></Field>
        <Field label={t("check.role")} required><select value={f.role} onChange={set("role")} className={fieldClass}><option>B1</option><option>B2</option><option value="MECH">Mech</option></select></Field>
        <Field label={t("check.station")} required><select value={f.station} onChange={set("station")} className={fieldClass}><option value="">{t("check.choose")}</option>{stations.map((s) => <option key={s.code}>{s.code}</option>)}</select></Field>
        <Field label={t("check.airline")}><select value={f.airline} onChange={set("airline")} className={fieldClass}><option value="">{t("check.anyAirline")}</option>{(airlines.data ?? []).map((a) => <option key={a.airlineCode} value={a.airlineCode}>{a.airlineCode} {a.airlineName}</option>)}</select></Field>
        <Field label={t("check.date")} required><input type="date" value={f.date} onChange={set("date")} className={fieldClass} /></Field>
        <Field label={t("check.time")} required><input type="time" value={f.time} onChange={set("time")} className={fieldClass} /></Field>
      </div>
      <Button type="button" size="md" disabled={!ready || check.isPending} onClick={run}>{t("check.run")}</Button>
      {result && <CheckLayers result={result} mech={f.role === "MECH"} />}
    </Card>
  );
}
function CheckLayers({ result, mech }: { result: CheckResult; mech: boolean }) {
  const t = useTranslations("RosterPlatform.staff.profile.check");
  const rule = useTranslations("RosterPlatform.rules");
  const layers = [{ gate: 3, layer: "ORG_APPROVAL" }, { gate: 5, layer: "CUSTOMER" }, { gate: 4, layer: "PERSON" }];
  const tc = useTranslations("RosterPlatform.staff");
  const ok = result.outcome !== "BLOCK";
  return (
    <div className="space-y-2 text-sm" role="status">
      <p className={cn("rounded-md px-3 py-2 font-semibold", ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800")}>{t(`${mech ? "mech" : "cs"}${ok ? "Yes" : "No"}`)}</p>
      <ol className="space-y-1">
        {layers.map(({ gate, layer }, n) => {
          const items = result.items.filter((i) => i.gate === gate);
          const bad = items.some((i) => i.severity === "BLOCK");
          const Icon = bad ? X : CheckIcon;
          return (
            <li key={gate} className="flex gap-2">
              {items.length ? <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", bad ? "text-red-700" : "text-emerald-700")} aria-hidden="true" /> : <span className="w-4 shrink-0 text-center text-muted-foreground">–</span>}
              <div><p className="font-medium">{n + 1}. {tc(`layer.${layer}`)}</p>{items.length ? items.map((i, k) => <p key={k} className="text-xs text-muted-foreground">{rule.has(i.ruleCode) ? rule(i.ruleCode, dateParams((i.params ?? {}) as T.Params)) : i.ruleCode}</p>) : <p className="text-xs text-muted-foreground">{t("notChecked")}</p>}</div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ── Schedule ───────────────────────────────────────────────

function Days({ p, id, selected, onSelect }: { p: T.StaffProfile; id: number; selected?: string; onSelect?: (d: string) => void }) {
  const t = useTranslations("RosterPlatform.staff.profile");
  const { today } = useToday(p);
  const to = addDays(today, 13);
  const q = useStaff(["schedule", id, today, to, selected ?? today], () => api.getStaffSchedule(id, today, to, selected ?? today), { keep: true });
  return (
    <Loaded q={q} rows={1}>
      {(d) => (
        <div className="space-y-2">
          <div className="grid grid-cols-7 gap-1">
            {d.days.map((x) => {
              const body = <><span className="block text-[11px] text-muted-foreground">{dowLabel(x.date)} {dayMonth(x.date)}</span><ShiftChip code={x.shiftCode} />{x.isRotate && <span className="block text-[10px]">{x.stationCode}</span>}</>;
              const cls = cn("rounded-md border p-1 text-center", x.canCertify || x.shiftCode === "OFF" ? "border-border" : "border-2 border-red-500", selected === x.date && "bg-primary/10");
              return onSelect ? <button key={x.date} type="button" className={cls} aria-pressed={selected === x.date} onClick={() => onSelect(x.date)}>{body}</button> : <div key={x.date} className={cls}>{body}</div>;
            })}
          </div>
          {d.days.some((x) => !x.canCertify && x.shiftCode !== "OFF") && <p className="text-xs text-red-800">{t("noCertify")}</p>}
          {d.pattern && <p className="text-xs text-muted-foreground">{t("pattern", { team: d.pattern.teamName, days: d.pattern.summary.D ?? 0, nights: d.pattern.summary.N ?? 0, off: d.pattern.summary.OFF ?? 0 })}</p>}
        </div>
      )}
    </Loaded>
  );
}
function Schedule({ p, id }: { p: T.StaffProfile; id: number }) {
  const t = useTranslations("RosterPlatform.staff.profile");
  const level = useLabel("profile.level");
  const href = useHref();
  const { today, tz } = useToday(p);
  const { timeDisplay } = useRosterContext();
  const { canView } = useMenuPermission(MENU.ROSTER_SCHEDULE);
  const [date, setDate] = useState(today);
  const to = addDays(today, 13);
  const q = useStaff(["schedule", id, today, to, date], () => api.getStaffSchedule(id, today, to, date), { keep: true });
  return (
    <div className="space-y-4">
      <Days p={p} id={id} selected={date} onSelect={setDate} />
      {canView && <Link href={href(`/roster/schedule?view=month&station=${p.staff.currentStationCode ?? ""}&q=${encodeURIComponent(p.staff.employeeNo)}`)} className="text-sm font-medium text-primary hover:underline">{t("month")}</Link>}
      <h3 className="font-semibold">{t("flights", { date: fullDay(date) })}</h3>
      <Loaded q={q}>
        {(d) => !d.flights.length ? <EmptyState>{t("noFlights")}</EmptyState> : (
          <DataTable head={[timeDisplay, t("flight"), t("reg"), t("type"), t("role"), t("levelCol")]}>{d.flights.map((f) => <tr key={`${f.flightId}${f.role}`}><td className="tabular-nums">{formatStationTime(f.sta, tz, timeDisplay)}</td><td>{f.flightNo}</td><td>{f.registration ?? "—"}</td><td>{f.aircraftTypeCode ?? "—"}</td><td>{f.role}</td><td>{level(f.level)}</td></tr>)}</DataTable>
        )}
      </Loaded>
    </div>
  );
}

// ── Hours and fairness ─────────────────────────────────────

function Hours({ id, p }: { id: number; p: T.StaffProfile }) {
  const t = useTranslations("RosterPlatform.staff.profile.hours");
  const { today } = useToday(p);
  const [month, setMonth] = useState(today.slice(0, 7));
  const valid = /^\d{4}-\d{2}$/.test(month);
  const q = useStaff(["hours", id, month], () => api.getStaffHours(id, month), { keep: true, enabled: valid });
  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2 text-sm">{t("month")}<input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className={`${fieldClass} !w-auto`} /></label>
      <Loaded q={q}>
        {(d) => {
          const m = d.max7Days;
          const over = m.dutyMin > m.limitDutyMin;
          return (
            <div className="space-y-4">
              <StatCards items={[
                { label: t("total"), value: t("pair", { duty: hours(d.monthTotals.dutyMin), net: hours(d.monthTotals.netMin) }), hint: [d.monthTotals.actualUntil ? t("actual", { date: fullDay(d.monthTotals.actualUntil) }) : t("notStarted"), t("plan", { hours: hours(d.monthTotals.plannedDutyMin) })].join(" · ") },
                { label: t("max7"), value: t("pair", { duty: hours(m.dutyMin), net: hours(m.netMin) }), hint: t("max7Hint", { duty: hours(m.limitDutyMin), net: hours(m.limitNetMin), date: fullDay(m.windowEnd) }), tone: over ? "red" : undefined },
                { label: t("ot"), value: hours(d.ot6Months.totalMin), hint: d.ot6Months.maxMonth ? t("otHint", { month: monthLabel(`${d.ot6Months.maxMonth.month}-01`), hours: hours(d.ot6Months.maxMonth.otMin) }) : undefined },
                { label: t("nights"), value: `${d.fairness.nightShiftsVsStationAvg > 0 ? "+" : ""}${d.fairness.nightShiftsVsStationAvg}`, hint: t("nightsHint", { count: d.fairness.windowMonths }) },
                { label: t("holidays"), value: d.fairness.publicHolidaysWorked, hint: String(d.fairness.year) },
                ...(d.leaveBalance ? [{ label: t("leave"), value: d.leaveBalance.annualLeaveDays, hint: t("leaveHint") }] : []),
              ]} />
              {([["duty", m.dutyMin, m.limitDutyMin], ["net", m.netMin, m.limitNetMin]] as const).map(([k, v, limit]) => <div key={k} className="space-y-1 text-sm"><div className="flex justify-between"><span>{t(k)}</span><span className="tabular-nums">{hours(v)} / {hours(limit)} h</span></div><div className="h-2.5 rounded bg-muted" aria-hidden="true"><div className={cn("h-full rounded", v > limit ? "bg-red-500" : v > limit * 0.9 ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${Math.min(100, (v / limit) * 100)}%` }} /></div></div>)}
              <Notice>{t("hint")}</Notice>
            </div>
          );
        }}
      </Loaded>
    </div>
  );
}

// ── History ────────────────────────────────────────────────

function Events({ id, perPage, page = 1, onTotal }: { id: number; perPage: number; page?: number; onTotal?: (total: number) => ReactNode }) {
  const t = useTranslations("RosterPlatform.staff.profile");
  const text = useLabel("profile.event");
  const role = useLabel("owner");
  const at = useDateTime();
  const href = useHref();
  const { canView } = useMenuPermission(MENU.ROSTER_AUDIT_LOG);
  const q = useStaff(["history", id, page, perPage], () => api.searchHistory(id, page, perPage), { keep: true });
  return (
    <Loaded q={q} rows={2}>
      {(d) => !d.items.length ? <p className="text-sm text-muted-foreground">{t("noHistory")}</p> : (
        <>
          <ul className="space-y-2 text-sm">{d.items.map((e, i) => <li key={i} className="border-l-2 border-border pl-3"><p>{text(e.code, dateParams(e.params))}</p><p className="text-xs text-muted-foreground">{at(e.at, "D MMM YYYY HH:mm")} · {e.actor.kind === "SYSTEM" ? t("system") : role(e.actor.role ?? "")}{e.auditId && canView && <> · <Link href={href(`/roster/reports/audit?auditId=${e.auditId}`)} className="text-primary hover:underline">{t("audit")}</Link></>}</p></li>)}</ul>
          {onTotal?.(d.total)}
        </>
      )}
    </Loaded>
  );
}
function History({ id }: { id: number }) {
  const [page, setPage] = useState(1);
  return <Events id={id} page={page} perPage={20} onTotal={(total) => <Pager page={page} size={20} total={total} onPage={setPage} />} />;
}
