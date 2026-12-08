"use client";

/** Manning standards (prototype 29): people needed per customer, aircraft type and work. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useRosterContext } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/settings/api";
import { useSettings } from "@/lib/api/roster-platform/settings/hooks";
import type { Reason } from "@/lib/api/roster-platform/common/types";
import type { ManningDetail, ManningSearch, ManningStandard, ManningWorkType, ManningWrite, ReviewStatus } from "@/lib/api/roster-platform/settings/types";
import { useDebounce } from "@/hooks/useDebounce";
import { addMonths, monthStart } from "@/lib/roster/schedule/grid";
import { stationToday } from "@/lib/roster/time";
import { EmptyState, QueryState, fieldClass } from "../../flights/_shared/AssignBits";
import { CancelButton, Card, Field, Modal, Notice, useDryRun } from "../../schedule/_shared/common";
import { ApproveReject, DataTable, NumberInput, Tag, fullDay, useCodeLabel, useDateTime, useErrorText, useSave, useSettingsPerm } from "./common";

const WORK: ManningWorkType[] = ["FULL_CRS", "NIGHTSTOP", "MARSHALLING", "TOWING", "ON_CALL"];
const REVIEW: ReviewStatus[] = ["NOT_REVIEWED", "CONTRACT_CHANGED", "REVIEWED_USE_DEFAULT", "NEEDS_SPECIFIC"];
type Start = { airlineCode: string; aircraftTypeCode: string; contractRef: string; from: string };

export function ManningPage() {
  const { stationCode } = useRosterContext();
  return stationCode ? <Station key={stationCode} stationCode={stationCode} /> : null;
}

function Station({ stationCode }: { stationCode: string }) {
  const t = useTranslations("RosterPlatform.settings.manning");
  const perm = useSettingsPerm();
  const { timezone } = useRosterContext();
  const q = useSettings(["manning", stationCode], () => api.searchManning(stationCode));
  const customers = useSettings(["default-customers", stationCode], () => api.getDefaultCustomers(stationCode, stationToday(timezone).slice(0, 7)));
  const [airline, setAirline] = useState("");
  const [type, setType] = useState("");
  const [work, setWork] = useState("");
  const [picked, setPicked] = useState<number | null>(null);
  const [adding, setAdding] = useState<Partial<Start> | null>(null);
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} />;
  const data: ManningSearch = q.data;
  const uniq = (a: (string | null)[]) => [...new Set(a.filter((x): x is string => !!x))].sort();
  const airlineName = new Map(data.items.filter((i) => i.airlineCode).map((i) => [i.airlineCode!, i.airlineName ?? i.airlineCode!]));
  const shown = data.items.filter((i) => (!airline || (airline === "DEFAULT" ? !i.airlineCode : i.airlineCode === airline)) && (!type || i.aircraftTypeCode === type) && (!work || i.workType === work));
  const groups = [...uniq(shown.map((i) => i.airlineCode)), null].map((code) => ({ code, rows: shown.filter((i) => i.airlineCode === code) })).filter((g) => g.rows.length);
  const canAdd = perm.create("MANNING_EDIT");
  const pick = (label: string, value: string, set: (v: string) => void, options: [string, string][]) => <select aria-label={label} value={value} onChange={(e) => set(e.target.value)} className={cn(fieldClass, "w-auto")}><option value="">{label}</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
  return (
    <div className="space-y-4">
      {data.alerts.map((a, i) => (
        <Notice key={i} tone="warn"><span className="flex flex-wrap items-center justify-between gap-2"><span>{t.has(`alert.${a.code}`) ? t(`alert.${a.code}`, { ...a.params, date: fullDay(a.params.startDate) }) : a.code}</span>{canAdd && <Button type="button" size="sm" variant="outline" onClick={() => setAdding({ airlineCode: a.params.airlineCode, aircraftTypeCode: a.params.aircraftTypeCode, contractRef: a.params.contractRef, from: a.params.startDate })}>{t("create")}</Button>}</span></Notice>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {pick(t("allCustomers"), airline, setAirline, [...airlineName].sort().map(([c, n]): [string, string] => [c, n]).concat([["DEFAULT", t("default")]]))}
        {pick(t("allTypes"), type, setType, uniq(data.items.map((i) => i.aircraftTypeCode)).map((x) => [x, x]))}
        {pick(t("allWork"), work, setWork, WORK.map((w) => [w, t(`work.${w}`)]))}
        <span className="text-sm text-muted-foreground">{t("summary", { rules: data.summary.ruleCount, customers: data.summary.customerCount })}</span>
        {canAdd && <Button type="button" size="md" className="ml-auto" onClick={() => setAdding({})}>{t("create")}</Button>}
      </div>
      <p className="text-sm text-muted-foreground">{t("order")}</p>
      <div className={cn("grid items-start gap-4", picked && "xl:grid-cols-[minmax(0,1fr)_26rem]")}>
        {!shown.length ? <EmptyState>{t("none")}</EmptyState> : (
          <DataTable head={[t("customer"), t("type"), t("workLabel"), "B1", "B2", "Mech", t("extra"), t("status")]}>
            {groups.flatMap((g) => g.rows.map((i, n) => (
              <tr key={i.id} className={cn("cursor-pointer hover:bg-muted/40", picked === i.id && "bg-primary/5")} onClick={() => setPicked(i.id)}>
                <td className="font-medium">{n === 0 && (g.code ? airlineName.get(g.code) : t("default"))}</td>
                <td>{i.aircraftTypeCode ?? t("any")}</td>
                <td><button type="button" className="text-left font-medium text-primary hover:underline" onClick={() => setPicked(i.id)}>{t(`work.${i.workType}`)}</button></td>
                <td className="tabular-nums">{i.b1}</td><td className="tabular-nums">{i.b2}</td><td className="tabular-nums">{i.mech}</td>
                <td>{i.extraQualifications.join(", ") || "—"}</td>
                <td>{i.pendingChange ? <Tag tone="amber">{t(`state.${i.pendingChange.status}`)}</Tag> : <Tag tone={i.status === "APPROVED" ? "green" : "grey"}>{t(`state.${i.status}`)}</Tag>}</td>
              </tr>
            )))}
          </DataTable>
        )}
        {picked && <Panel key={picked} id={picked} onClose={() => setPicked(null)} />}
      </div>
      <Card title={t("defaultTitle")}>
        <p className="text-sm text-muted-foreground">{t("defaultHint")}</p>
        {!customers.data ? <QueryState isError={customers.isError} onRetry={() => void customers.refetch()} rows={2} /> : !customers.data.length ? <EmptyState>{t("noDefault")}</EmptyState> : <Customers stationCode={stationCode} items={customers.data} canEdit={perm.edit("MANNING_EDIT")} />}
      </Card>
      {adding && <Create stationCode={stationCode} start={adding} airlines={[...new Map([...airlineName, ...(customers.data ?? []).map((c) => [c.airlineCode, c.airlineName] as [string, string])])]} types={uniq(data.items.map((i) => i.aircraftTypeCode))} onClose={() => setAdding(null)} onDone={(m) => (setPicked(m.id), setAdding(null))} />}
    </div>
  );
}

function Customers({ stationCode, items, canEdit }: { stationCode: string; items: Awaited<ReturnType<typeof api.getDefaultCustomers>>; canEdit: boolean }) {
  const t = useTranslations("RosterPlatform.settings.manning");
  const review = useSave((v: { code: string; status: ReviewStatus }) => api.reviewDefaultCustomer(stationCode, v.code, v.status));
  return (
    <DataTable head={[t("customer"), t("perWeek"), t("review")]}>
      {items.map((c) => (
        <tr key={c.airlineCode}>
          <td>{c.airlineName} <span className="text-muted-foreground">{c.airlineCode}</span></td>
          <td className="tabular-nums">{c.flightsPerWeek}</td>
          <td><select aria-label={t("reviewOf", { name: c.airlineName })} disabled={!canEdit || review.pending} value={c.reviewStatus} onChange={(e) => review.save({ code: c.airlineCode, status: e.target.value as ReviewStatus })} className={cn(fieldClass, "max-w-64")}>{REVIEW.map((r) => <option key={r} value={r}>{t(`reviewStatus.${r}`)}</option>)}</select></td>
        </tr>
      ))}
    </DataTable>
  );
}

function Panel({ id, onClose }: { id: number; onClose: () => void }) {
  const q = useSettings(["manning-detail", id], () => api.getManning(id));
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} />;
  const s = q.data.standard;
  return <Detail key={`${s.rowVersion}${s.pendingChange?.id}${s.pendingChange?.status}`} data={q.data} onClose={onClose} />;
}

function Detail({ data, onClose }: { data: ManningDetail; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.manning");
  const ts = useTranslations("RosterPlatform.settings");
  const scope = useCodeLabel("manning.scope");
  const sla = useCodeLabel("manning.sla");
  const at = useDateTime();
  const errorText = useErrorText();
  const perm = useSettingsPerm();
  const { timezone } = useRosterContext();
  const s: ManningStandard = data.standard;
  const c = s.pendingChange;
  const base = c?.status === "DRAFT" ? c : s;
  const [f, setF] = useState({ b1: base.b1, b2: base.b2, mech: base.mech, effectiveFrom: c?.status === "DRAFT" ? c.effectiveFrom : addMonths(monthStart(stationToday(timezone)), 1), changeReason: c?.status === "DRAFT" ? c.reason : "", extra: base.extraQualifications.join(", "), before: base.arriveBeforeStaMin });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const body: ManningWrite = { b1: f.b1, b2: f.b2, mech: f.mech, effectiveFrom: f.effectiveFrom, changeReason: f.changeReason.trim(), extraQualifications: splitList(f.extra), arriveBeforeStaMin: f.before, rowVersion: s.rowVersion };
  const whole = [f.b1, f.b2, f.mech, f.before].every((n) => Number.isInteger(n) && n >= 0);
  const changed = f.b1 !== s.b1 || f.b2 !== s.b2 || f.mech !== s.mech || f.extra !== s.extraQualifications.join(", ") || f.before !== s.arriveBeforeStaMin;
  const debounced = useDebounce(body, 400);
  const canEdit = perm.edit("MANNING_EDIT") && c?.status !== "PENDING_APPROVAL";
  const dry = useDryRun(["manning", s.id, f.b1, f.b2, f.mech], () => api.checkManning(s.id, debounced), canEdit && whole && changed && debounced.b1 === f.b1 && debounced.b2 === f.b2 && debounced.mech === f.mech);
  const save = useSave(async (send: boolean) => {
    await api.updateManning(s.id, body);
    if (send) await api.submitManning(s.id);
  });
  const approve = useSave(() => api.approveManning(s.id));
  const reject = useSave((r: Reason) => api.rejectManning(s.id, r));
  const ok = whole && !!f.effectiveFrom && !!f.changeReason.trim() && (changed || c?.status === "DRAFT") && !dry.isError && !dry.isFetching && !save.pending;
  return (
    <aside className="space-y-4 rounded-lg border border-border p-4 xl:sticky xl:top-4">
      <div className="flex items-start justify-between gap-2">
        <div><h3 className="font-semibold">{s.airlineName ?? t("default")} · {s.aircraftTypeCode ?? t("any")}</h3><p className="text-sm text-muted-foreground">{t(`work.${s.workType}`)} · {t(`level.${s.level}`)}</p></div>
        <Button type="button" size="sm" variant="outline" color="secondary" onClick={onClose}>{ts("close")}</Button>
      </div>
      {c?.status === "PENDING_APPROVAL" && (
        <Notice tone="warn"><span className="block font-semibold">B1 {s.b1} → {c.b1} · B2 {s.b2} → {c.b2} · Mech {s.mech} → {c.mech}</span><span className="block">{c.proposedBy.shortName} · {at(c.proposedAt)} · {t("fromDate", { date: fullDay(c.effectiveFrom) })}</span><span className="mb-2 block">{c.reason}</span>{s.canApprove && perm.edit("MANNING_APPROVE") && <ApproveReject pending={approve.pending || reject.pending} onApprove={() => approve.save(undefined)} onReject={(r, close) => reject.save(r, close)} />}</Notice>
      )}
      <div className="grid grid-cols-3 gap-2">{(["b1", "b2", "mech"] as const).map((k) => <Field key={k} label={k === "mech" ? "Mech" : k.toUpperCase()}><NumberInput max={20} disabled={!canEdit} value={f[k]} onChange={(n) => set({ [k]: n })} /></Field>)}</div>
      <div className="grid grid-cols-2 gap-2">
        <Field label={t("extra")}><input disabled={!canEdit} value={f.extra} onChange={(e) => set({ extra: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("before")}><NumberInput disabled={!canEdit} value={f.before} onChange={(n) => set({ before: n })} /></Field>
      </div>
      {canEdit && (
        <>
          <Field label={t("from")} required><input type="date" value={f.effectiveFrom} onChange={(e) => set({ effectiveFrom: e.target.value })} className={fieldClass} /></Field>
          <Field label={t("reason")} required><input value={f.changeReason} onChange={(e) => set({ changeReason: e.target.value })} className={fieldClass} /></Field>
          {dry.isError && <p role="alert" className="text-sm text-red-700">{errorText(dry.error)}</p>}
          {changed && dry.data && <Notice>{t("impact", { flights: dry.data.impact.flightsPerWeek, cs: dry.data.impact.manpowerDelta.cs, mech: dry.data.impact.manpowerDelta.mech })}</Notice>}
          <div className="flex flex-wrap gap-2"><Button type="button" size="md" variant="outline" disabled={!ok} onClick={() => save.save(false)}>{ts("saveDraft")}</Button><Button type="button" size="md" disabled={!ok} onClick={() => save.save(true)}>{ts("sendForApproval")}</Button></div>
        </>
      )}
      {data.contract && <section className="space-y-1 text-sm"><h4 className="font-semibold">{t("contract")}</h4><p>{data.contract.contractRef} · {fullDay(data.contract.validFrom)} – {data.contract.validTo ? fullDay(data.contract.validTo) : t("noEnd")}</p><p>{data.contract.scope.map((x) => scope(x)).join(", ")}</p><p className="text-muted-foreground">{sla(data.contract.sla.code)}</p></section>}
      <section className="space-y-1 text-sm"><h4 className="font-semibold">{t("history")}</h4>{!data.history.length ? <p className="text-muted-foreground">{t("noHistory")}</p> : <ul className="space-y-1">{data.history.map((h) => <li key={h.version}><b>v{h.version}</b> · {h.changes}<span className="block text-xs text-muted-foreground">{h.by} · {at(h.at, "DD MMM YYYY")} · {h.reason}{h.approvedBy && ` · ${t("approvedBy", { name: h.approvedBy })}`}</span></li>)}</ul>}</section>
    </aside>
  );
}
const splitList = (s: string) => s.split(",").map((x) => x.trim().toUpperCase()).filter(Boolean);

function Create({ stationCode, start, airlines, types, onClose, onDone }: { stationCode: string; start: Partial<Start>; airlines: [string, string][]; types: string[]; onClose: () => void; onDone: (m: ManningStandard) => void }) {
  const t = useTranslations("RosterPlatform.settings.manning");
  const ts = useTranslations("RosterPlatform.settings");
  const { timezone } = useRosterContext();
  const [f, setF] = useState({ airlineCode: start.airlineCode ?? "", aircraftTypeCode: start.aircraftTypeCode ?? "", workType: "FULL_CRS" as ManningWorkType, b1: 1, b2: 0, mech: 1, extra: "", arriveBeforeStaMin: 15, contractRef: start.contractRef ?? "", effectiveFrom: start.from ?? addMonths(monthStart(stationToday(timezone)), 1), changeReason: "" });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const create = useSave((): Promise<ManningStandard> => {
    const { extra, ...rest } = f;
    const airlineCode = f.airlineCode || null;
    return api.createManning({ ...rest, airlineCode, aircraftTypeCode: f.aircraftTypeCode || null, contractRef: f.contractRef.trim() || null, stationCode, extraQualifications: splitList(extra), level: !airlineCode ? "STATION_WORK" : f.aircraftTypeCode ? "CUSTOMER_TYPE_WORK" : "CUSTOMER_WORK" });
  });
  const list = start.airlineCode && !airlines.some(([c]) => c === start.airlineCode) ? [...airlines, [start.airlineCode, start.airlineCode] as [string, string]] : airlines;
  const typeList = start.aircraftTypeCode && !types.includes(start.aircraftTypeCode) ? [...types, start.aircraftTypeCode] : types;
  const ok = [f.b1, f.b2, f.mech, f.arriveBeforeStaMin].every((n) => Number.isInteger(n) && n >= 0) && f.effectiveFrom && f.changeReason.trim();
  return (
    <Modal title={t("create")} description={t("createHint")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!ok || create.pending} onClick={() => create.save(undefined, onDone)}>{ts("saveDraft")}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("customer")}><select value={f.airlineCode} onChange={(e) => set({ airlineCode: e.target.value })} className={fieldClass}><option value="">{t("stationDefault")}</option>{list.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></Field>
        <Field label={t("type")}><select value={f.aircraftTypeCode} onChange={(e) => set({ aircraftTypeCode: e.target.value })} className={fieldClass}><option value="">{t("any")}</option>{typeList.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label={t("workLabel")}><select value={f.workType} onChange={(e) => set({ workType: e.target.value as ManningWorkType })} className={fieldClass}>{WORK.map((w) => <option key={w} value={w}>{t(`work.${w}`)}</option>)}</select></Field>
        <Field label={t("contract")}><input value={f.contractRef} onChange={(e) => set({ contractRef: e.target.value })} className={fieldClass} /></Field>
      </div>
      <div className="grid grid-cols-3 gap-2">{(["b1", "b2", "mech"] as const).map((k) => <Field key={k} label={k === "mech" ? "Mech" : k.toUpperCase()}><NumberInput max={20} value={f[k]} onChange={(n) => set({ [k]: n })} /></Field>)}</div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("extra")}><input value={f.extra} onChange={(e) => set({ extra: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("before")}><NumberInput value={f.arriveBeforeStaMin} onChange={(n) => set({ arriveBeforeStaMin: n })} /></Field>
        <Field label={t("from")} required><input type="date" value={f.effectiveFrom} onChange={(e) => set({ effectiveFrom: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("reason")} required><input value={f.changeReason} onChange={(e) => set({ changeReason: e.target.value })} className={fieldClass} /></Field>
      </div>
    </Modal>
  );
}
