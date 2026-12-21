"use client";

/** Audit log (33e): who changed what, when and why. Nothing here can be edited. */
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check as Ok, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { CheckResultPanel, useRosterContext } from "@/components/roster";
import { useDebounce } from "@/hooks/useDebounce";
import { hasRole } from "@/lib/roster/access";
import * as api from "@/lib/api/roster-platform/reports/api";
import { useReport } from "@/lib/api/roster-platform/reports/hooks";
import { AUDIT_CATEGORIES, type AuditCategory, type AuditRow, type AuditSearch, type Params } from "@/lib/api/roster-platform/reports/types";
import { addDays, hours, isDate } from "@/lib/roster/schedule/grid";
import { stationLocalToUtc, stationToday } from "@/lib/roster/time";
import { fieldClass } from "../../flights/_shared/AssignBits";
import { useFlightNav } from "../../flights/_shared/useFlightFilter";
import { Card, Field, Notice, useReasonText } from "../../schedule/_shared/common";
import { DataTable, Tag, useDateTime } from "../../settings/_shared/common";
import { Check, EmptyState, Loaded, Pager, SearchInput, dateParams, useStationScope } from "../../staff/_shared/common";
import { Person, ReportFrame, useReportLabel } from "./common";

const SIZE = 50;
const MAX_DAYS = 366;

function useSummary() {
  const text = useReportLabel("audit.summary");
  const rule = useTranslations("RosterPlatform.settings.rules.name");
  return (s: { code: string; params: Params }) => {
    const params = dateParams(s.params);
    return text(s.code, params.rule && rule.has(String(params.rule)) ? { ...params, rule: rule(String(params.rule)) } : params);
  };
}
function useCategories() {
  const { me } = useRosterContext();
  const grants = me?.permissions.filter((p) => p.code === "AUDIT_VIEW") ?? [];
  // A grant without a list covers every category
  return AUDIT_CATEGORIES.filter((c) => grants.some((g) => !g.categories || g.categories.includes(c)));
}

export function AuditLog() {
  const t = useTranslations("RosterPlatform.reports.audit");
  const ts = useTranslations("RosterPlatform.staff");
  const params = useSearchParams();
  const nav = useFlightNav();
  const at = useDateTime();
  const summary = useSummary();
  const reasonText = useReasonText("ROSTER_EDIT");
  const { me, timezone } = useRosterContext();
  const { station, today } = useStationScope();
  const categories = useCategories();
  const [text, setText] = useState("");
  const words = useDebounce(text.trim(), 300);

  const get = (k: string) => params.get(k);
  const entity = get("entity");
  const to = isDate(get("dto")) ? get("dto")! : today;
  const from = isDate(get("dfrom")) ? get("dfrom")! : addDays(to, entity ? -(MAX_DAYS - 1) : -29);
  const cat = categories.find((c) => c === get("cat"));
  const actor = get("actor") === "USER" || get("actor") === "SYSTEM" ? (get("actor") as "USER" | "SYSTEM") : "";
  const noReason = get("noReason") === "1";
  const page = Math.max(1, Number(get("page")) || 1);
  const open = Number(get("auditId")) || 0;
  const valid = from <= to && addDays(from, MAX_DAYS - 1) >= to;
  const set = (patch: Record<string, string | null>) => nav({ ...patch, page: null });

  const search: AuditSearch = {
    dateFrom: stationLocalToUtc(from, "00:00", timezone), dateTo: stationLocalToUtc(addDays(to, 1), "00:00", timezone),
    // A link to one record must find it at any station
    stationCodes: station && !entity ? [station] : [], actorKinds: actor ? [actor] : [], categories: cat ? [cat] : [],
    ...(entity ? { entity, entityId: Number(get("entityId")) || undefined } : {}), missingReason: noReason, q: words || undefined, page, perPage: SIZE,
  };
  const q = useReport(["audit", search], () => api.searchAudit(search), { enabled: valid && categories.length > 0, keep: true });
  if (!categories.length) return <EmptyState>{ts("noAccess")}</EmptyState>;
  const canLookUp = (["PLANNER", "STATION_MANAGER", "QA", "COMPLIANCE"] as const).some((r) => hasRole(me, r, station || null));
  const { page: _page, perPage: _size, ...exportFilter } = search;
  const day = (key: "dfrom" | "dto", value: string) => <input type="date" aria-label={t(key)} value={value} max={key === "dfrom" ? to : today} onChange={(e) => set({ [key]: e.target.value || null })} className={cn(fieldClass, "w-36 sm:w-40")} />;
  const filters = (
    <>
      <span className="flex items-center gap-1.5">{day("dfrom", from)}<span aria-hidden="true">–</span>{day("dto", to)}</span>
      <select aria-label={t("actor")} value={actor} onChange={(e) => set({ actor: e.target.value || null })} className={cn(fieldClass, "w-auto")}><option value="">{t("anyone")}</option><option value="USER">{t("people")}</option><option value="SYSTEM">{t("system")}</option></select>
      <SearchInput value={text} onChange={(v) => { setText(v); if (page > 1) set({}); }} placeholder={t("search")} />
      <Check checked={noReason} onChange={(v) => set({ noReason: v ? "1" : null })}>{t("noReasonOnly")}</Check>
    </>
  );
  return (
    <ReportFrame slug="audit" code="AUDIT_LOG" exportFilter={valid ? exportFilter : null} relativeFilter={{ stationCodes: station ? [station] : [] }} filters={filters}>
      {canLookUp && <LookUp />}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">{t("changes")}</h2>
        {entity && <Notice>{t("oneRecord", { entity: t.has(`entity.${entity}`) ? t(`entity.${entity}`) : entity, id: get("entityId") ?? "" })} <button type="button" className="font-medium underline" onClick={() => set({ entity: null, entityId: null })}>{t("showAll")}</button></Notice>}
        <div className="flex flex-wrap gap-1" role="group" aria-label={t("category")}>
          {([undefined, ...categories] as (AuditCategory | undefined)[]).map((c) => <button key={c ?? "ALL"} type="button" aria-pressed={cat === c} onClick={() => set({ cat: c ?? null })} className={cn("rounded-full border px-3 py-1 text-xs font-medium", cat === c ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted")}>{t(`cat.${c ?? "ALL"}`)}</button>)}
        </div>
        {!valid ? <Notice tone="warn">{t("badRange", { max: MAX_DAYS })}</Notice> : (
          <Loaded q={q} rows={8}>
            {(d) => !d.items.length ? <EmptyState>{t("none")}</EmptyState> : (
              <>
                <DataTable head={[t("time"), t("by"), t("area"), t("what"), t("reason")]}>
                  {d.items.map((r) => (
                    <tr key={r.auditId} className="hover:bg-muted/30">
                      <td className="whitespace-nowrap tabular-nums">{at(r.at, "D MMM YYYY HH:mm")}</td>
                      <td className="whitespace-nowrap"><Actor r={r} /></td>
                      <td className="whitespace-nowrap">{t(`cat.${r.category}`)}<span className="block text-xs text-muted-foreground">{r.stationCode}</span></td>
                      <td className="min-w-64"><button type="button" className="text-left text-primary hover:underline" onClick={() => nav({ auditId: String(r.auditId) })}>{summary(r.summary)}</button></td>
                      <td className="min-w-40">{r.reason ? reasonText(r.reason) : r.reasonRequired ? <span className="font-medium text-orange-700">{t("noReason")}</span> : "—"}</td>
                    </tr>
                  ))}
                </DataTable>
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="pt-2 text-xs text-muted-foreground">{t("found", { count: d.total })}</span><Pager page={page} size={SIZE} total={d.total} onPage={(p) => nav({ page: String(p) })} /></div>
              </>
            )}
          </Loaded>
        )}
      </section>
      {open > 0 && <AuditSheet id={open} onClose={() => nav({ auditId: null })} />}
    </ReportFrame>
  );
}
function Actor({ r }: { r: Pick<AuditRow, "actorKind" | "actorName" | "actorRole"> }) {
  const t = useTranslations("RosterPlatform.reports.audit");
  const role = useTranslations("RosterPlatform.settings.roleName");
  if (r.actorKind === "SYSTEM") return <span className="text-muted-foreground">{t("system")}</span>;
  return <>{r.actorName}<span className="block text-xs text-muted-foreground">{r.actorRole && role.has(r.actorRole) ? role(r.actorRole) : r.actorRole}</span></>;
}

function AuditSheet({ id, onClose }: { id: number; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.reports.audit");
  const field = useReportLabel("audit.field");
  const summary = useSummary();
  const nav = useFlightNav();
  const at = useDateTime();
  const reasonText = useReasonText("ROSTER_EDIT");
  const q = useReport(["audit-detail", id], () => api.getAudit(id));
  const show = (v: string | number | null) => (v === null || v === "" ? "—" : String(v));
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg" aria-describedby={undefined}>
        <SheetTitle>{t("entry", { id })}</SheetTitle>
        <div className="mt-3 text-sm">
          <Loaded q={q}>
            {(d) => (
              <div className="space-y-4">
                <p className="font-medium">{summary(d.summary)}</p>
                <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-2 gap-y-1.5">
                  <dt className="text-muted-foreground">{t("time")}</dt><dd>{at(d.at, "D MMM YYYY HH:mm:ss")}</dd>
                  <dt className="text-muted-foreground">{t("by")}</dt><dd><Actor r={d} /></dd>
                  <dt className="text-muted-foreground">{t("area")}</dt><dd>{[t(`cat.${d.category}`), d.stationCode].filter(Boolean).join(" · ")}</dd>
                  <dt className="text-muted-foreground">{t("reason")}</dt><dd>{d.reason ? reasonText(d.reason) : d.reasonRequired ? <span className="font-medium text-orange-700">{t("noReason")}</span> : "—"}</dd>
                  {d.ruleSetVersion && <><dt className="text-muted-foreground">{t("ruleSet")}</dt><dd>{d.ruleSetVersion}</dd></>}
                </dl>
                {d.changes.length > 0 && <DataTable head={[t("fieldName"), t("before"), t("after")]}>{d.changes.map((c) => <tr key={c.field}><td>{field(c.field)}</td><td className="text-red-800">{show(c.before)}</td><td className="text-emerald-800">{show(c.after)}</td></tr>)}</DataTable>}
                {d.checkResult && <section className="space-y-1"><h3 className="font-semibold">{t("check")}</h3><CheckResultPanel result={d.checkResult} /></section>}
                {d.relatedAuditIds.length > 0 && <p>{t("related")} {d.relatedAuditIds.map((x) => <button key={x} type="button" className="mr-2 font-medium text-primary hover:underline" onClick={() => nav({ auditId: String(x) })}>#{x}</button>)}</p>}
                <p className="text-xs text-muted-foreground">{t("readOnly")}</p>
              </div>
            )}
          </Loaded>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Who looked after an aircraft at a moment, and with which authorization (R-13) */
function LookUp() {
  const t = useTranslations("RosterPlatform.reports.audit");
  const gate = useReportLabel("audit.gate");
  const work = useReportLabel("workType");
  const role = useTranslations("RosterPlatform.settings.roleName");
  const source = useTranslations("RosterPlatform.staff.source");
  const at = useDateTime();
  const { timezone } = useRosterContext();
  const [reg, setReg] = useState("");
  const [date, setDate] = useState(() => stationToday(timezone));
  const [time, setTime] = useState("12:00");
  const [asked, setAsked] = useState<{ reg: string; at: string } | null>(null);
  const q = useReport(["point", asked], () => api.pointInTime(asked!.reg, asked!.at), { enabled: !!asked });
  const missing = q.isError && (q.error as { status?: number }).status === 404;
  return (
    <Card title={t("lookUp")}>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (reg.trim() && date && time) setAsked({ reg: reg.trim().toUpperCase(), at: stationLocalToUtc(date, time, timezone) }); }}>
        <Field label={t("registration")}><input value={reg} maxLength={12} onChange={(e) => setReg(e.target.value)} placeholder="HS-ABC" className={cn(fieldClass, "w-36 uppercase placeholder:normal-case")} /></Field>
        <Field label={t("date")}><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={cn(fieldClass, "w-36 sm:w-40")} /></Field>
        <Field label={t("timeLt")}><input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={cn(fieldClass, "w-32")} /></Field>
        <Button type="submit" size="md" disabled={!reg.trim() || !date || !time}>{t("find")}</Button>
      </form>
      {asked && (missing ? <EmptyState>{t("notFound")}</EmptyState> : (
        <Loaded q={q} rows={3}>
          {(d) => (
            <div className="space-y-3 text-sm">
              <div className="grid gap-3 md:grid-cols-2">
                {d.people.map((p) => (
                  <div key={p.staffId} className="space-y-1 rounded-md border border-border p-3">
                    <p><Person id={p.staffId} name={p.shortName} sub={p.employeeNo} /> <Tag tone="blue">{[p.role === "MECH" ? "Mech" : `CS (${p.role})`, p.aircraftTypeCode].filter(Boolean).join(" · ")}</Tag></p>
                    <ul>{p.gates.map((g) => <li key={g.code} className="flex items-center gap-1.5">{g.ok ? <Ok className="h-4 w-4 text-emerald-700" aria-label={t("passed")} /> : <X className="h-4 w-4 text-red-700" aria-label={t("failed")} />}{gate(g.code, { ...g.params, ...(g.params.actualMin ? { hours: hours(Number(g.params.actualMin)) } : {}) })}</li>)}</ul>
                    <p className="text-xs text-muted-foreground">{t("authFrom", { source: source.has(p.qualificationSource.source) ? source(p.qualificationSource.source) : p.qualificationSource.source, time: at(p.qualificationSource.syncedAt) })}</p>
                  </div>
                ))}
              </div>
              {!d.people.length && <EmptyState>{t("nobody")}</EmptyState>}
              <p className="text-xs text-muted-foreground">{[`${d.flight.label} ${d.flight.registration}`, work(d.flight.workType), d.flight.stationCode, t("version", { version: d.rosterVersion }), d.confirmed && t("confirmed", { name: d.confirmed.byName, role: role.has(d.confirmed.byRole) ? role(d.confirmed.byRole) : d.confirmed.byRole, time: at(d.confirmed.at) })].filter(Boolean).join(" · ")}</p>
              <p className="text-xs text-muted-foreground">{t("asOfThen")}</p>
            </div>
          )}
        </Loaded>
      ))}
    </Card>
  );
}
