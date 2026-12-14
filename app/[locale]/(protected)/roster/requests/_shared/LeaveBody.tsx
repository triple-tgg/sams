"use client";

/** Leave is requested and approved in Human OS; this only shows what it does to the roster. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CheckResultPanel, DataFreshnessBadge, useRosterContext } from "@/components/roster";
import { RosterApiError } from "@/lib/api/roster-platform/common/client";
import { shareLeaveImpact } from "@/lib/api/roster-platform/requests/api";
import { useLeaveImpact, useRequestWrite } from "@/lib/api/roster-platform/requests/hooks";
import { CancelButton, Field, Modal, Notice, ShiftChip } from "../../schedule/_shared/common";
import { QueryState, fieldClass } from "../../flights/_shared/AssignBits";
import { KeyValues, Section, dateText, requirementText, useCode, useRequestError } from "./common";

export function LeaveBody({ leaveRef, canShare, onUrgent }: { leaveRef: string; canShare?: boolean; onUrgent?: () => void }) {
  const t = useTranslations("RosterPlatform.requests.leave");
  const leaveType = useCode("leaveType");
  const { timezone, timeDisplay } = useRosterContext();
  const [share, setShare] = useState(false);
  // Not synced yet: ask Human OS once
  const first = useLeaveImpact(leaveRef);
  const missing = first.error instanceof RosterApiError && first.error.errorCode === "NOT_FOUND";
  const retry = useLeaveImpact(missing ? leaveRef : null, true);
  const query = missing ? retry : first;
  const d = query.data;

  if (!d) {
    const code = query.error instanceof RosterApiError ? query.error.errorCode : "";
    if (code === "FORBIDDEN") return <p className="py-8 text-center text-sm text-muted-foreground">{t("forbidden")}</p>;
    if (code === "NOT_FOUND") return <p className="py-8 text-center text-sm text-muted-foreground">{t("notFound")}</p>;
    return <QueryState isError={query.isError} onRetry={() => void query.refetch()} />;
  }
  const l = d.leave;
  const cancelled = l.humanOsStatus === "CANCELLED";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <DataFreshnessBadge syncedAt={l.syncedAt} sourceLabel="Human OS" timezone={timezone} timeDisplay={timeDisplay} />
        {d.warnings?.length ? <Notice tone="warn">{t("unavailable")}</Notice> : null}
      </div>
      <KeyValues
        items={[
          [t("person"), `${l.staff.nameEn} · ${l.staff.employeeNo} · ${t("team", { team: l.staff.teamName })}`],
          [t("type"), leaveType(l.leaveType)],
          [t("days"), `${dateText(l.dates[0], l.dates[l.dates.length - 1])} (${l.days})`],
          [t("balance"), l.balance ? `${l.balance.before} → ${l.balance.after}` : t("noBalance")],
          [t("blackout"), l.blackout ? (l.blackout.inBlackout ? (l.blackout.periodName ?? t("yes")) : t("no")) : "—"],
          [t("approver"), l.approverName ?? "—"],
          [t("status"), t(`humanOs.${l.humanOsStatus}`)],
          [t("shifts"), d.affectedShifts.length ? <span className="flex flex-wrap gap-2">{d.affectedShifts.map((s) => <span key={s.date} className="inline-flex items-center gap-1"><ShiftChip code={s.shiftCode} /> {dateText(s.date)}</span>)}</span> : t("noShifts")],
        ]}
      />
      {d.coverage.length > 0 && (
        <Section title={t("coverage")}>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>{(["date", "shift", "group", "before", "after", "required"] as const).map((k) => <th key={k} className="px-3 py-2 font-medium">{t(`col.${k}`)}</th>)}</tr>
              </thead>
              <tbody>
                {d.coverage.map((c) => (
                  <tr key={`${c.date}${c.shiftCode}${c.group.role}`} className={cn("border-t border-border", c.status === "SHORT" && "bg-red-50 text-red-900")}>
                    <td className="whitespace-nowrap px-3 py-2">{dateText(c.date)}</td>
                    <td className="px-3 py-2"><ShiftChip code={c.shiftCode} /></td>
                    <td className="px-3 py-2">{[c.group.role, c.group.aircraftTypeCode].filter(Boolean).join(" ")}</td>
                    <td className="px-3 py-2 tabular-nums">{c.before}</td>
                    <td className="px-3 py-2 font-semibold tabular-nums">{c.after}</td>
                    <td className="px-3 py-2 tabular-nums">{c.required}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {d.crsRemaining.map((c) => (
            <p key={`${c.date}${c.shiftCode}`} className="text-xs text-muted-foreground">{t("crs", { shift: c.shiftCode, date: dateText(c.date), type: c.aircraftTypeCode, b1: c.b1, b2: c.b2, flights: c.flightsNeedingCrs })}</p>
          ))}
        </Section>
      )}
      <CheckResultPanel result={d.checkResult} />
      {d.plannedFollowUps.map((f) => <Notice key={`${f.date}${f.shiftCode}`}>{t("followUp", { shift: f.shiftCode, date: dateText(f.date), need: requirementText(f.requirement) })}</Notice>)}
      {!cancelled && (
        <div className="flex flex-wrap justify-end gap-2">
          {d.humanOsUrl && (
            <Button asChild size="md" variant="outline" color="secondary">
              <a href={d.humanOsUrl} target="_blank" rel="noopener noreferrer">{t("open")} <ExternalLink className="ml-1 h-3.5 w-3.5" aria-hidden="true" /></a>
            </Button>
          )}
          {canShare && <Button type="button" size="md" variant="outline" onClick={() => setShare(true)}>{t("share")}</Button>}
          {onUrgent && <Button type="button" size="md" color="destructive" onClick={onUrgent}>{t("urgent")}</Button>}
        </div>
      )}
      {share && <ShareDialog leaveRef={leaveRef} approver={l.approverName} onClose={() => setShare(false)} />}
    </div>
  );
}

function ShareDialog({ leaveRef, approver, onClose }: { leaveRef: string; approver: string | null; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.requests.leave");
  const [note, setNote] = useState("");
  const showError = useRequestError();
  const write = useRequestWrite(() => shareLeaveImpact(leaveRef, note.trim()));
  const send = () => write.mutate(undefined, { onSuccess: () => (toast.success(t("shared")), onClose()), onError: showError });
  return (
    <Modal title={t("share")} description={approver ? t("shareTo", { name: approver }) : undefined} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={write.isPending} onClick={send}>{t("send")}</Button></>}>
      <Field label={t("note")}>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className={cn(fieldClass, "h-auto py-2")} />
      </Field>
    </Modal>
  );
}

/** Opened from a Human OS link: the impact of one leave, nothing else */
export function LeaveView({ leaveRef, onBack }: { leaveRef: string; onBack: () => void }) {
  const t = useTranslations("RosterPlatform.requests.leave");
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {t("back")}
      </button>
      <h2 className="text-lg font-semibold">{t("viewTitle")}</h2>
      <LeaveBody leaveRef={leaveRef} />
    </div>
  );
}
