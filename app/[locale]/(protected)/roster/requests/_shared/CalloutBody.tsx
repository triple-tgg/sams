"use client";

/** AOG / call-out: find people from four sources in order, call them, and follow them until they arrive. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import * as api from "@/lib/api/roster-platform/requests/api";
import { useCalloutCandidates, useRequestWrite } from "@/lib/api/roster-platform/requests/hooks";
import type { CalloutCallee, CalloutCandidate, CalloutOutcome, ProgressEvent, RequestOf, RequestSuggestion } from "@/lib/api/roster-platform/requests/types";
import { hours } from "@/lib/roster/schedule/grid";
import { Field, Notice } from "../../schedule/_shared/common";
import { QueryState, fieldClass, useRuleText } from "../../flights/_shared/AssignBits";
import type { BodyProps } from "./RequestDetail";
import { CheckedDialog, KeyValues, OutcomePill, Pill, ReasonDialog, Section, dateText, nameFrom, requirementText, useCode, useNow, useRequestError, useStationTimes } from "./common";

const done = (c: CalloutCallee) => !!(c.arrivedAt || c.declinedAt || c.releasedAt);
const keyOf = (c: CalloutCandidate) => (c.staffId ? `p${c.staffId}` : `s${c.stationCode}`);

export function CalloutBody({ detail, can }: BodyProps) {
  const t = useTranslations("RosterPlatform.requests.callout");
  const r = detail.request as RequestOf<"CALLOUT">;
  const p = r.payload;
  const now = useNow(1000);
  const suggestion = useCode("suggestionKind");
  const [closing, setClosing] = useState(false);
  const [outcome, setOutcome] = useState<CalloutOutcome>("RESOLVED");
  const [apply, setApply] = useState<RequestSuggestion | null>(null);
  const open = r.status === "PENDING";
  const name = nameFrom(detail.people);
  const { dateTime } = useStationTimes(r.stationCode);
  const elapsed = Math.floor(((p.closedAt ? Date.parse(p.closedAt) : now) - Date.parse(p.openedAt)) / 60000);
  const unresolved = p.callees.filter((c) => !done(c));
  return (
    <div className="space-y-4">
      {open && (
        <p className={cn("rounded-md border px-3 py-2 text-sm font-medium", elapsed > p.responseTargetMin ? "border-red-200 bg-red-50 text-red-800" : "border-blue-200 bg-blue-50 text-blue-900")}>
          {t("elapsed", { minutes: elapsed, target: p.responseTargetMin })}
        </p>
      )}
      <KeyValues
        items={[
          [t("aircraft"), [p.registration, p.aircraftTypeCode, p.airlineCode].filter(Boolean).join(" · ")],
          [t("bay"), p.bay ?? ""],
          [t("defect"), p.defectText ?? ""],
          [t("subject"), r.subjectStaffIds.map(name).join(", ")],
          [t("needs"), p.needs.map((n) => `${requirementText(n)} × ${n.count}`).join(", ")],
          [t("opened"), `${dateTime(p.openedAt)} · ${r.requestedBy?.shortName ?? ""}`],
          [t("outcome"), p.outcome ? t(`outcomes.${p.outcome}`) : ""],
        ]}
      />

      {p.callees.length > 0 && (
        <Section title={t("called")}>
          {p.callees.map((c, i) => <Callee key={`${c.staffId}-${i}`} callee={c} request={r} name={c.shortName ?? name(c.staffId)} canProgress={open && can("PROGRESS")} now={now} />)}
        </Section>
      )}

      {detail.suggestions.map((s) => (
        <div key={s.suggestionId} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span>{s.kind === "REPLACE_NEXT_SHIFT" ? t("replace", { name: String(s.params.name), tired: String(s.params.tired), shift: String(s.params.shiftCode), date: dateText(String(s.params.date)) }) : suggestion(s.kind)}</span>
          {can("APPLY_SUGGESTION") && <Button type="button" size="sm" onClick={() => setApply(s)}>{t("apply")}</Button>}
        </div>
      ))}

      {open && <Candidates request={r} canCall={can("CALL")} />}

      {can("CLOSE") && (
        <div className="flex justify-end">
          <Button type="button" size="md" variant="outline" color="destructive" onClick={() => setClosing(true)}>{t("close")}</Button>
        </div>
      )}
      {closing && (
        <ReasonDialog title={t("close")} context="EVENT_CLOSE" confirm={t("close")} ready={!unresolved.length} onClose={() => setClosing(false)} run={(reason) => api.closeRequest(r.requestId, { rowVersion: r.rowVersion, reason, outcome })} onDone={() => toast.success(t("closed"))}>
          {unresolved.length > 0 && <Notice tone="warn">{t("cannotClose", { names: unresolved.map((c) => c.shortName ?? name(c.staffId)).join(", ") })}</Notice>}
          <Field label={t("outcome")}>
            <select value={outcome} onChange={(e) => setOutcome(e.target.value as CalloutOutcome)} className={fieldClass}>
              {(["RESOLVED", "NO_STAFF_FOUND", "CANCELLED_BY_OPS"] as const).map((o) => <option key={o} value={o}>{t(`outcomes.${o}`)}</option>)}
            </select>
          </Field>
        </ReasonDialog>
      )}
      {apply && <CheckedDialog title={t("applyTitle")} dryKey={["apply", r.requestId, apply.suggestionId]} run={(b) => api.applySuggestion(r.requestId, apply.suggestionId, b)} confirm={t("apply")} done={t("applied")} onClose={() => setApply(null)} />}
    </div>
  );
}

// ── People who were called ─────────────────────────────────

function Callee({ callee: c, request: r, name, canProgress, now }: { callee: CalloutCallee; request: RequestOf<"CALLOUT">; name: string; canProgress: boolean; now: number }) {
  const t = useTranslations("RosterPlatform.requests.callout");
  const { time } = useStationTimes(r.stationCode);
  const showError = useRequestError();
  const progress = useRequestWrite((event: ProgressEvent) => api.saveProgress(r.requestId, { staffId: c.staffId, event }));
  const line = useRequestWrite(async () => {
    const { messages } = await api.renderMessage(r.requestId, [c.staffId]);
    return messages[0]?.text ?? "";
  });
  const notified = useRequestWrite((text: string) => api.recordManualDelivery(r.requestId, [c.staffId], text));
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);

  const waiting = !c.ackAt && !done(c);
  const left = c.escalation ? Math.floor((Date.parse(c.escalation.phoneDueAt) - now) / 1000) : 0;
  const late = waiting && !!c.escalation && left <= 0 && !c.escalation.phoneCalledAt;
  const steps: [ProgressEvent | "CALLED", string | undefined][] = [["CALLED", c.calledAt], ["ACKNOWLEDGED", c.ackAt], ["EN_ROUTE", c.enRouteAt], ["ARRIVED", c.arrivedAt]];
  const next: ProgressEvent[] = done(c) ? (c.arrivedAt && !c.releasedAt ? ["RELEASED"] : []) : [...(late || c.escalation ? (waiting ? (["PHONE_CALLED"] as const) : []) : []), ...(c.ackAt ? [] : (["ACKNOWLEDGED"] as const)), ...(c.enRouteAt ? [] : (["EN_ROUTE"] as const)), "ARRIVED", ...(c.ackAt ? [] : (["DECLINED"] as const)), "RELEASED"];

  const copy = () =>
    line.mutate(undefined, {
      onSuccess: async (msg) => {
        setText(msg);
        try {
          await navigator.clipboard.writeText(msg);
          setCopied(true);
          toast.success(t("copied"));
        } catch {
          // Copying is blocked: the message shows below so it can be copied by hand
          toast.error(t("copyFailed"));
        }
      },
      onError: showError,
    });

  return (
    <div className={cn("space-y-2 rounded-md border p-3 text-sm", late ? "border-red-300 bg-red-50" : "border-border")}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{name}</span>
        <Pill className="bg-slate-100 text-slate-700">{t(`tier.${c.sourceTier}`)}</Pill>
        {c.declinedAt && <Pill className="bg-red-100 text-red-800">{t("event.DECLINED")}</Pill>}
        {c.releasedAt && <Pill className="bg-slate-200 text-slate-800">{t("event.RELEASED")}</Pill>}
        {c.etaAt && !c.arrivedAt && <span className="text-xs text-muted-foreground">{t("eta", { time: time(c.etaAt) })}</span>}
        {waiting && c.escalation && !c.escalation.phoneCalledAt && (
          <span className={cn("ml-auto inline-flex items-center gap-1 text-xs font-semibold tabular-nums", late ? "text-red-700" : "text-amber-800")}>
            <Phone className="h-3 w-3" aria-hidden="true" />
            {late ? t("callNow") : t("callIn", { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` })}
          </span>
        )}
        {c.escalation?.phoneCalledAt && waiting && <span className="ml-auto text-xs text-muted-foreground">{t("phonedAt", { time: time(c.escalation.phoneCalledAt) })}</span>}
      </div>
      <ol className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {steps.map(([k, at]) => <li key={k} className={at ? "font-medium text-emerald-700" : "text-muted-foreground"}>{t(`event.${k}`)}{at && ` ${time(at)}`}</li>)}
      </ol>
      {canProgress && (
        <div className="flex flex-wrap gap-1.5">
          {next.map((e) => (
            <Button key={e} type="button" size="sm" variant={e === "ARRIVED" || (e === "PHONE_CALLED" && late) ? "default" : "outline"} color={e === "DECLINED" ? "destructive" : "primary"} disabled={progress.isPending} onClick={() => progress.mutate(e, { onSuccess: () => toast.success(t("recorded")), onError: showError })}>
              {t(`do.${e}`)}
            </Button>
          ))}
          {!done(c) && c.staffId > 0 && (
            <>
              <Button type="button" size="sm" variant="outline" color="secondary" disabled={line.isPending} onClick={copy}>{t("copyLine")}</Button>
              {text && <Button type="button" size="sm" variant="outline" color="secondary" disabled={notified.isPending} onClick={() => notified.mutate(text, { onSuccess: () => (setText(""), toast.success(t("recorded"))), onError: showError })}>{t("markNotified")}</Button>}
            </>
          )}
        </div>
      )}
      {text && !copied && <textarea readOnly value={text} rows={3} aria-label={t("copyLine")} className={cn(fieldClass, "h-auto py-2")} onFocus={(e) => e.target.select()} />}
    </div>
  );
}

// ── People who can be called ───────────────────────────────

function Candidates({ request: r, canCall }: { request: RequestOf<"CALLOUT">; canCall: boolean }) {
  const t = useTranslations("RosterPlatform.requests.callout");
  const note = useCode("tierNote");
  const ruleText = useRuleText();
  const q = useCalloutCandidates(r.requestId, true);
  const [picked, setPicked] = useState<string[]>([]);
  const [calling, setCalling] = useState(false);
  const [skip, setSkip] = useState("");
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} rows={4} />;
  const { tiers, items } = q.data;
  const chosen = items.filter((i) => picked.includes(keyOf(i)));
  const top = Math.max(0, ...chosen.map((c) => c.sourceTier));
  // People closer by are free: the server wants to know why they were skipped
  const skipped = items.some((i) => i.sourceTier < top && i.outcome !== "BLOCK" && !chosen.includes(i));
  return (
    <Section title={t("find")}>
      {tiers.map((tier) => (
        <div key={tier.sourceTier} className="space-y-1">
          <p className="text-xs font-semibold">
            {tier.sourceTier}. {t(`tier.${tier.sourceTier}`)} {!tier.found && <span className="font-normal text-muted-foreground">· {tier.note ? note(tier.note.code) : t("noneFound")}</span>}
          </p>
          {items.filter((i) => i.sourceTier === tier.sourceTier).map((c) => {
            const k = keyOf(c);
            const blocked = c.outcome === "BLOCK";
            const problem = c.checkResult?.items.find((i) => i.severity !== "INFO");
            return (
              <label key={k} className={cn("flex items-start gap-2 rounded-md border p-2 text-sm", picked.includes(k) ? "border-primary bg-primary/5" : "border-border", blocked && "opacity-60")}>
                {canCall && <input type="checkbox" className="mt-1 accent-primary" disabled={blocked} checked={picked.includes(k)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, k] : p.filter((x) => x !== k)))} />}
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{c.shortName ?? t("stationPeople", { station: c.stationCode ?? "", count: c.count ?? 0 })}</span>
                  <span className="text-xs text-muted-foreground"> · {[c.role, t(`action.${c.action}`), c.restSinceLastDutyMin ? t("rest", { hours: hours(c.restSinceLastDutyMin) }) : null].filter(Boolean).join(" · ")}</span>
                  {problem && <span className="block text-xs text-amber-800">{ruleText(problem.ruleCode, problem.params)}</span>}
                </span>
                {c.outcome && <OutcomePill outcome={c.outcome} />}
              </label>
            );
          })}
        </div>
      ))}
      {canCall && <Button type="button" size="md" color="destructive" disabled={!chosen.length} onClick={() => setCalling(true)}>{t("call", { count: chosen.length })}</Button>}
      {calling && chosen.length > 0 && (
        <CheckedDialog
          title={t("callTitle", { names: chosen.map((c) => c.shortName ?? c.stationCode).join(", ") })}
          description={t("callHint")}
          dryKey={["call", r.requestId, picked]}
          run={(b) => api.callPeople(r.requestId, { ...b, rowVersion: r.rowVersion, skipTierReason: skipped ? skip.trim() : null, callees: chosen.map((c) => (c.staffId ? { staffId: c.staffId, action: c.action } : { stationCode: c.stationCode, role: c.role, action: c.action })) })}
          confirm={t("callNowButton")}
          done={t("callDone")}
          ready={!skipped || !!skip.trim()}
          onClose={() => setCalling(false)}
          onDone={() => {
            setPicked([]);
            setSkip("");
          }}
        >
          {skipped && (
            <Field label={t("skipReason")} required>
              <input value={skip} onChange={(e) => setSkip(e.target.value)} className={fieldClass} />
            </Field>
          )}
        </CheckedDialog>
      )}
    </Section>
  );
}
