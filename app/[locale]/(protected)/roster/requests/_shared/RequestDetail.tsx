"use client";

/** One request: steps, facts, checks, linked requests, history, and the buttons the server allows. */
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Check, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CheckResultPanel } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/requests/api";
import { useRequest } from "@/lib/api/roster-platform/requests/hooks";
import type { RequestAction, RequestDetail, RequestOf } from "@/lib/api/roster-platform/requests/types";
import { RosterApiError } from "@/lib/api/roster-platform/common/client";
import { Notice, useReasonText } from "../../schedule/_shared/common";
import { QueryState } from "../../flights/_shared/AssignBits";
import { CalloutBody } from "./CalloutBody";
import type { CreateKind, CreatePrefill } from "./CreateDialogs";
import { LeaveBody } from "./LeaveBody";
import { OpenShiftBody } from "./OpenShiftBody";
import { OtBody } from "./OtBody";
import { BeforeAfterGrid, CheckedDialog, KeyValues, ReasonDialog, RequestStatusPill, Section, TypeBadge, dateText, nameFrom, useCode, useCodeText, useStationTimes } from "./common";

export interface BodyProps {
  detail: RequestDetail;
  /** True when the server allows the action and the menu permission is on */
  can: (a: RequestAction) => boolean;
  onOpen: (id: number) => void;
}

export function RequestDetailPanel({ id, canEdit, canCreate, onOpen, onCreate }: { id: number; canEdit: boolean; canCreate: boolean; onOpen: (id: number) => void; onCreate: (kind: CreateKind, prefill?: CreatePrefill) => void }) {
  const t = useTranslations("RosterPlatform.requests");
  const { data, error, isError, refetch } = useRequest(id);
  if (!data) {
    const code = error instanceof RosterApiError ? error.errorCode : "";
    return code === "NOT_FOUND" || code === "FORBIDDEN" ? <p className="py-8 text-center text-sm text-muted-foreground">{t("notFound")}</p> : <QueryState isError={isError} onRetry={() => void refetch()} />;
  }
  return <Detail detail={data} canEdit={canEdit} canCreate={canCreate} onOpen={onOpen} onCreate={onCreate} />;
}

function Detail({ detail, canEdit, canCreate, onOpen, onCreate }: { detail: RequestDetail; canEdit: boolean; canCreate: boolean; onOpen: (id: number) => void; onCreate: (kind: CreateKind, prefill?: CreatePrefill) => void }) {
  const t = useTranslations("RosterPlatform.requests");
  const locale = useLocale();
  const title = useCodeText("title");
  const { request: r } = detail;
  const can = (a: RequestAction) => canEdit && detail.myActions.includes(a);
  const body = { detail, can, onOpen };
  return (
    <div className="space-y-5">
      <header className="space-y-1.5 pr-8 lg:pr-0">
        <div className="flex flex-wrap items-center gap-2">
          <TypeBadge type={r.type} />
          <RequestStatusPill status={r.status} stage={r.stage} type={r.type} />
          <span className="text-xs text-muted-foreground">{r.requestNo}</span>
        </div>
        <h2 className="text-lg font-semibold">{title(detail.title)}</h2>
        <p className="text-sm text-muted-foreground">{[r.stationCode, dateText(r.dateFrom, r.dateTo)].join(" · ")}</p>
      </header>

      <Stepper detail={detail} />
      {r.status === "AUTO_APPROVED" && <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{t("autoApproved")}</p>}
      {detail.checkIsStale && <Notice tone="warn">{t("checkStale")}</Notice>}

      {r.type === "LEAVE" && <LeaveBody leaveRef={r.payload.leaveRef} canShare={can("SHARE_IMPACT")} onUrgent={can("OPEN_URGENT") && canCreate ? () => onCreate("URGENT", { eventKind: r.payload.leaveType === "SICK" ? "SICK_LEAVE" : "EMERGENCY_LEAVE", subjectStaffId: r.payload.staffId, linkedRequestId: r.requestId, text: title(detail.title) }) : undefined} />}
      {r.type === "SWAP" && <SwapBody {...body} />}
      {r.type === "OPEN_SHIFT" && <OpenShiftBody {...body} onCreateOt={canCreate ? () => onCreate("OT", { date: r.payload.date, linkedRequestId: r.requestId }) : undefined} />}
      {r.type === "OT" && <OtBody {...body} />}
      {r.type === "CALLOUT" && <CalloutBody {...body} />}
      {r.type === "SCHEDULE_CHANGE" && <ChangeBody {...body} />}

      {detail.checkResult && (
        <Section title={t("checks")}>
          <CheckResultPanel result={detail.checkResult} staffName={nameFrom(detail.people)} />
        </Section>
      )}

      {detail.linked.length > 0 && (
        <Section title={t("linked.title")}>
          <ul className="space-y-1">
            {detail.linked.map((l) => (
              <li key={l.requestId}>
                <button type="button" onClick={() => onOpen(l.requestId)} className="flex items-center gap-2 rounded-md px-1 py-1 text-left text-sm hover:bg-muted">
                  <span className="text-xs text-muted-foreground">{t(`linked.${l.relation}`)}</span>
                  <TypeBadge type={l.type} />
                  <span className="font-medium text-primary">{title(l.summary)}</span>
                  <ChevronRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <History detail={detail} />
      {(r.type === "SCHEDULE_CHANGE" || r.type === "SWAP" || r.type === "OPEN_SHIFT") && (
        <a href={`/${locale}/roster/schedule?station=${r.stationCode}&from=${r.dateFrom}`} className="inline-block text-sm font-medium text-primary hover:underline">
          {t("openSchedule")}
        </a>
      )}
      <DecisionBar {...body} />
    </div>
  );
}

function Stepper({ detail }: { detail: RequestDetail }) {
  const stage = useCode(`stage.${detail.request.type}`);
  const { dateTime } = useStationTimes(detail.request.stationCode);
  return (
    <ol className="flex flex-wrap gap-x-4 gap-y-2">
      {detail.steps.map((s, i) => (
        <li key={s.stage} aria-current={s.state === "CURRENT" ? "step" : undefined} className={cn("flex items-start gap-1.5 text-xs", s.state === "TODO" && "text-muted-foreground")}>
          <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold", s.state === "DONE" ? "bg-emerald-600 text-white" : s.state === "CURRENT" ? "bg-primary text-primary-foreground" : "bg-muted")}>{s.state === "DONE" ? <Check className="h-3 w-3" aria-hidden="true" /> : i + 1}</span>
          <span>
            <span className={cn("block", s.state === "CURRENT" && "font-semibold")}>{stage(s.stage)}</span>
            {s.at && s.state !== "TODO" && <span className="block text-muted-foreground">{dateTime(s.at)}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

function History({ detail }: { detail: RequestDetail }) {
  const t = useTranslations("RosterPlatform.requests");
  const action = useCode("history");
  const reasonText = useReasonText("DEFAULT");
  const { dateTime } = useStationTimes(detail.request.stationCode);
  if (!detail.history.length) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-semibold">{t("historyTitle", { count: detail.history.length })}</summary>
      <ul className="mt-2 space-y-1">
        {detail.history.map((h, i) => (
          <li key={i} className="text-muted-foreground">
            <span className="tabular-nums">{dateTime(h.at)}</span> · {h.actorName} · <span className="text-foreground">{action(h.action)}</span>
            {h.reason && ` · ${h.reason.code === "NOTE" ? h.reason.text : reasonText(h.reason)}`}
          </li>
        ))}
      </ul>
    </details>
  );
}

// ── Approve / reject / cancel ──────────────────────────────

function DecisionBar({ detail, can }: BodyProps) {
  const t = useTranslations("RosterPlatform.requests.decide");
  const [open, setOpen] = useState<"APPROVE" | "REJECT" | "CANCEL" | null>(null);
  const r = detail.request;
  const close = () => setOpen(null);
  if (!(["APPROVE", "REJECT", "CANCEL"] as const).some(can)) return null;
  return (
    <div className="sticky bottom-0 -mx-4 flex flex-wrap justify-end gap-2 border-t border-border bg-card px-4 py-3 lg:static lg:mx-0 lg:px-0 lg:pb-0">
      {can("CANCEL") && <Button type="button" size="md" variant="outline" color="destructive" onClick={() => setOpen("CANCEL")}>{t("cancel")}</Button>}
      {can("REJECT") && <Button type="button" size="md" variant="outline" color="destructive" onClick={() => setOpen("REJECT")}>{t("reject")}</Button>}
      {can("APPROVE") && <Button type="button" size="md" onClick={() => setOpen("APPROVE")}>{t("approve")}</Button>}
      {open === "APPROVE" && <CheckedDialog title={t("approveTitle")} description={t("approveHint")} dryKey={["approve", r.requestId, r.rowVersion]} run={(b) => api.approveRequest(r.requestId, { ...b, rowVersion: r.rowVersion })} confirm={t("approve")} done={t("approved")} onClose={close} />}
      {open === "REJECT" && <ReasonDialog title={t("rejectTitle")} context="REQUEST_DECLINE" confirm={t("reject")} danger run={(reason) => api.rejectRequest(r.requestId, { rowVersion: r.rowVersion, reason })} onClose={close} onDone={() => toast.success(t("rejected"))} />}
      {open === "CANCEL" && <ReasonDialog title={t("cancelTitle")} context="REQUEST_DECLINE" confirm={t("cancel")} danger run={(reason) => api.cancelRequest(r.requestId, { rowVersion: r.rowVersion, reason })} onClose={close} onDone={() => toast.success(t("cancelled"))} />}
    </div>
  );
}

// ── Swap and schedule change ───────────────────────────────

function SwapBody({ detail }: BodyProps) {
  const t = useTranslations("RosterPlatform.requests.swap");
  const r = detail.request as RequestOf<"SWAP">;
  const p = r.payload;
  const name = nameFrom(detail.people);
  const role = useCode("approver");
  const origin = useCode("origin");
  const reasonText = useReasonText("SWAP");
  const { dateTime } = useStationTimes(r.stationCode);
  const side = (s: typeof p.requester) => `${name(s.staffId)} · ${s.shiftCode === "OFF" ? t("off") : s.shiftCode} ${dateText(s.date)}`;
  return (
    <div className="space-y-4">
      {r.stage === "AWAITING_COUNTERPARTY" && r.status === "PENDING" && <Notice>{t("waiting", { name: name(p.counterparty.staffId) })}</Notice>}
      <KeyValues
        items={[
          [t("requester"), side(p.requester)],
          [t("counterparty"), side(p.counterparty)],
          [t("accepted"), p.counterpartyResponse?.decision === "ACCEPTED" ? dateTime(p.counterpartyResponse.at) : t("notYet")],
          [t("reason"), reasonText(r.reason ?? null)],
          [t("auto"), p.autoApproveEligible ? t("autoYes") : t("autoNo")],
          [t("approver"), r.approverRole ? role(r.approverRole) : ""],
          [t("origin"), origin(r.origin)],
        ]}
      />
      <Section title={t("change")}>
        <BeforeAfterGrid rows={p.beforeAfter} name={name} />
      </Section>
    </div>
  );
}

function ChangeBody({ detail }: BodyProps) {
  const t = useTranslations("RosterPlatform.requests.swap");
  const r = detail.request as RequestOf<"SCHEDULE_CHANGE">;
  const role = useCode("approver");
  const reasonText = useReasonText("ROSTER_EDIT");
  return (
    <div className="space-y-4">
      <KeyValues items={[[t("requestedBy"), r.requestedBy?.shortName ?? ""], [t("reason"), reasonText(r.reason ?? null)], [t("approver"), r.approverRole ? role(r.approverRole) : ""], [t("version"), `v${r.payload.basedOnVersion}`]]} />
      <Section title={t("change")}>
        <BeforeAfterGrid rows={r.payload.changes.map((c) => ({ staffId: c.staffId, date: c.date, before: c.fromShiftCode, after: c.toShiftCode }))} name={nameFrom(detail.people)} />
      </Section>
    </div>
  );
}
