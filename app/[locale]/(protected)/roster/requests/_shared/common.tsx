"use client";

/** Small pieces shared by the Requests & events screen and its dialogs (My Work uses some of them too). */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CheckResultPanel, useRosterContext } from "@/components/roster";
import { RosterApiError } from "@/lib/api/roster-platform/common/client";
import type { CheckOutcome, CheckResult, Reason } from "@/lib/api/roster-platform/common/types";
import { requestKeys, useRequestWrite } from "@/lib/api/roster-platform/requests/hooks";
import type { BeforeAfter, CheckedBody, CodeText, Person, Requirement, RequestStatus, RequestType } from "@/lib/api/roster-platform/requests/types";
import { useGrid } from "@/lib/api/roster-platform/schedule/hooks";
import { DEFAULT_TIMEZONE, formatStationDateTime, formatStationTime } from "@/lib/roster/time";
import { dayMonth, dowLabel } from "@/lib/roster/schedule/grid";
import { CancelButton, Modal, ShiftChip, useDryRun } from "../../schedule/_shared/common";
import { Checking, EMPTY_REASON, QueryState, ReasonPicker, cleanReason, useGuardedSave, useReasonValid } from "../../flights/_shared/AssignBits";

export const REQUEST_TYPES: RequestType[] = ["LEAVE", "SWAP", "OPEN_SHIFT", "OT", "CALLOUT", "SCHEDULE_CHANGE"];

// ── Errors ─────────────────────────────────────────────────

const KNOWN = ["VERSION_CONFLICT", "INVALID_STATE", "REQUEST_EXPIRED", "OPEN_SHIFT_ALREADY_FILLED", "ROSTER_NOT_PUBLISHED", "NOT_OFFERED", "OUTSIDE_DUTY_WINDOW", "SELF_APPROVAL_NOT_ALLOWED", "RULE_BLOCKED", "OVERRIDE_REASON_REQUIRED", "READ_ONLY_SOURCE", "FROZEN_PERIOD", "FORBIDDEN", "UPSTREAM_UNAVAILABLE", "NETWORK_ERROR"];
/** The screen shows old data after these, so reload it */
const RELOAD = ["VERSION_CONFLICT", "INVALID_STATE", "REQUEST_EXPIRED", "OPEN_SHIFT_ALREADY_FILLED", "RULE_BLOCKED"];

export function useRequestError() {
  const t = useTranslations("RosterPlatform.requests.errors");
  const qc = useQueryClient();
  return useCallback(
    (err: unknown) => {
      const code = err instanceof RosterApiError ? err.errorCode : "";
      if (RELOAD.includes(code)) {
        void qc.invalidateQueries({ queryKey: requestKeys.all });
        void qc.invalidateQueries({ queryKey: ["roster", "dry-run"] });
      }
      toast.error(KNOWN.includes(code) ? t(code) : err instanceof Error && err.message ? err.message : t("generic"));
    },
    [qc, t],
  );
}

// ── Text ───────────────────────────────────────────────────

/** "CODE + params" from the server as a sentence */
export function useCodeText(ns: "title" | "subtitle") {
  const t = useTranslations(`RosterPlatform.requests.${ns}`);
  return (c: CodeText | null | undefined) => (!c ? "" : t.has(c.code) ? t(c.code, c.params) : c.code);
}
/** Server code with a fallback to the code itself */
export function useCode(ns: string) {
  const t = useTranslations(`RosterPlatform.requests.${ns}`);
  return (code: string) => (t.has(code) ? t(code) : code);
}
export const requirementText = (q: Requirement) => [q.role, q.aircraftTypeCode].filter(Boolean).join(" ");
export const dateText = (from: string, to = from) => (from === to ? `${dowLabel(from)} ${dayMonth(from)}` : `${dayMonth(from)} – ${dayMonth(to)}`);

/** Times at the request's own station, which can differ from the one picked in the header */
export function useStationTimes(stationCode: string) {
  const { stations, timeDisplay } = useRosterContext();
  const tz = stations.find((s) => s.code === stationCode)?.timezone ?? DEFAULT_TIMEZONE;
  return {
    tz,
    dateTime: (v?: string | null) => formatStationDateTime(v, tz, timeDisplay, "DD MMM HH:mm"),
    time: (v?: string | null) => formatStationTime(v, tz, timeDisplay),
  };
}

export function useNow(everyMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

// ── Badges ─────────────────────────────────────────────────

const TYPE: Record<RequestType, string> = {
  LEAVE: "bg-teal-100 text-teal-800",
  SWAP: "bg-blue-100 text-blue-800",
  OPEN_SHIFT: "bg-violet-100 text-violet-800",
  OT: "bg-amber-100 text-amber-900",
  CALLOUT: "bg-red-100 text-red-800",
  SCHEDULE_CHANGE: "bg-slate-200 text-slate-800",
};
export function Pill({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", className)}>{children}</span>;
}
export function TypeBadge({ type }: { type: RequestType }) {
  const t = useTranslations("RosterPlatform.requests.type");
  return <Pill className={cn("rounded", TYPE[type])}>{t(type)}</Pill>;
}
const STATUS: Partial<Record<RequestStatus, string>> = { PENDING: "bg-amber-100 text-amber-900", APPROVED: "bg-emerald-100 text-emerald-800", AUTO_APPROVED: "bg-emerald-100 text-emerald-800", COMPLETED: "bg-emerald-100 text-emerald-800", REJECTED: "bg-red-100 text-red-800" };
/** While a request is open its stage says more than "Pending" */
export function RequestStatusPill({ status, stage, type }: { status: RequestStatus; stage: string; type: RequestType }) {
  const stageText = useCode(`stage.${type}`);
  const statusText = useCode("status");
  return <Pill className={STATUS[status] ?? "bg-slate-100 text-slate-700"}>{status === "PENDING" ? stageText(stage) : statusText(status)}</Pill>;
}
const OUTCOME: Record<CheckOutcome, string> = { PASS: "bg-emerald-100 text-emerald-800", WARN: "bg-amber-100 text-amber-900", APPROVAL_REQUIRED: "bg-purple-100 text-purple-800", BLOCK: "bg-red-100 text-red-800" };
export function OutcomePill({ outcome }: { outcome: CheckOutcome }) {
  const t = useTranslations("RosterPlatform.requests.outcome");
  return <Pill className={OUTCOME[outcome]}>{t(outcome)}</Pill>;
}

// ── Layout ─────────────────────────────────────────────────

export function KeyValues({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
      {items
        .filter(([, v]) => v !== undefined && v !== null && v !== "")
        .map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
    </dl>
  );
}

export function Section({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** People by day, before and after; only changed cells show two shifts */
export function BeforeAfterGrid({ rows, name }: { rows: BeforeAfter[]; name: (staffId: number) => string }) {
  const t = useTranslations("RosterPlatform.requests.grid");
  const dates = Array.from(new Set(rows.map((r) => r.date))).sort();
  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">{t("person")}</th>
            {dates.map((d) => (
              <th key={d} className="px-3 py-2 font-medium">
                {dateText(d)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from(new Set(rows.map((r) => r.staffId))).map((id) => (
            <tr key={id} className="border-t border-border">
              <td className="whitespace-nowrap px-3 py-2 font-medium">{name(id)}</td>
              {dates.map((d) => {
                const c = rows.find((r) => r.staffId === id && r.date === d);
                return (
                  <td key={d} className="px-3 py-2">
                    {c && (
                      <span className="inline-flex items-center gap-1" aria-label={t("change", { before: c.before, after: c.after })}>
                        <ShiftChip code={c.before} />
                        {c.after !== c.before && (
                          <>
                            <span aria-hidden="true">→</span>
                            <ShiftChip code={c.after} className="ring-2 ring-primary/40" />
                          </>
                        )}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const nameFrom = (people: Person[]) => (id: number) => people.find((p) => p.staffId === id)?.shortName ?? `#${id}`;

/** Everyone at a station on a date, for pickers */
export function usePeople(stationCode: string, date: string) {
  const q = useGrid({ stationCode, from: date, to: date, groupBy: "PERSON", filters: {}, include: { checkItems: false, coverage: false, hours: false } }, !!date);
  const people = (q.data?.groups ?? []).flatMap((g) => g.rows).map((r) => ({ staffId: r.staff.staffId, shortName: r.staff.shortName, label: `${r.staff.shortName} · ${r.staff.employeeNo} · ${r.staff.position}`, shiftCode: r.cells.find((c) => c.date === date)?.shiftCode ?? null }));
  return { people, grid: q.data, isLoading: q.isLoading };
}

// ── Dialogs ────────────────────────────────────────────────

/** Asks for a reason, then runs the action */
export function ReasonDialog({ title, description, context, confirm, danger, onClose, run, onDone, children, ready = true }: {
  title: string; description?: ReactNode; context: string; confirm: string; danger?: boolean; onClose: () => void; run: (reason: Reason) => Promise<unknown>; onDone?: () => void; children?: ReactNode; ready?: boolean;
}) {
  const [reason, setReason] = useState<Reason>(EMPTY_REASON);
  const valid = useReasonValid(context, reason);
  const showError = useRequestError();
  const write = useRequestWrite(run);
  return (
    <Modal
      title={title}
      description={description}
      onClose={onClose}
      footer={
        <>
          <CancelButton onClick={onClose} />
          <Button type="button" size="md" color={danger ? "destructive" : "primary"} disabled={!valid || !ready || write.isPending} onClick={() => write.mutate(cleanReason(reason), { onSuccess: () => (onClose(), onDone?.()), onError: showError })}>
            {confirm}
          </Button>
        </>
      }
    >
      {children}
      <ReasonPicker context={context} value={reason} onChange={setReason} />
    </Modal>
  );
}

/** dryRun → show the check → reasons for warnings → save. Every approval, assignment and call goes through this. */
export function CheckedDialog<R extends { checkResult: CheckResult }>({ title, description, dryKey, run, confirm, reasonContext, onClose, onDone, done, children, ready = true }: {
  title: string; description?: ReactNode; dryKey: unknown; run: (body: CheckedBody) => Promise<R>; confirm: string; /** Set when the action needs a reason */ reasonContext?: string; onClose: () => void; onDone?: (r: R) => void; done: string; children?: ReactNode; ready?: boolean;
}) {
  const t = useTranslations("RosterPlatform.requests");
  const [reason, setReason] = useState<Reason>(EMPTY_REASON);
  const valid = useReasonValid(reasonContext ?? "DEFAULT", reason, !!reasonContext);
  const showError = useRequestError();
  const dry = useDryRun(dryKey, () => run({ dryRun: true }));
  const write = useRequestWrite(run);
  const guard = useGuardedSave(
    dry.data?.checkResult,
    (overrideReasons) =>
      write.mutate(
        { dryRun: false, overrideReasons, ...(reasonContext ? { reason: cleanReason(reason) } : {}) },
        {
          onSuccess: (r) => {
            toast.success(done);
            onClose();
            onDone?.(r);
          },
          onError: showError,
        },
      ),
    write.isPending,
  );
  return (
    <>
      <Modal
        title={title}
        description={description}
        onClose={onClose}
        footer={
          <>
            <CancelButton onClick={onClose} />
            <Button type="button" size="md" disabled={!dry.data || dry.isFetching || guard.action === "CANNOT_SAVE" || (!!reasonContext && !valid) || !ready || write.isPending} onClick={guard.start}>
              {guard.action === "SEND_FOR_APPROVAL" ? t("sendForApproval") : confirm}
            </Button>
          </>
        }
      >
        {children}
        {dry.isError ? <DryRunError error={dry.error} onRetry={() => void dry.refetch()} /> : dry.data ? <CheckResultPanel result={dry.data.checkResult} /> : <Checking />}
        {reasonContext && <ReasonPicker context={reasonContext} value={reason} onChange={setReason} />}
      </Modal>
      {guard.dialog}
    </>
  );
}

export function DryRunError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = useTranslations("RosterPlatform.requests.errors");
  const code = error instanceof RosterApiError ? error.errorCode : "";
  return KNOWN.includes(code) ? <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{t(code)}</p> : <QueryState isError onRetry={onRetry} />;
}
