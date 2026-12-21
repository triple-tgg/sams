"use client";

/** One roster period: deadlines, versions, checklist, approval and what happens after publishing. */
import { useCallback, useState, type ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckCircle2, CircleAlert, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useRosterContext } from "@/components/roster";
import type { Reason } from "@/lib/api/roster-platform/common/types";
import { approvePeriod, newVersion, publishPeriod, rejectPeriod, submitPeriod } from "@/lib/api/roster-platform/schedule/api";
import { useChecklist, usePeriod, useScheduleWrite, useVersions } from "@/lib/api/roster-platform/schedule/hooks";
import type { PeriodDetail, PublishChecklist, RosterVersion } from "@/lib/api/roster-platform/schedule/types";
import { dayMonth, monthLabel, rangeLabel } from "@/lib/roster/schedule/grid";
import { formatStationDateTime, stationToday } from "@/lib/roster/time";
import { QueryState } from "../../flights/_shared/AssignBits";
import { CancelButton, Card, Modal, Notice, StatusBadge, useReasonText, useScheduleError } from "../../schedule/_shared/common";
import { ReasonDialog } from "../../schedule/_shared/StaffDialogs";
import { AfterPublish, HumanOsCard, ShiftSummaryDialog } from "./AfterPublish";
import { ComparePanel, MetricsTable } from "./Compare";
import { OrangeReason, type ReasonState } from "./OrangeReason";

interface Props {
  periodId: number;
  plannedPublishDate?: string;
  ack?: { acknowledged: number; total: number } | null;
  edits: number;
  /** Menu permission (ROSTER_PUBLISH canEdit); each button also needs myPermissions from the server */
  canEditMenu: boolean;
}

export function PeriodView(props: Props) {
  const { data, isError, refetch } = usePeriod(props.periodId);
  if (!data) return <QueryState isError={isError} onRetry={() => void refetch()} rows={6} />;
  // Reasons typed for the checklist belong to one version
  return <Detail key={data.period.currentVersion} {...props} d={data} />;
}

function Detail({ d, plannedPublishDate, ack, edits, canEditMenu }: Props & { d: PeriodDetail }) {
  const t = useTranslations("RosterPlatform.publish");
  const locale = useLocale();
  const { timezone, timeDisplay, stations } = useRosterContext();
  const showError = useScheduleError();
  const rejectText = useReasonText("ROSTER_REJECT");
  const p = d.period;
  const tz = stations.find((s) => s.code === p.stationCode)?.timezone ?? timezone;
  const today = stationToday(tz);
  const id = p.periodId;
  const versionNo = p.currentVersion;
  const preparing = ["DRAFT", "IN_REVIEW", "APPROVED"].includes(p.status);
  const checklist = useChecklist(id, versionNo, preparing);
  const versions = useVersions(id);
  const [reasons, setReasons] = useState<Record<string, ReasonState>>({});
  const onReason = useCallback((code: string, r: ReasonState) => setReasons((s) => ({ ...s, [code]: r })), []);
  const [open, setOpen] = useState<"publish" | "reject" | "shift" | { restore: number } | null>(null);
  const [base, setBase] = useState<number | null>(null);

  const perms = d.myPermissions;
  const can = { submit: canEditMenu && perms.canSubmit, approve: canEditMenu && perms.canApprove, publish: canEditMenu && perms.canPublish, restore: canEditMenu && p.status === "DRAFT" && perms.editMode === "DIRECT", remind: canEditMenu && perms.canRemind };
  const orange = checklist.data?.items.filter((i) => i.requiresReason) ?? [];
  const reasonsOk = orange.every((i) => reasons[i.code]?.valid);

  const submit = useScheduleWrite(() =>
    submitPeriod(id, { versionNo, expectedVersionNo: versionNo, orangeReasons: orange.map((i) => ({ code: i.code, reasonCode: reasons[i.code].reason.code, text: reasons[i.code].reason.text?.trim() || undefined })) }),
  );
  const approve = useScheduleWrite(() => approvePeriod(id, { versionNo }));
  const publish = useScheduleWrite(() => publishPeriod(id, { versionNo, expectedVersionNo: versionNo, notify: true }));
  const restore = useScheduleWrite((fromVersion: number) => newVersion(id, { action: "RESTORE", fromVersion, expectedVersionNo: versionNo }));
  const busy = submit.isPending || approve.isPending || publish.isPending || restore.isPending;
  const prevVersion = versions.data?.find((v) => v.versionNo < versionNo)?.versionNo ?? 0;

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">{p.stationCode} · {monthLabel(p.startDate)}</h2>
        <StatusBadge status={p.status} version={versionNo} />
        {today >= d.milestones.freezeFrom && today <= d.milestones.freezeTo && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800">{t("freeze")}</span>}
        <span className="text-xs text-muted-foreground">{rangeLabel(p.startDate, p.endDate)}</span>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          {p.publishedVersion && <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => setOpen("shift")}>{t("shiftSummary.title")}</button>}
          <Link href={`/${locale}/roster/schedule?station=${p.stationCode}&view=month&from=${p.startDate}`} className="text-sm font-medium text-primary hover:underline">{t("openSchedule", { version: versionNo })}</Link>
        </div>
      </div>

      <Timeline d={d} today={today} />
      {d.rejectedReason && p.status === "DRAFT" && <Notice tone="warn">{t("rejected", { reason: rejectText(d.rejectedReason) })}</Notice>}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          {p.publishedVersion && <AfterPublish periodId={id} version={p.publishedVersion} stationCode={p.stationCode} ack={ack ?? null} edits={edits} requests={d.pendingChangeRequestCount} canRemind={can.remind} timezone={tz} />}
          <Card title={t("versions.title")}>
            {!versions.data ? (
              <QueryState isError={versions.isError} onRetry={() => void versions.refetch()} rows={2} />
            ) : (
              <ol className="max-h-80 divide-y divide-border overflow-y-auto">
                {versions.data.map((v) => (
                  <li key={v.versionNo} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    <span className="min-w-0 flex-1">
                      <VersionName v={v} />
                      <span className="block text-xs text-muted-foreground">{[v.createdBy?.shortName ?? t("versions.system"), formatStationDateTime(v.createdAt, tz, timeDisplay), v.note].filter(Boolean).join(" · ")}</span>
                    </span>
                    {v.isPublished && <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-medium text-emerald-800">{t("versions.published")}</span>}
                    {v.versionNo === versionNo ? (
                      <span className="rounded border border-border px-2 py-0.5 text-xs">{t("versions.current")}</span>
                    ) : (
                      <>
                        <Button type="button" size="sm" variant="outline" aria-pressed={base === v.versionNo} onClick={() => setBase(v.versionNo)}>{t("versions.compare")}</Button>
                        {can.restore && <Button type="button" size="sm" variant="outline" color="secondary" onClick={() => setOpen({ restore: v.versionNo })}>{t("versions.use")}</Button>}
                      </>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Card>
          {(base ?? prevVersion) > 0 && <ComparePanel periodId={id} base={base ?? prevVersion} target={versionNo} />}
        </div>

        <div className="space-y-4">
          {preparing && (
            <Card title={t("check.title", { version: versionNo })}>
              {!checklist.data ? (
                <QueryState isError={checklist.isError} onRetry={() => void checklist.refetch()} rows={4} />
              ) : (
                <Checklist c={checklist.data} askReasons={can.submit} onReason={onReason} />
              )}
            </Card>
          )}
          {checklist.data?.previousPeriodComparison && preparing && (
            <Card title={t("check.previous")}>
              <MetricsTable base={checklist.data.previousPeriodComparison.metrics.previous} target={checklist.data.previousPeriodComparison.metrics.current} baseLabel={t("check.last")} targetLabel={t("check.this")} />
            </Card>
          )}
          {preparing && (
            <section className="space-y-3 rounded-lg border-2 border-primary p-4">
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-muted-foreground">{t("people.prepared")}</dt>
                <dd>{(d.submittedBy ?? d.workingVersion.createdBy)?.shortName ?? t("versions.system")}</dd>
                <dt className="text-muted-foreground">{t("people.approver")}</dt>
                <dd>{d.approvedBy?.shortName ?? t("people.manager", { station: p.stationCode })}</dd>
                {plannedPublishDate && (
                  <>
                    <dt className="text-muted-foreground">{t("people.due")}</dt>
                    <dd className={cn(plannedPublishDate < today && "font-semibold text-red-700")}>{dayMonth(plannedPublishDate)}{plannedPublishDate < today && ` · ${t("people.late")}`}</dd>
                  </>
                )}
              </dl>
              {can.submit && (
                <>
                  <Button type="button" size="md" className="w-full" disabled={!checklist.data?.canSubmit || !reasonsOk || busy} onClick={() => submit.mutate(undefined, { onSuccess: () => toast.success(t("actions.submitted")), onError: showError })}>{t("actions.submit")}</Button>
                  {checklist.data && (!checklist.data.canSubmit || !reasonsOk) && <p className="text-xs text-muted-foreground">{t(checklist.data.canSubmit ? "actions.needReasons" : "actions.fixRed")}</p>}
                </>
              )}
              {p.status === "IN_REVIEW" && !can.approve && <p className="text-sm">{t("actions.waiting")}</p>}
              {can.approve && (
                <div className="grid grid-cols-2 gap-2">
                  <Button type="button" size="md" disabled={busy} onClick={() => approve.mutate(undefined, { onSuccess: () => toast.success(t("actions.approved")), onError: showError })}>{t("actions.approve")}</Button>
                  <Button type="button" size="md" variant="outline" color="destructive" disabled={busy} onClick={() => setOpen("reject")}>{t("actions.reject")}</Button>
                </div>
              )}
              {can.publish && <Button type="button" size="md" className="w-full" disabled={busy} onClick={() => setOpen("publish")}>{t("actions.publish")}</Button>}
              {p.status === "APPROVED" && !can.publish && <p className="text-sm">{t("actions.waitingPublish")}</p>}
              {can.restore && prevVersion > 0 && <Button type="button" size="md" variant="outline" color="secondary" className="w-full" disabled={busy} onClick={() => setOpen({ restore: prevVersion })}>{t("actions.revert", { version: prevVersion })}</Button>}
              <p className="text-xs text-muted-foreground">{t("people.onPublish")}</p>
            </section>
          )}
          {d.integrationPhase === "HUMAN_OS_MASTER" && p.status !== "CLOSED" && <HumanOsCard periodId={id} canSend={canEditMenu && perms.canEdit && p.status === "PUBLISHED"} canPull={can.restore} />}
        </div>
      </div>

      {open === "reject" && <ReasonDialog title={t("actions.rejectTitle")} confirm={t("actions.reject")} context="ROSTER_REJECT" run={(reason: Reason) => rejectPeriod(id, { versionNo, reason })} onClose={() => setOpen(null)} />}
      {open === "publish" && (
        <Confirm title={t("actions.publishTitle", { station: p.stationCode, month: monthLabel(p.startDate), version: versionNo })} confirm={t("actions.publish")} busy={busy} onClose={() => setOpen(null)}
          onConfirm={() => publish.mutate(undefined, { onSuccess: (r) => { toast.success(t("actions.published", { count: r.notifiedStaffCount })); setOpen(null); }, onError: (e) => { setOpen(null); showError(e); } })}>
          <p>{t("people.onPublish")}</p>
          <p>{t(d.integrationPhase === "HUMAN_OS_MASTER" ? "actions.publishPhase1" : "actions.publishPhase2")}</p>
        </Confirm>
      )}
      {open !== null && typeof open === "object" && (
        <Confirm title={t("actions.restoreTitle", { version: open.restore })} confirm={t("versions.use")} busy={busy} onClose={() => setOpen(null)}
          onConfirm={() => restore.mutate(open.restore, { onSuccess: () => toast.success(t("actions.restored")), onError: (e) => { setOpen(null); showError(e); } })}>
          <p>{t("actions.restoreBody", { from: open.restore, next: versionNo + 1 })}</p>
        </Confirm>
      )}
      {open === "shift" && <ShiftSummaryDialog stationCode={p.stationCode} initialDate={today < p.startDate ? p.startDate : today > p.endDate ? p.endDate : today} timezone={tz} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Confirm({ title, confirm, busy, onConfirm, onClose, children }: { title: string; confirm: string; busy: boolean; onConfirm: () => void; onClose: () => void; children: ReactNode }) {
  return (
    <Modal title={title} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={busy} onClick={onConfirm}>{confirm}</Button></>}>
      <div className="space-y-2 text-sm">{children}</div>
    </Modal>
  );
}

function VersionName({ v }: { v: RosterVersion }) {
  const t = useTranslations("RosterPlatform.publish.versions");
  return <b className="font-semibold">v{v.versionNo} · {[v.origin === "MANUAL" && v.manualEditCount > 0 ? null : t(`origin.${v.origin}`, { version: v.restoredFromVersion ?? 0 }), v.manualEditCount > 0 && t("edits", { count: v.manualEditCount })].filter(Boolean).join(" + ")}</b>;
}

function Checklist({ c, askReasons, onReason }: { c: PublishChecklist; askReasons: boolean; onReason: (code: string, r: ReasonState) => void }) {
  const t = useTranslations("RosterPlatform.publish.check");
  return (
    <ul className="space-y-2 text-sm">
      {c.items.map((i) => (
        <li key={i.code} className="space-y-1">
          <p className="flex gap-2">
            {i.level === "GREEN" ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" aria-label={t("ok")} /> : i.level === "ORANGE" ? <CircleAlert className="h-5 w-5 shrink-0 text-orange-600" aria-label={t("attention")} /> : <XCircle className="h-5 w-5 shrink-0 text-red-700" aria-label={t("mustFix")} />}
            <span>{t.has(`item.${i.code}`) ? t(`item.${i.code}`, i.params) : i.code}</span>
          </p>
          {askReasons && i.requiresReason && <OrangeReason code={i.code} onChange={onReason} />}
        </li>
      ))}
    </ul>
  );
}

function Timeline({ d, today }: { d: PeriodDetail; today: string }) {
  const t = useTranslations("RosterPlatform.publish.timeline");
  const m = d.milestones;
  const steps = [
    { k: "draft", from: m.draftFrom, to: m.draftTo },
    { k: "submit", from: m.submitBy, to: m.submitBy },
    { k: "publish", from: m.publishBy, to: m.publishBy },
    { k: "ack", from: m.ackBy, to: m.ackBy },
    { k: "freeze", from: m.freezeFrom, to: m.freezeTo },
  ];
  const current = steps.find((s) => s.to >= today)?.k;
  return (
    <section className="space-y-2 rounded-lg border border-border p-4">
      <h3 className="text-sm font-semibold">{t("title")} <span className="font-normal text-orange-700">· {t("unconfirmed")}</span></h3>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {steps.map((s) => (
          <li key={s.k} aria-current={s.k === current ? "step" : undefined} className={cn("rounded-md border p-2 text-sm", s.k === current ? "border-2 border-primary bg-primary/5" : s.to < today ? "border-emerald-200 bg-emerald-50" : "border-border")}>
            <span className="block text-xs text-muted-foreground">{s.from === s.to ? dayMonth(s.from) : `${dayMonth(s.from)} – ${dayMonth(s.to)}`}</span>
            <b className="font-semibold">{t(`step.${s.k}`)}</b>
            <span className="block text-xs text-muted-foreground">{t(`who.${s.k}`)}</span>
          </li>
        ))}
      </ol>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-primary">{t("whoEdits")}</summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full text-left text-xs">
            <thead><tr className="bg-muted">{["when", "planner", "manager", "engineer"].map((c) => <th key={c} className="p-2">{t(`table.${c}`)}</th>)}</tr></thead>
            <tbody>
              {["draft", "published", "freeze", "during"].map((r) => <tr key={r} className="border-t border-border">{["when", "planner", "manager", "engineer"].map((c) => <td key={c} className="p-2">{t(`table.${r}.${c}`)}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      </details>
      <p className="text-xs text-muted-foreground">{t(d.integrationPhase === "HUMAN_OS_MASTER" ? "phase1" : "phase2")}</p>
    </section>
  );
}
