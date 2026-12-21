"use client";

/** After publishing: who has acknowledged, later edits, Human OS proposals, end-of-shift summary. */
import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useRosterContext } from "@/components/roster";
import { pullHumanOs, remindAcks, sendProposals } from "@/lib/api/roster-platform/schedule/api";
import { useAcks, useChangeLog, useProposals, useScheduleWrite, useShiftEditSummary } from "@/lib/api/roster-platform/schedule/hooks";
import type { AckStatus, ChangeLogItem } from "@/lib/api/roster-platform/schedule/types";
import { dayMonth, isDate } from "@/lib/roster/schedule/grid";
import { formatStationDateTime } from "@/lib/roster/time";
import { EmptyState, QueryState, StatCard, fieldClass } from "../../flights/_shared/AssignBits";
import { Card, Field, Modal, ShiftChip, useReasonText, useScheduleError } from "../../schedule/_shared/common";

function EditLine({ l, timezone }: { l: ChangeLogItem; timezone: string }) {
  const t = useTranslations("RosterPlatform.publish.ack");
  const { timeDisplay } = useRosterContext();
  const reasonText = useReasonText("ROSTER_EDIT");
  return (
    <li className="flex flex-wrap items-center gap-2 py-1.5 text-sm">
      <span className="text-xs text-muted-foreground">{formatStationDateTime(l.at, timezone, timeDisplay)}</span>
      <b className="font-medium">{l.shortName ?? `#${l.staffId}`}</b>
      <span>{dayMonth(l.date)}</span>
      <ShiftChip code={l.before} /> → <ShiftChip code={l.after} />
      <span className="text-xs text-muted-foreground">{reasonText(l.reason)}</span>
      {l.ack && <span className={cn("ml-auto text-xs font-semibold", l.ack.status === "ACKNOWLEDGED" ? "text-emerald-700" : "text-orange-700")}>{t(`status.${l.ack.status}`)}</span>}
    </li>
  );
}

export function AfterPublish({ periodId, version, stationCode, ack, edits, requests, canRemind, timezone }: { periodId: number; version: number; stationCode: string; ack: { acknowledged: number; total: number } | null; edits: number; requests: number; canRemind: boolean; timezone: string }) {
  const t = useTranslations("RosterPlatform.publish.ack");
  const locale = useLocale();
  const showError = useScheduleError();
  const acks = useAcks(periodId, [], !!ack);
  const log = useChangeLog(periodId, { afterPublishOnly: true });
  const remind = useScheduleWrite(() => remindAcks(periodId));
  const [details, setDetails] = useState(false);
  const s = acks.data?.summary;
  return (
    <Card title={t("title", { version })} action={ack && <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => setDetails(true)}>{t("details")}</button>}>
      {s && (
        <>
          <div className="grid grid-cols-3 gap-2">
            <StatCard label={t("acknowledged")} value={s.acknowledged} />
            <StatCard label={t("pending")} value={s.pending} tone={s.pending ? "warn" : undefined} />
            <StatCard label={t("problem")} value={s.problemReported} tone={s.problemReported ? "bad" : undefined} />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>{t("progress", { done: s.acknowledged, total: s.total })}</span>
            <div className="h-2 min-w-24 flex-1 rounded-full bg-muted" role="progressbar" aria-label={t("acknowledged")} aria-valuenow={s.acknowledged} aria-valuemin={0} aria-valuemax={s.total}>
              <div className="h-2 rounded-full bg-emerald-600" style={{ width: `${s.total ? (s.acknowledged / s.total) * 100 : 0}%` }} />
            </div>
            {canRemind && s.pending > 0 && <Button type="button" size="sm" variant="outline" disabled={remind.isPending} onClick={() => remind.mutate(undefined, { onSuccess: (r) => toast.success(t("reminded", { count: r.remindedCount })), onError: showError })}>{t("remind", { count: s.pending })}</Button>}
          </div>
        </>
      )}
      {requests > 0 && <Link href={`/${locale}/roster/requests?station=${stationCode}&type=SCHEDULE_CHANGE&periodId=${periodId}`} className="text-sm font-medium text-primary hover:underline">{t("requests", { count: requests })}</Link>}
      <div>
        <p className="text-sm font-semibold">{t("edits", { count: log.data?.length ?? edits })}</p>
        {log.data?.length ? <ul className="max-h-60 divide-y divide-border overflow-y-auto">{log.data.map((l) => <EditLine key={l.changeId} l={l} timezone={timezone} />)}</ul> : log.isError ? <QueryState isError onRetry={() => void log.refetch()} /> : null}
      </div>
      {details && <AckDialog periodId={periodId} onClose={() => setDetails(false)} />}
    </Card>
  );
}

function AckDialog({ periodId, onClose }: { periodId: number; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.publish.ack");
  const [status, setStatus] = useState<AckStatus | "">("");
  const { data, isError, refetch } = useAcks(periodId, status ? [status] : []);
  return (
    <Modal title={t("details")} onClose={onClose}>
      <select aria-label={t("filter")} value={status} onChange={(e) => setStatus(e.target.value as AckStatus | "")} className={fieldClass}>
        <option value="">{t("everyone")}</option>
        {(["PENDING", "VIEWED", "ACKNOWLEDGED", "PROBLEM_REPORTED"] as const).map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
      </select>
      {!data ? <QueryState isError={isError} onRetry={() => void refetch()} rows={4} /> : !data.items.length ? <EmptyState>{t("nobody")}</EmptyState> : (
        <ul className="divide-y divide-border text-sm">
          {data.items.map((a) => (
            <li key={a.staffId} className="flex flex-wrap justify-between gap-2 py-1.5">
              <span>{a.shortName}{a.problemText && <span className="block text-xs text-red-700">{a.problemText}</span>}</span>
              <span className="text-xs text-muted-foreground">{t(`status.${a.status}`)} · v{a.versionNo}{a.remindCount > 0 && ` · ${t("reminders", { count: a.remindCount })}`}</span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

/** Phase 1: Human OS owns the schedule, so platform changes go there as proposals */
export function HumanOsCard({ periodId, canSend, canPull }: { periodId: number; canSend: boolean; canPull: boolean }) {
  const t = useTranslations("RosterPlatform.publish.humanOs");
  const showError = useScheduleError();
  const { data, isError, refetch } = useProposals(periodId);
  const [open, setOpen] = useState(false);
  const send = useScheduleWrite(() => sendProposals(periodId));
  const pull = useScheduleWrite(() => pullHumanOs(periodId));
  return (
    <Card title={t("title")}>
      {!data ? <QueryState isError={isError} onRetry={() => void refetch()} rows={1} /> : (
        <>
          <p className="text-sm">{t("summary", data.summary)}</p>
          <div className="flex flex-wrap gap-2">
            {data.items.length > 0 && <Button type="button" size="sm" variant="outline" color="secondary" onClick={() => setOpen(true)}>{t("view")}</Button>}
            {canSend && data.summary.open > 0 && <Button type="button" size="sm" disabled={send.isPending} onClick={() => send.mutate(undefined, { onSuccess: (r) => toast.success(t("sent", { count: r.sentCount })), onError: showError })}>{t("send", { count: data.summary.open })}</Button>}
            {canPull && <Button type="button" size="sm" variant="outline" disabled={pull.isPending} onClick={() => pull.mutate(undefined, { onSuccess: (r) => toast.success(t("pulled", { count: r.changedFromHumanOs })), onError: showError })}>{t("pull")}</Button>}
          </div>
        </>
      )}
      {open && data && (
        <Modal title={t("title")} onClose={() => setOpen(false)}>
          <ul className="divide-y divide-border text-sm">
            {data.items.map((i) => (
              <li key={i.proposalId} className="flex items-center gap-2 py-1.5">
                <span className="w-16 text-muted-foreground">{dayMonth(i.date)}</span>
                <span className="flex-1">{i.shortName ?? i.employeeNo}</span>
                <ShiftChip code={i.humanOsShiftCode} /> → <ShiftChip code={i.proposedShiftCode} />
                <span className="text-xs text-muted-foreground">{t.has(`status.${i.status}`) ? t(`status.${i.status}`) : i.status}</span>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </Card>
  );
}

export function ShiftSummaryDialog({ stationCode, initialDate, timezone, onClose }: { stationCode: string; initialDate: string; timezone: string; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.publish.shiftSummary");
  const [date, setDate] = useState(initialDate);
  const [shift, setShift] = useState("D");
  const { data, isError, refetch } = useShiftEditSummary(stationCode, date, shift, isDate(date));
  return (
    <Modal title={t("title")} description={stationCode} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("date")}><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} /></Field>
        <Field label={t("shift")}><select value={shift} onChange={(e) => setShift(e.target.value)} className={fieldClass}>{["D", "N"].map((s) => <option key={s}>{s}</option>)}</select></Field>
      </div>
      {!isDate(date) ? null : !data ? <QueryState isError={isError} onRetry={() => void refetch()} rows={3} /> : (
        <>
          <p className="text-sm">{t("counts", data.counts)}</p>
          {data.rosterChanges.length ? <ul className="divide-y divide-border">{data.rosterChanges.map((l) => <EditLine key={l.changeId} l={l} timezone={timezone} />)}</ul> : <EmptyState>{t("none")}</EmptyState>}
          {data.requestsCreated.length > 0 && <p className="text-sm">{t("requests", { count: data.requestsCreated.length })}</p>}
          {data.unacknowledged.length > 0 && <p className="text-sm text-orange-700">{t("unacknowledged", { names: data.unacknowledged.map((u) => u.shortName ?? `#${u.staffId}`).join(", ") })}</p>}
        </>
      )}
    </Modal>
  );
}
