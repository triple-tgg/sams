"use client";

/** Side panel of the workforce plan: what is planned for one station, position and month, with names, notes and transfers. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Clock, Lock, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CheckResultPanel } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/manpower/api";
import { useManpower } from "@/lib/api/roster-platform/manpower/hooks";
import type * as T from "@/lib/api/roster-platform/manpower/types";
import { fieldClass } from "../../../flights/_shared/AssignBits";
import { ConfirmModal, Tag, fullDay, useDateTime, type Tone } from "../../../settings/_shared/common";
import { Loaded } from "../../../staff/_shared/common";
import { HrOrderModal, LineModal, NameModal, TransferImpact, TransferModal } from "./PlanDialogs";
import type { Cell } from "./PlanTab";
import { CommentModal, GapTag, signed, useMpLabel, useMpMenu, useMpSave, ym } from "./common";

export function CellPanel({ plan, cell, onClose }: { plan: T.ManpowerPlan; cell: Cell; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.manpower.cell");
  const line = useTranslations("RosterPlatform.manpower.line");
  const pos = useTranslations("RosterPlatform.manpower.position");
  const menu = useMpMenu();
  const q = useManpower(["cell", plan.planId, plan.calculatedAt, cell.station, cell.position, cell.month], () => api.getCell(plan.planId, cell.station, cell.position, cell.month));
  const [adding, setAdding] = useState<T.LineWrite["kind"] | "TRANSFER" | null>(null);
  const kinds = (["HIRE", "TYPE_COURSE", "ROTATE"] as const).filter((k) => k !== "TYPE_COURSE" || cell.position === "CS");
  return (
    <aside className="space-y-3 rounded-lg border border-border p-4 xl:sticky xl:top-4 xl:max-h-[calc(100dvh-2rem)] xl:overflow-y-auto" aria-label={t("title")}>
      <div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{cell.station} · {pos(cell.position)} · {ym(cell.month)}</h3><button type="button" aria-label={t("close")} className="rounded p-1 hover:bg-muted" onClick={onClose}><X className="h-4 w-4" /></button></div>
      <Loaded q={q} rows={4}>
        {(d) => (
          <div className="space-y-3">
            <p className="flex flex-wrap items-center gap-2 text-sm">{t("figure", { have: d.figure.available, need: d.figure.required })} <GapTag gap={d.figure.gap} status={d.figure.status} /></p>
            {!d.lines.length && <p className="text-sm text-muted-foreground">{t("none")}</p>}
            {d.lines.map((l) => <LineCard key={l.lineId} plan={plan} cell={cell} line={l} canNote={d.canNote} />)}
            {d.canAdd && menu.canCreate && (
              <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                {kinds.map((k) => <Button key={k} type="button" size="sm" variant="outline" onClick={() => setAdding(k)}>+ {line(`kind.${k}`)}</Button>)}
                <Button type="button" size="sm" variant="outline" onClick={() => setAdding("TRANSFER")}>+ {t("transfer")}</Button>
              </div>
            )}
          </div>
        )}
      </Loaded>
      {adding === "TRANSFER" ? <TransferModal plan={plan} at={cell} onClose={() => setAdding(null)} /> : adding && <LineModal plan={plan} kind={adding} at={cell} onClose={() => setAdding(null)} />}
    </aside>
  );
}

function LineCard({ plan, cell, line: l, canNote }: { plan: T.ManpowerPlan; cell: Cell; line: T.PlanLine; canNote: boolean }) {
  const t = useTranslations("RosterPlatform.manpower.cell");
  const tl = useTranslations("RosterPlatform.manpower.line");
  const dep = useMpLabel("dependency");
  const menu = useMpMenu();
  const at = useDateTime();
  const [dialog, setDialog] = useState<"edit" | "name" | "delete" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const remove = useMpSave(() => api.deleteLine(plan.planId, l.lineId), t("deleted"));
  const unname = useMpSave((id: number) => api.removeAssignee(plan.planId, l.lineId, id));
  const add = useMpSave((text: string) => api.addNote(plan.planId, l.lineId, text));
  const unnote = useMpSave((id: number) => api.deleteNote(plan.planId, l.lineId, id));
  const out = l.fromStationCode === cell.station;
  const canEdit = menu.canEdit && l.canEdit;
  const open = l.quantity - l.assignees.length;
  return (
    <section className={cn("space-y-2 rounded-md border border-border p-3 text-sm", l.relation && "bg-muted/30")}>
      <div className="flex flex-wrap items-center gap-2">
        <b>{tl(`kind.${l.kind}`)} {signed(out ? -l.quantity : l.quantity)}</b>
        {l.locked && <Lock className="h-3.5 w-3.5" aria-label={t("locked")} />}
        {l.relation && <Tag>{t("prior")}</Tag>}
        <span className="text-xs text-muted-foreground">{l.kind === "ROTATE" ? `${l.fromStationCode} → ${l.toStationCode} · ${fullDay(l.startDate)} – ${fullDay(l.endDate)}` : l.kind === "TRANSFER" ? `${l.fromStationCode} → ${l.toStationCode}` : [ym(l.startMonth), l.licenseCategory, l.aircraftTypeCode].filter(Boolean).join(" · ")}</span>
      </div>
      {l.assignees.map((a) => (
        <div key={a.assigneeId} className="flex items-start justify-between gap-2"><span>{a.name} {a.employeeNo && <span className="text-xs text-muted-foreground">{a.employeeNo}</span>}{(a.detail || a.expectedStartDate) && <span className="block text-xs text-muted-foreground">{[a.expectedStartDate && t("starts", { date: fullDay(a.expectedStartDate) }), a.detail].filter(Boolean).join(" · ")}</span>}</span>{canEdit && <button type="button" aria-label={t("removeName", { name: a.name })} disabled={unname.pending} className="rounded p-0.5 hover:bg-muted" onClick={() => unname.save(a.assigneeId)}><X className="h-3.5 w-3.5" /></button>}</div>
      ))}
      {open > 0 && l.kind !== "TRANSFER" && <p className="text-xs text-muted-foreground">{t("unnamed", { count: open })}</p>}
      {l.dependencies.map((d) => <p key={d.code} className="text-xs text-amber-800">{dep(d.code, d.params)}</p>)}
      {l.notes.map((n) => <div key={n.noteId} className="rounded bg-muted/50 px-2 py-1"><p>{n.text}</p><p className="flex justify-between gap-2 text-xs text-muted-foreground"><span>{n.authorName} · {at(n.createdAt)}</span>{n.isMine && menu.canEdit && <button type="button" className="hover:underline" disabled={unnote.pending} onClick={() => unnote.save(n.noteId)}>{t("delete")}</button>}</p></div>)}
      {l.transferId && <TransferCard id={l.transferId} plan={plan} cell={cell} />}
      {note !== null && <div className="space-y-2"><textarea rows={2} aria-label={t("note")} value={note} onChange={(e) => setNote(e.target.value)} className={cn(fieldClass, "h-auto py-2")} /><div className="flex gap-2"><Button type="button" size="sm" disabled={!note.trim() || add.pending} onClick={() => add.save(note.trim(), () => setNote(null))}>{tl("save")}</Button><Button type="button" size="sm" variant="outline" onClick={() => setNote(null)}>{t("cancel")}</Button></div></div>}
      <div className="flex flex-wrap gap-3 text-xs font-medium text-primary">
        {canEdit && <button type="button" className="hover:underline" onClick={() => setDialog("edit")}>{t("edit")}</button>}
        {menu.canEdit && l.canName && <button type="button" className="hover:underline" onClick={() => setDialog("name")}>{t("name")}</button>}
        {menu.canEdit && canNote && note === null && <button type="button" className="hover:underline" onClick={() => setNote("")}>{t("addNote")}</button>}
        {l.canEdit && menu.canDelete && <button type="button" className="text-red-700 hover:underline" onClick={() => setDialog("delete")}>{t("delete")}</button>}
      </div>
      {dialog === "edit" && l.kind !== "TRANSFER" && <LineModal plan={plan} kind={l.kind} at={cell} line={l} onClose={() => setDialog(null)} />}
      {dialog === "name" && <NameModal plan={plan} line={l} onClose={() => setDialog(null)} />}
      {dialog === "delete" && <ConfirmModal title={t("deleteTitle", { kind: tl(`kind.${l.kind}`) })} confirm={t("delete")} danger pending={remove.pending} onClose={() => setDialog(null)} onConfirm={() => remove.save(undefined)} />}
    </section>
  );
}

// ── Permanent transfer ─────────────────────────────────────

const TONE: Record<T.TransferStatus, Tone> = { PLANNED: "grey", PENDING_APPROVAL: "amber", APPROVED: "blue", HR_ORDERED: "violet", EFFECTIVE: "green", REJECTED: "red", CANCELLED: "grey" };
const STEPS = ["PLANNED", "PENDING_APPROVAL", "HR_ORDERED", "EFFECTIVE"] as const;
const REACHED: Record<T.TransferStatus, number> = { PLANNED: 0, REJECTED: 0, CANCELLED: 0, PENDING_APPROVAL: 1, APPROVED: 1, HR_ORDERED: 2, EFFECTIVE: 3 };

function TransferCard({ id, plan, cell }: { id: number; plan: T.ManpowerPlan; cell: Cell }) {
  const q = useManpower(["transfer", id], () => api.getTransfer(id));
  return <Loaded q={q} rows={2}>{(x) => <TransferBody x={x} plan={plan} cell={cell} />}</Loaded>;
}
function TransferBody({ x, plan, cell }: { x: T.StaffTransfer; plan: T.ManpowerPlan; cell: Cell }) {
  const t = useTranslations("RosterPlatform.manpower.transfer");
  const status = useTranslations("RosterPlatform.manpower.transferStatus");
  const at = useDateTime();
  const menu = useMpMenu();
  const [dialog, setDialog] = useState<"edit" | "cancel" | "order" | "revoke" | { reject: "LM_MANAGER" | "HR" } | null>(null);
  const act = useMpSave((v: { action: Parameters<typeof api.actOnTransfer>[1]; role?: "LM_MANAGER" | "HR"; comment?: string; reason?: { code: string; text?: string } }) => api.actOnTransfer(x.transferId, v.action, { role: v.role, comment: v.comment, reason: v.reason, rowVersion: x.rowVersion }));
  const can = (a: T.TransferAction) => menu.canEdit && x.allowedActions.includes(a);
  const close = () => setDialog(null);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2"><Tag tone={TONE[x.status]}>{status(x.status)}</Tag><span className="text-xs text-muted-foreground">{[x.licenseSummary, t("effective", { date: fullDay(x.effectiveDate) })].filter(Boolean).join(" · ")}</span></div>
      <ol className="flex text-center text-[11px]">{STEPS.map((s, i) => <li key={s} aria-current={i === REACHED[x.status] ? "step" : undefined} className={cn("flex-1 border-t-4 pt-1", i <= REACHED[x.status] ? "border-primary font-medium" : "border-muted text-muted-foreground")}>{t(`step.${s}`)}</li>)}</ol>
      <ul className="space-y-0.5 text-xs">{x.status !== "PLANNED" && x.approvals.map((a) => { const Icon = a.decision === "APPROVED" ? Check : a.decision === "REJECTED" ? X : Clock; return <li key={a.role} className="flex items-center gap-1"><Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{t(`role.${a.role}`)}: {t(`decision.${a.decision}`)}{a.byName && ` · ${a.byName}`}{a.at && ` · ${at(a.at)}`}{a.reason && ` · ${a.reason}`}</li>; })}</ul>
      {x.hrOrder && <p className="flex items-center gap-1 text-xs"><Lock className="h-3.5 w-3.5" aria-hidden="true" />{t("lockedBy", { no: x.hrOrder.orderNo, date: fullDay(x.hrOrder.orderDate) })}</p>}
      {x.status === "EFFECTIVE" && x.humanOsSync && !x.humanOsSync.matchesOrder && <Tag tone="amber">{t("notInHr")}</Tag>}
      {x.reasonText && <p className="text-xs text-muted-foreground">{x.reasonText}</p>}
      {!x.locked && x.status !== "CANCELLED" && <><TransferImpact impact={x.impact} /><CheckResultPanel result={x.readiness} /></>}
      <div className="flex flex-wrap gap-2">
        {can("SUBMIT") && <Button type="button" size="sm" disabled={act.pending} onClick={() => act.save({ action: "submit" })}>{t("submit")}</Button>}
        {can("EDIT") && <Button type="button" size="sm" variant="outline" onClick={() => setDialog("edit")}>{t("editButton")}</Button>}
        {can("APPROVE") && x.approveAs.map((role) => <Button key={role} type="button" size="sm" disabled={act.pending} onClick={() => act.save({ action: "approve", role })}>{t("approveAs", { role: t(`role.${role}`) })}</Button>)}
        {can("REJECT") && x.approveAs.map((role) => <Button key={role} type="button" size="sm" variant="outline" color="destructive" onClick={() => setDialog({ reject: role })}>{t("rejectAs", { role: t(`role.${role}`) })}</Button>)}
        {can("HR_ORDER") && <Button type="button" size="sm" onClick={() => setDialog("order")}>{t("order")}</Button>}
        {can("REVOKE_ORDER") && <Button type="button" size="sm" variant="outline" color="destructive" onClick={() => setDialog("revoke")}>{t("revoke")}</Button>}
        {can("CANCEL") && <Button type="button" size="sm" variant="outline" color="destructive" onClick={() => setDialog("cancel")}>{t("cancel")}</Button>}
      </div>
      {dialog === "edit" && <TransferModal plan={plan} at={cell} transfer={x} onClose={close} />}
      {dialog === "order" && <HrOrderModal transfer={x} onClose={close} />}
      {dialog === "cancel" && <ConfirmModal title={t("cancelTitle", { name: x.name })} confirm={t("cancel")} danger pending={act.pending} onClose={close} onConfirm={() => act.save({ action: "cancel" }, close)} />}
      {dialog === "revoke" && <ConfirmModal title={t("revokeTitle")} confirm={t("revoke")} danger reasonContext="SETTING" pending={act.pending} onClose={close} onConfirm={(reason) => act.save({ action: "revoke-order", reason }, close)} />}
      {dialog && typeof dialog === "object" && <CommentModal title={t("rejectAs", { role: t(`role.${dialog.reject}`) })} confirm={t("reject")} pending={act.pending} onClose={close} onConfirm={(comment) => act.save({ action: "reject", role: dialog.reject, comment }, close)} />}
    </div>
  );
}
