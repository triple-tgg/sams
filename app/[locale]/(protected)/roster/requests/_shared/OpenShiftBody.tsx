"use client";

/** Open shift: who can take it, ranked by the server; the planner picks. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CheckResultPanel } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/requests/api";
import { useCandidates, useRequestWrite } from "@/lib/api/roster-platform/requests/hooks";
import type { OpenShiftCandidate, RequestOf } from "@/lib/api/roster-platform/requests/types";
import { hours } from "@/lib/roster/schedule/grid";
import { Field, Notice, ShiftChip } from "../../schedule/_shared/common";
import { EmptyState, QueryState, fieldClass } from "../../flights/_shared/AssignBits";
import type { BodyProps } from "./RequestDetail";
import { CheckedDialog, KeyValues, OutcomePill, Pill, ReasonDialog, Section, dateText, nameFrom, requirementText, useCode, useRequestError, useStationTimes } from "./common";

export function OpenShiftBody({ detail, can, onOpen, onCreateOt }: BodyProps & { onCreateOt?: () => void }) {
  const t = useTranslations("RosterPlatform.requests.openShift");
  const from = useCode("openShift.from");
  const r = detail.request as RequestOf<"OPEN_SHIFT">;
  const p = r.payload;
  const name = nameFrom(detail.people);
  const { dateTime } = useStationTimes(r.stationCode);
  const [closing, setClosing] = useState(false);
  const [fallback, setFallback] = useState<"NONE" | "CREATE_OT" | "OPEN_URGENT_EVENT">("NONE");
  const showError = useRequestError();
  const remind = useRequestWrite(() => api.offerShift(r.requestId, p.offeredTo.length ? "REMIND" : "ALL_ELIGIBLE"));
  return (
    <div className="space-y-4">
      {p.filledBy?.length ? <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{t("filled", { names: p.filledBy.map((f) => name(f.staffId)).join(", ") })}</p> : null}
      <KeyValues
        items={[
          [t("shift"), <span key="s" className="inline-flex items-center gap-1.5"><ShiftChip code={p.shiftCode} /> {dateText(p.date)}</span>],
          [t("need"), `${requirementText(p.requirement)} × ${p.slots}`],
          [t("source"), from(p.createdFrom)],
          [t("sent"), t("people", { count: p.offeredTo.length })],
          [t("closes"), dateTime(p.closesAt)],
          [t("method"), t(`mode.${p.selectionMode}`)],
        ]}
      />
      {r.status === "PENDING" && <Candidates detail={detail} can={can} onOpen={onOpen} />}
      {(r.status === "EXPIRED" || r.status === "CANCELLED") && onCreateOt && <Button type="button" size="md" variant="outline" onClick={onCreateOt}>{t("createOt")}</Button>}
      {(can("OFFER") || can("CLOSE")) && (
        <div className="flex flex-wrap justify-end gap-2">
          {can("CLOSE") && <Button type="button" size="md" variant="outline" color="destructive" onClick={() => setClosing(true)}>{t("close")}</Button>}
          {can("OFFER") && (
            <Button type="button" size="md" variant="outline" disabled={remind.isPending} onClick={() => remind.mutate(undefined, { onSuccess: (x) => toast.success(t("reminded", { count: x.offeredCount })), onError: showError })}>
              {p.offeredTo.length ? t("remind") : t("offer")}
            </Button>
          )}
        </div>
      )}
      {closing && (
        <ReasonDialog
          title={t("closeTitle")}
          context="EVENT_CLOSE"
          confirm={t("close")}
          danger
          onClose={() => setClosing(false)}
          run={async (reason) => {
            const res = await api.closeRequest(r.requestId, { rowVersion: r.rowVersion, reason, fallback });
            toast.success(t("closed"));
            if (fallback === "CREATE_OT") onCreateOt?.();
            else if (res?.followUpRequestId) onOpen(res.followUpRequestId);
          }}
        >
          <Field label={t("fallback")}>
            <select value={fallback} onChange={(e) => setFallback(e.target.value as typeof fallback)} className={fieldClass}>
              {(["NONE", ...(onCreateOt ? (["CREATE_OT"] as const) : []), "OPEN_URGENT_EVENT"] as const).map((k) => <option key={k} value={k}>{t(`fallbackOption.${k}`)}</option>)}
            </select>
          </Field>
        </ReasonDialog>
      )}
    </div>
  );
}

function Candidates({ detail, can }: BodyProps) {
  const t = useTranslations("RosterPlatform.requests.openShift");
  const r = detail.request as RequestOf<"OPEN_SHIFT">;
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<OpenShiftCandidate | null>(null);
  const q = useCandidates(r.requestId, all);
  const items = q.data?.items ?? [];
  const sel = items.find((c) => c.staffId === picked);
  const pickable = (c: OpenShiftCandidate) => c.availability === "AVAILABLE" && c.outcome !== "BLOCK";
  return (
    <Section title={t("candidates")}>
      <label className="flex items-center gap-1.5 text-sm">
        <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="accent-primary" /> {t("showAll")}
      </label>
      {!q.data ? (
        <QueryState isError={q.isError} onRetry={() => void q.refetch()} rows={3} />
      ) : !items.length ? (
        <EmptyState>{t("none")}</EmptyState>
      ) : (
        <>
          {!items.some((c) => c.offerResponse === "INTERESTED") && <Notice>{t("noResponse")}</Notice>}
          <div className="max-h-80 overflow-auto rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
                <tr>{(["name", "nights", "ot", "rest", "response", "check"] as const).map((k) => <th key={k} className="px-2 py-2 font-medium">{t(`col.${k}`)}</th>)}</tr>
              </thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.staffId} className={cn("border-t border-border", !pickable(c) && "opacity-60", picked === c.staffId && "bg-primary/5")}>
                    <td className="px-2 py-2">
                      <label className="flex items-center gap-2">
                        {can("ASSIGN") && <input type="radio" name="open-shift" disabled={!pickable(c)} checked={picked === c.staffId} onChange={() => setPicked(c.staffId)} className="accent-primary" />}
                        <span>
                          <span className="font-medium">{c.shortName}</span> <span className="text-xs text-muted-foreground">{t("team", { team: c.teamName })}</span>
                          {c.recommended && <Pill className="ml-1 bg-blue-100 text-blue-800">{t("recommended")}</Pill>}
                        </span>
                      </label>
                    </td>
                    <td className="px-2 py-2 tabular-nums">{c.fairness.nightShiftsMonth}</td>
                    <td className="px-2 py-2 tabular-nums">{hours(c.fairness.otMonthMin)} h</td>
                    <td className="px-2 py-2 tabular-nums">{hours(c.fairness.restBeforeMin)} h</td>
                    <td className="px-2 py-2">{c.availability === "AVAILABLE" ? t(`response.${c.offerResponse}`) : t(`availability.${c.availability}`, { station: c.currentStationCode ?? "" })}</td>
                    <td className="px-2 py-2"><OutcomePill outcome={c.outcome} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sel && <CheckResultPanel result={sel.checkResult} />}
          {can("ASSIGN") && (
            <Button type="button" size="md" disabled={!sel} onClick={() => sel && setConfirm(sel)}>
              {sel ? t("select", { name: sel.shortName }) : t("selectNone")}
            </Button>
          )}
        </>
      )}
      {confirm && (
        <CheckedDialog
          title={t("assignTitle", { name: confirm.shortName })}
          description={confirm.recommended ? undefined : t("notRecommended")}
          dryKey={["assign", r.requestId, confirm.staffId, r.rowVersion]}
          run={(b) => api.assignShift(r.requestId, { ...b, staffId: confirm.staffId, rowVersion: r.rowVersion })}
          reasonContext={confirm.recommended || !items.some((c) => c.recommended) ? undefined : "DEFAULT"}
          confirm={t("assign")}
          done={t("assigned", { name: confirm.shortName })}
          onClose={() => setConfirm(null)}
        />
      )}
    </Section>
  );
}
