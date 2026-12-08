"use client";

/** Dialogs of the workforce plan: plan lines, names and permanent transfers. The server checks before anything is saved. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CheckResultPanel, useRosterContext } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/manpower/api";
import type * as T from "@/lib/api/roster-platform/manpower/types";
import type { OverrideReason } from "@/lib/api/roster-platform/common/types";
import { searchRoster } from "@/lib/api/roster-platform/lookups/api";
import { useDebounce } from "@/hooks/useDebounce";
import { monthEnd } from "@/lib/roster/schedule/grid";
import { Checking, checkFromError, fieldClass, useGuardedSave } from "../../../flights/_shared/AssignBits";
import { CancelButton, Field, Modal, useDryRun } from "../../../schedule/_shared/common";
import { NumberInput, Tag } from "../../../settings/_shared/common";
import type { Cell } from "./PlanTab";
import { GAP_TONE, signed, useMpSave, ym } from "./common";

export interface Picked {
  staffId: number;
  name: string;
  stationCode?: string;
}
/** Finds a person by name or employee number */
export function StaffPicker({ value, onChange, stationCode }: { value: Picked | null; onChange: (p: Picked | null) => void; stationCode?: string }) {
  const t = useTranslations("RosterPlatform.manpower.person");
  const [text, setText] = useState("");
  const term = useDebounce(text.trim(), 300);
  const q = useQuery({ queryKey: ["roster", "search", term], queryFn: () => searchRoster(term), enabled: term.length >= 2 && !value });
  if (value) return <div className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-1.5 text-sm"><span>{value.name}</span><Button type="button" size="sm" variant="outline" onClick={() => onChange(null)}>{t("change")}</Button></div>;
  const hits = (q.data ?? []).filter((h) => h.kind === "STAFF" && (!stationCode || h.stationCode === stationCode));
  return (
    <div className="space-y-1">
      <input type="search" aria-label={t("search")} placeholder={t("search")} value={text} onChange={(e) => setText(e.target.value)} className={fieldClass} />
      {term.length >= 2 && q.data && (
        <ul className="max-h-40 overflow-y-auto rounded-md border border-border text-sm">
          {!hits.length && <li className="px-3 py-2 text-muted-foreground">{t("none")}</li>}
          {hits.map((h) => <li key={h.id}><button type="button" className="w-full px-3 py-1.5 text-left hover:bg-muted" onClick={() => onChange({ staffId: Number(h.id), name: h.title, stationCode: h.stationCode })}>{h.title} <span className="text-xs text-muted-foreground">{h.subtitle}</span></button></li>)}
        </ul>
      )}
    </div>
  );
}

type EditKind = T.LineWrite["kind"];
export function LineModal({ plan, kind, at, line, fromStation, suggestionId, onClose }: { plan: T.ManpowerPlan; kind: EditKind; at: Cell; line?: T.PlanLine; fromStation?: string; suggestionId?: string; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.manpower.line");
  const pos = useTranslations("RosterPlatform.manpower.position");
  const { stations } = useRosterContext();
  const [f, setF] = useState({
    quantity: line?.quantity ?? 1, startMonth: line?.startMonth ?? at.month, startDate: line?.startDate ?? `${at.month}-01`, endDate: line?.endDate ?? monthEnd(`${at.month}-01`),
    from: line?.fromStationCode ?? fromStation ?? "", to: line?.toStationCode ?? at.station, type: line?.aircraftTypeCode ?? "", license: line?.licenseCategory ?? "",
  });
  const [who, setWho] = useState<Picked | null>(null);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const rotate = kind === "ROTATE";
  const valid = f.quantity >= 1 && Number.isInteger(f.quantity) && (rotate ? !!f.from && !!f.to && !!f.startDate && f.endDate >= f.startDate : !!f.startMonth);
  const body: T.LineWrite = {
    kind, position: at.position, quantity: f.quantity, rowVersion: line?.rowVersion, suggestionId, aircraftTypeCode: f.type.trim() || null,
    ...(rotate ? { fromStationCode: f.from, toStationCode: f.to, startDate: f.startDate, endDate: f.endDate, staffId: who?.staffId ?? null } : { stationCode: line?.stationCode ?? at.station, startMonth: f.startMonth, licenseCategory: (f.license || null) as "B1" | "B2" | null }),
  };
  const dry = useDryRun(["mp-line", plan.planId, line?.lineId, body], () => api.saveLine(plan.planId, line?.lineId ?? null, { ...body, dryRun: true }), valid);
  const save = useMpSave((overrideReasons: OverrideReason[]) => api.saveLine(plan.planId, line?.lineId ?? null, { ...body, overrideReasons }));
  const check = dry.data?.checkResult ?? checkFromError(dry.error);
  const { action, start, dialog } = useGuardedSave(check, (reasons) => save.save(reasons, onClose), save.pending);
  const codes = stations.filter((s) => s.status === "ACTIVE").map((s) => s.code);
  const station = (key: "from" | "to") => <Field label={t(key)} required><select value={f[key]} onChange={(e) => (set({ [key]: e.target.value }), key === "from" && setWho(null))} className={fieldClass}><option value="">{t("choose")}</option>{codes.map((c) => <option key={c}>{c}</option>)}</select></Field>;
  return (
    <Modal title={t(line ? "edit" : "add", { kind: t(`kind.${kind}`) })} description={`${at.station} · ${pos(at.position)}`} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!valid || !dry.data || dry.isFetching || action === "CANNOT_SAVE" || save.pending} onClick={start}>{t("save")}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        {rotate && <>{station("from")}{station("to")}</>}
        <Field label={t("quantity")} required><NumberInput value={f.quantity} min={1} onChange={(quantity) => set({ quantity })} /></Field>
        {rotate ? <><Field label={t("startDate")} required><input type="date" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} className={fieldClass} /></Field><Field label={t("endDate")} required><input type="date" value={f.endDate} min={f.startDate} onChange={(e) => set({ endDate: e.target.value })} className={fieldClass} /></Field></> : <Field label={t(`month.${kind}`)} required><input type="month" value={f.startMonth} min={plan.horizonFrom} max={plan.horizonTo} onChange={(e) => set({ startMonth: e.target.value })} className={fieldClass} /></Field>}
        {kind === "HIRE" && at.position === "CS" && <Field label={t("license")}><select value={f.license} onChange={(e) => set({ license: e.target.value as "B1" })} className={fieldClass}><option value="">{t("any")}</option><option>B1</option><option>B2</option></select></Field>}
        {!rotate && <Field label={t("type")}><input value={f.type} onChange={(e) => set({ type: e.target.value })} className={fieldClass} /></Field>}
      </div>
      {rotate && !line?.assignees.length && f.from && <Field label={t("person")}><StaffPicker value={who} onChange={setWho} stationCode={f.from} /></Field>}
      {valid && dry.isFetching && <Checking />}
      {check && <CheckResultPanel result={check} />}
      {dry.data && action !== "CANNOT_SAVE" && <ul className="space-y-1 text-sm">{dry.data.figuresAffected.map((c) => <li key={c.stationCode}>{t("after", { station: c.stationCode, month: ym(c.month), have: c.available, need: c.required })} <Tag tone={GAP_TONE[c.status]}>{signed(c.gap)}</Tag></li>)}</ul>}
      {dry.isError && !check && <p role="alert" className="text-sm text-red-700">{t("cannotCheck")}</p>}
      {dialog}
    </Modal>
  );
}

/** Puts a name on a plan line: a person from HR, or a candidate who has no employee number yet */
export function NameModal({ plan, line, onClose }: { plan: T.ManpowerPlan; line: T.PlanLine; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.manpower.person");
  const tl = useTranslations("RosterPlatform.manpower.line");
  const hire = line.kind === "HIRE";
  const [who, setWho] = useState<Picked | null>(null);
  const [f, setF] = useState({ name: "", date: "", detail: "" });
  const save = useMpSave(() => api.addAssignee(plan.planId, line.lineId, { ...(hire ? { candidateName: f.name.trim(), expectedStartDate: f.date || undefined } : { staffId: who!.staffId }), detail: f.detail.trim() || undefined }));
  return (
    <Modal title={t("title")} description={`${tl(`kind.${line.kind as EditKind}`)} · ${ym(line.startMonth)}`} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={(hire ? !f.name.trim() : !who) || save.pending} onClick={() => save.save(undefined, onClose)}>{tl("save")}</Button></>}>
      {hire ? <div className="grid gap-3 sm:grid-cols-2"><Field label={t("candidate")} required><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={fieldClass} /></Field><Field label={t("startDate")}><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={fieldClass} /></Field></div> : <Field label={t("person")} required><StaffPicker value={who} onChange={setWho} stationCode={line.fromStationCode ?? line.stationCode} /></Field>}
      <Field label={t("detail")}><input value={f.detail} onChange={(e) => setF({ ...f, detail: e.target.value })} className={fieldClass} /></Field>
    </Modal>
  );
}

export function TransferModal({ plan, at, transfer, onClose }: { plan: T.ManpowerPlan; at: Cell; transfer?: T.StaffTransfer; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.manpower.transfer");
  const tl = useTranslations("RosterPlatform.manpower.line");
  const { stations } = useRosterContext();
  const [who, setWho] = useState<Picked | null>(transfer ? { staffId: transfer.staffId, name: transfer.name, stationCode: transfer.fromStationCode } : null);
  const [f, setF] = useState({ to: transfer?.toStationCode ?? "", date: transfer?.effectiveDate ?? `${at.month}-01`, reason: transfer?.reasonText ?? "" });
  const valid = !!who && !!f.to && f.to !== who.stationCode && !!f.date;
  const body = (dryRun: boolean): T.TransferWrite => ({ staffId: who!.staffId, toStationCode: f.to, effectiveDate: f.date, planId: transfer?.planId ?? plan.planId, reasonText: f.reason.trim(), rowVersion: transfer?.rowVersion, dryRun });
  const dry = useDryRun(["mp-transfer", transfer?.transferId, who?.staffId, f.to, f.date], () => api.saveTransfer(transfer?.transferId ?? null, body(true)), valid);
  const save = useMpSave(() => api.saveTransfer(transfer?.transferId ?? null, body(false)));
  return (
    <Modal title={t(transfer ? "edit" : "add")} description={t("hint")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!valid || !dry.data || dry.isFetching || !f.reason.trim() || save.pending} onClick={() => save.save(undefined, onClose)}>{tl("save")}</Button></>}>
      <Field label={t("person")} required>{transfer ? <input value={transfer.name} disabled className={fieldClass} /> : <StaffPicker value={who} onChange={setWho} />}</Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("to")} required><select value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} className={fieldClass}><option value="">{tl("choose")}</option>{stations.filter((s) => s.status === "ACTIVE" && s.code !== who?.stationCode).map((s) => <option key={s.code}>{s.code}</option>)}</select></Field>
        <Field label={t("date")} required><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={fieldClass} /></Field>
      </div>
      <Field label={t("reason")} required><textarea rows={2} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} className={cn(fieldClass, "h-auto py-2")} /></Field>
      {valid && dry.isFetching && <Checking />}
      {dry.isError && <p role="alert" className="text-sm text-red-700">{tl("cannotCheck")}</p>}
      {dry.data && <><TransferImpact impact={dry.data.impact} /><CheckResultPanel result={dry.data.readiness} /></>}
    </Modal>
  );
}
export function TransferImpact({ impact }: { impact: T.StaffTransfer["impact"] }) {
  const t = useTranslations("RosterPlatform.manpower.transfer");
  return <ul className="text-sm">{impact.map((i) => <li key={i.stationCode}>{t("impact", { station: i.stationCode, month: ym(i.month), before: signed(i.gapBefore), after: signed(i.gapAfter) })}</li>)}</ul>;
}

export function HrOrderModal({ transfer, onClose }: { transfer: T.StaffTransfer; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.manpower.transfer");
  const [f, setF] = useState({ orderNo: "", orderDate: "", effectiveDate: transfer.effectiveDate });
  const save = useMpSave(() => api.recordHrOrder(transfer.transferId, { ...f, orderNo: f.orderNo.trim(), rowVersion: transfer.rowVersion }));
  return (
    <Modal title={t("order")} description={t("orderHint")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!f.orderNo.trim() || !f.orderDate || !f.effectiveDate || save.pending} onClick={() => save.save(undefined, onClose)}>{t("record")}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("orderNo")} required><input value={f.orderNo} onChange={(e) => setF({ ...f, orderNo: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("orderDate")} required><input type="date" value={f.orderDate} onChange={(e) => setF({ ...f, orderDate: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("date")} required><input type="date" value={f.effectiveDate} onChange={(e) => setF({ ...f, effectiveDate: e.target.value })} className={fieldClass} /></Field>
      </div>
    </Modal>
  );
}
