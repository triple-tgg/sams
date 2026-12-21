"use client";

/** Notifications (prototype 36): channels per message, escalation, and today's history. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useRosterContext } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/settings/api";
import { useSettings } from "@/lib/api/roster-platform/settings/hooks";
import type { Dispatch, ManualDelivery, MessageTypeSetting, NotificationSettings, NotifyChannel } from "@/lib/api/roster-platform/settings/types";
import { stationToday } from "@/lib/roster/time";
import { EmptyState, QueryState, fieldClass } from "../../flights/_shared/AssignBits";
import { CancelButton, Card, Field, Modal, Notice } from "../../schedule/_shared/common";
import { DataTable, EditButton, NumberInput, Row, Tag, useCodeLabel, useDateTime, useSave, useSettingsPerm, useUnsaved } from "./common";

const CHANNELS: NotifyChannel[] = ["EMAIL", "CALENDAR", "WEB", "LINE"];

export function NotificationsPage() {
  const { stationCode } = useRosterContext();
  const q = useSettings(["notifications"], api.getNotificationSettings);
  return (
    <div className="space-y-4">
      {!q.data ? <QueryState isError={q.isError} onRetry={() => void q.refetch()} /> : <SettingsForm key={q.data.rowVersion} data={q.data} />}
      {stationCode && <History key={stationCode} stationCode={stationCode} />}
    </div>
  );
}

function SettingsForm({ data }: { data: NotificationSettings }) {
  const t = useTranslations("RosterPlatform.settings.notify");
  const ts = useTranslations("RosterPlatform.settings");
  const type = useCodeLabel("notify.type");
  const to = useCodeLabel("notify.to");
  const canEdit = useSettingsPerm(null).edit("NOTIFICATION_SETTING_EDIT");
  const [f, setF] = useState(data);
  const dirty = JSON.stringify(f) !== JSON.stringify(data);
  useUnsaved(dirty);
  const save = useSave(() => api.saveNotificationSettings(f));
  const patch = (code: string, p: Partial<MessageTypeSetting>) => setF({ ...f, messageTypes: f.messageTypes.map((m) => (m.type === code ? { ...m, ...p } : m)) });
  const esc = f.escalation;
  const setE = (p: Partial<typeof esc>) => setF({ ...f, escalation: { ...esc, ...p } });
  const ok = f.messageTypes.every((m) => !m.ackRequired || Number(m.ackWithinMin) > 0) && esc.remindDutyEngineerAfterMin > 0 && esc.callAfterMin > 0 && esc.quietHours.from && esc.quietHours.to;
  const buttons = dirty && <span className="flex gap-2"><CancelButton onClick={() => setF(data)} /><Button type="button" size="md" disabled={!ok || save.pending} onClick={() => save.save(undefined)}>{ts("save")}</Button></span>;
  return (
    <>
      <Card title={t("channels")} action={buttons}>
        {data.line.officialAccountStatus !== "READY" && <Notice tone="warn">{t("lineHint")}</Notice>}
        <DataTable head={[t("message"), ...CHANNELS.map((c) => t(`channel.${c}`)), t("relay"), t("ack")]}>
          {f.messageTypes.map((m) => {
            const locked = m.type === "URGENT_CALLOUT";
            return (
              <tr key={m.type}>
                <td className="min-w-48"><b className="font-medium">{type(m.type)}</b><span className="block text-xs text-muted-foreground">{to(m.recipients)}</span></td>
                {CHANNELS.map((c) => (
                  <td key={c}>{c === "LINE" && data.line.officialAccountStatus !== "READY" ? (m.channels.LINE === "OFF" ? "–" : <Tag>{t("byHand")}</Tag>) : <input type="checkbox" aria-label={`${type(m.type)} · ${t(`channel.${c}`)}`} disabled={!canEdit || (locked && c === "WEB")} checked={m.channels[c] === "ON"} onChange={(e) => patch(m.type, { channels: { ...m.channels, [c]: e.target.checked ? "ON" : "OFF" } })} />}</td>
                ))}
                <td><input type="checkbox" aria-label={`${type(m.type)} · ${t("relay")}`} disabled={!canEdit} checked={m.dutyEngineerRelay} onChange={(e) => patch(m.type, { dutyEngineerRelay: e.target.checked })} /></td>
                <td><span className="flex items-center gap-2"><input type="checkbox" aria-label={`${type(m.type)} · ${t("ack")}`} disabled={!canEdit || locked} checked={m.ackRequired} onChange={(e) => patch(m.type, { ackRequired: e.target.checked, ackWithinMin: e.target.checked ? 60 : null })} />{m.ackRequired && <><NumberInput className="w-20" min={1} label={`${type(m.type)} · ${t("minutes")}`} disabled={!canEdit} value={m.ackWithinMin ?? NaN} onChange={(n) => patch(m.type, { ackWithinMin: n })} /><span className="text-xs text-muted-foreground">{t("minutes")}</span></>}</span></td>
              </tr>
            );
          })}
        </DataTable>
      </Card>
      <Card title={t("escalation")} action={buttons}>
        <div className="max-w-xl">
          <Row label={t("remind")}><NumberInput min={1} disabled={!canEdit} value={esc.remindDutyEngineerAfterMin} onChange={(n) => setE({ remindDutyEngineerAfterMin: n })} /></Row>
          <Row label={t("call")}><NumberInput min={1} disabled={!canEdit} value={esc.callAfterMin} onChange={(n) => setE({ callAfterMin: n })} /></Row>
          <Row label={t("quietFrom")}><input type="time" disabled={!canEdit} value={esc.quietHours.from} onChange={(e) => setE({ quietHours: { ...esc.quietHours, from: e.target.value } })} className={fieldClass} /></Row>
          <Row label={t("quietTo")}><input type="time" disabled={!canEdit} value={esc.quietHours.to} onChange={(e) => setE({ quietHours: { ...esc.quietHours, to: e.target.value } })} className={fieldClass} /></Row>
        </div>
        <p className="text-xs text-muted-foreground">{t("quietHint")}</p>
      </Card>
    </>
  );
}

function History({ stationCode }: { stationCode: string }) {
  const t = useTranslations("RosterPlatform.settings.notify");
  const type = useCodeLabel("notify.type");
  const at = useDateTime();
  const { timezone } = useRosterContext();
  const perm = useSettingsPerm();
  const [date, setDate] = useState(() => stationToday(timezone));
  const [open, setOpen] = useState<Dispatch | null>(null);
  const q = useSettings(["dispatches", stationCode, date], () => api.searchDispatches(stationCode, date), { refetchInterval: 60_000, enabled: !!date });
  const ack = (d: Dispatch) => (!d.ack.required ? <span className="text-muted-foreground">{t("noAck")}</span> : d.ack.ackCount ? <Tag tone={d.ack.ackCount.acked === d.ack.ackCount.total ? "green" : "amber"}>{d.ack.ackCount.acked}/{d.ack.ackCount.total}</Tag> : d.ack.ackAt ? <Tag tone="green">{at(d.ack.ackAt, "HH:mm")}</Tag> : <Tag tone="amber">{t("waiting")}</Tag>);
  return (
    <Card title={t("history", { station: stationCode })} action={<input type="date" aria-label={t("date")} value={date} onChange={(e) => setDate(e.target.value)} className={cn(fieldClass, "w-auto")} />}>
      {!q.data ? <QueryState isError={q.isError} onRetry={() => void q.refetch()} /> : !q.data.length ? <EmptyState>{t("none")}</EmptyState> : (
        <DataTable head={[t("time"), t("message"), t("person"), t("sentBy"), t("ack"), ""]}>
          {q.data.map((d) => (
            <tr key={d.dispatchId}>
              <td className="whitespace-nowrap">{at(d.at, "HH:mm")}</td>
              <td><b className="font-medium">{type(d.type)}</b><span className="block text-xs text-muted-foreground">{d.payload.subject}</span></td>
              <td>{d.recipientName}</td>
              <td><span className="flex flex-wrap gap-1">{d.deliveries.map((x, i) => <Tag key={i} tone={x.deliveryMode === "MANUAL" ? "violet" : "grey"}>{t(`channel.${x.channel}`)}{x.recordedBy && ` · ${x.recordedBy.shortName}`}</Tag>)}</span></td>
              <td>{ack(d)}{d.escalation.map((e, i) => <span key={i} className="block text-xs text-muted-foreground">{t(`kind.${e.kind}`)} {at(e.at, "HH:mm")}</span>)}</td>
              <td className="text-right">{perm.edit("NOTIFICATION_MANUAL_RECORD") && <EditButton onClick={() => setOpen(d)}>{t("byHand")}</EditButton>}</td>
            </tr>
          ))}
        </DataTable>
      )}
      {open && <ManualDialog d={open} onClose={() => setOpen(null)} />}
    </Card>
  );
}

function ManualDialog({ d, onClose }: { d: Dispatch; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.notify");
  const q = useSettings(["manual-message", d.dispatchId], () => api.getManualMessage(d.dispatchId));
  const [channel, setChannel] = useState<ManualDelivery["channel"]>("LINE");
  const [kind, setKind] = useState<ManualDelivery["kind"]>("NOTIFIED");
  const [note, setNote] = useState("");
  const record = useSave(() => api.recordManualDelivery(d.dispatchId, { channel, kind, at: new Date().toISOString(), note: note.trim() }), t("recorded"));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(q.data!.text);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  };
  return (
    <Modal title={t("manualTitle", { name: d.recipientName })} description={t("manualHint")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={record.pending} onClick={() => record.save(undefined, onClose)}>{t("record")}</Button></>}>
      {!q.data ? <QueryState isError={q.isError} onRetry={() => void q.refetch()} rows={2} /> : <div className="space-y-2"><pre className="whitespace-pre-wrap rounded-md bg-muted p-3 font-sans text-sm">{q.data.text}</pre><Button type="button" size="sm" variant="outline" onClick={() => void copy()}>{t("copy")}</Button></div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("via")}><select value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)} className={fieldClass}>{(["LINE", "PHONE"] as const).map((c) => <option key={c} value={c}>{t(`channel.${c}`)}</option>)}</select></Field>
        <Field label={t("what")}><select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={fieldClass}>{(["NOTIFIED", "CALLED", "ARRIVED"] as const).map((c) => <option key={c} value={c}>{t(`kind.${c}`)}</option>)}</select></Field>
      </div>
      <Field label={t("note")}><input value={note} onChange={(e) => setNote(e.target.value)} className={fieldClass} /></Field>
    </Modal>
  );
}
