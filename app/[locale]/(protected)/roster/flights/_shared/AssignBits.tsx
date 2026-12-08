"use client";

/**
 * Pieces shared by the dialogs that change people on flights: reason picker, gate checks,
 * candidate picker, impact list, and the "check → reasons → save" flow.
 * The server decides every outcome; these only show it.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Check, CheckCircle2, ChevronDown, ChevronRight, Info, Loader2, RotateCcw, ShieldAlert, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { OverrideReasonDialog, useRosterContext } from "@/components/roster";
import { RosterApiError } from "@/lib/api/roster-platform/common/client";
import type { CheckOutcome, CheckResult, OverrideReason, Reason } from "@/lib/api/roster-platform/common/types";
import { useReasonCodes } from "@/lib/api/roster-platform/lookups/hooks";
import { flightKeys, useFlightDetail, useSegmentCandidates, useUrgentCandidates } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { AssignmentRole, CandidateCheck, Impact, ImpactEffect } from "@/lib/api/roster-platform/flight-roster/types";
import { checkAction, itemsNeedingReason } from "@/lib/roster/checkResult";
import { formatStationTime } from "@/lib/roster/time";
import { flightLabel } from "@/lib/roster/flight-roster/timeline";

export const fieldClass =
  "h-9 w-full rounded-md border border-border bg-card px-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20";

// ── Errors ─────────────────────────────────────────────────

const KNOWN_ERRORS = ["VERSION_CONFLICT", "FORBIDDEN", "OUTSIDE_DUTY_WINDOW", "RULE_BLOCKED", "OVERRIDE_REASON_REQUIRED", "EXPIRED", "UPSTREAM_UNAVAILABLE"];

/** Toasts an API error; a version conflict also reloads the flight data */
export function useApiErrorToast() {
  const t = useTranslations("RosterPlatform.flights.errors");
  const qc = useQueryClient();
  return useCallback(
    (err: unknown) => {
      const code = err instanceof RosterApiError ? err.errorCode : "";
      if (code === "VERSION_CONFLICT" || code === "EXPIRED") void qc.invalidateQueries({ queryKey: flightKeys.all });
      toast.error(KNOWN_ERRORS.includes(code) ? t(code) : err instanceof Error && err.message ? err.message : t("generic"));
    },
    [qc, t],
  );
}

export const checkFromError = (err: unknown): CheckResult | null => (err instanceof RosterApiError ? err.checkResult : null);

/** Loading skeleton / error with retry, for a view or a dialog body */
export function QueryState({ isError, onRetry, rows = 5 }: { isError: boolean; onRetry: () => void; rows?: number }) {
  const t = useTranslations("RosterPlatform");
  if (isError) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
        {t("loadError")}
        <Button type="button" size="sm" variant="outline" color="destructive" onClick={onRetry}>
          {t("flights.retry")}
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-2" role="status" aria-label={t("loading")}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-10 animate-pulse rounded-md bg-muted" />
      ))}
    </div>
  );
}

export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-12 text-center text-sm text-muted-foreground">
      {children}
      {action}
    </div>
  );
}

// ── Reason ─────────────────────────────────────────────────

export const EMPTY_REASON: Reason = { code: "", text: "" };

/** Reason in the form the API expects (no blank text) */
export const cleanReason = (r: Reason): Reason => ({ code: r.code, text: r.text?.trim() || undefined });

export function useReasonValid(context: string, value: Reason, enabled = true) {
  const { data: codes = [] } = useReasonCodes(context, enabled);
  const code = codes.find((c) => c.code === value.code);
  return !!code && (!code.requiresText || !!value.text?.trim());
}

export function ReasonPicker({
  context,
  value,
  onChange,
  optional = false,
}: {
  /** Context for /roster/lookups/reason-codes */
  context: string;
  value: Reason;
  onChange: (r: Reason) => void;
  optional?: boolean;
}) {
  const t = useTranslations("RosterPlatform.flights.assign");
  const { data: codes = [] } = useReasonCodes(context);
  const needsText = codes.find((c) => c.code === value.code)?.requiresText;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="space-y-1 text-sm">
        <span className="font-medium">
          {t("reason")} {!optional && <span className="text-red-600">*</span>}
        </span>
        <select value={value.code} onChange={(e) => onChange({ ...value, code: e.target.value })} className={fieldClass}>
          <option value="">{optional ? t("noReason") : t("chooseReason")}</option>
          {codes.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label || c.code}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1 text-sm">
        <span className="font-medium">
          {t("note")} {needsText && <span className="text-red-600">*</span>}
        </span>
        <input value={value.text ?? ""} onChange={(e) => onChange({ ...value, text: e.target.value })} className={fieldClass} />
      </label>
    </div>
  );
}

// ── Check → reasons → save ─────────────────────────────────

/**
 * Saves straight away, or first asks a reason for every warning the server lets through.
 * Render `dialog`; call `start` from the confirm button.
 */
export function useGuardedSave(check: CheckResult | null | undefined, save: (reasons: OverrideReason[]) => void, isSaving: boolean) {
  const [open, setOpen] = useState(false);
  const action = checkAction(check);
  const start = () => (itemsNeedingReason(check).length ? setOpen(true) : save([]));
  const dialog = (
    <OverrideReasonDialog
      open={open}
      onOpenChange={setOpen}
      result={check ?? null}
      isSubmitting={isSaving}
      onConfirm={(reasons) => {
        setOpen(false);
        save(reasons);
      }}
    />
  );
  return { action, start, dialog };
}

// ── Gate checks ────────────────────────────────────────────

const GATE_ICON: Record<CheckOutcome, { icon: typeof Check; cls: string }> = {
  PASS: { icon: Check, cls: "bg-emerald-50 text-emerald-700" },
  WARN: { icon: AlertTriangle, cls: "bg-amber-50 text-amber-800" },
  APPROVAL_REQUIRED: { icon: ShieldAlert, cls: "bg-purple-50 text-purple-800" },
  BLOCK: { icon: X, cls: "bg-red-50 text-red-700" },
};

/** Screen order: position, on shift, overlap, then organisation, customer, person, rest (screens/01 §0.2) */
const GATE_ORDER = [0, 1, 2, 3, 5, 4, 6, 7, 8];

export function GateChecks({ gates }: { gates: CandidateCheck["gateSummary"] }) {
  const t = useTranslations("RosterPlatform.flights.gate");
  const sorted = [...gates].sort((a, b) => GATE_ORDER.indexOf(a.gate) - GATE_ORDER.indexOf(b.gate));
  return (
    <span className="flex flex-wrap gap-1">
      {sorted.map((g) => {
        const { icon: Icon, cls } = GATE_ICON[g.outcome];
        return (
          <span key={g.gate} className={cn("inline-flex items-center gap-0.5 rounded px-1.5 py-px text-[10px] font-medium", cls)} title={t(`outcome.${g.outcome}`)}>
            <Icon className="h-2.5 w-2.5" aria-hidden="true" />
            {t(`name.${g.gate}`)}
          </span>
        );
      })}
    </span>
  );
}

/** First rule that stops a person, as a sentence (falls back to the code) */
export function useRuleText() {
  const t = useTranslations("RosterPlatform.rules");
  return (ruleCode: string, params?: Record<string, unknown>) => {
    if (!t.has(ruleCode)) return ruleCode;
    // A missing param makes next-intl return the key path, so use the plain code then
    const text = t(ruleCode, (params ?? {}) as Record<string, string | number>);
    return text.startsWith("RosterPlatform.") ? ruleCode : text;
  };
}

// ── Candidates ─────────────────────────────────────────────

function CandidateRow({
  candidate,
  name,
  checked,
  onSelect,
}: {
  candidate: CandidateCheck;
  name: string;
  checked: boolean;
  onSelect?: () => void;
}) {
  const t = useTranslations("RosterPlatform.flights");
  const ruleText = useRuleText();
  const { timezone, timeDisplay } = useRosterContext();
  const time = (v?: string) => formatStationTime(v, timezone, timeDisplay);
  const c = candidate;
  const firstProblem = c.checkResult.items.find((i) => i.severity === "BLOCK") ?? c.checkResult.items.find((i) => i.severity !== "INFO");
  const facts = [
    c.shiftCode ? t("candidate.shift", { code: c.shiftCode }) : null,
    c.availableFrom && c.availableTo ? t("candidate.free", { from: time(c.availableFrom), to: time(c.availableTo) }) : null,
    c.nextAssignment ? t("candidate.next", { flight: c.nextAssignment.label, time: time(c.nextAssignment.startAt) }) : null,
  ].filter(Boolean);
  return (
    <label
      className={cn(
        "flex gap-2 rounded-md border p-2.5 text-sm",
        onSelect ? "cursor-pointer hover:bg-muted/50" : "opacity-75",
        checked ? "border-primary bg-primary/5" : "border-border",
      )}
    >
      {onSelect && <input type="radio" name={name} checked={checked} onChange={onSelect} className="mt-1 accent-primary" />}
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex flex-wrap items-center gap-x-2">
          <span className="font-semibold">{c.staff.shortName}</span>
          <span className="text-xs text-muted-foreground">{facts.join(" · ")}</span>
          {c.recommended && <span className="rounded bg-blue-100 px-1.5 text-[10px] font-semibold text-blue-800">{t("candidate.recommended")}</span>}
          {c.checkResult.outcome === "APPROVAL_REQUIRED" && (
            <span className="rounded bg-purple-100 px-1.5 text-[10px] font-semibold text-purple-800">{t("candidate.needsApproval")}</span>
          )}
        </span>
        <GateChecks gates={c.gateSummary} />
        {firstProblem && <span className="block text-xs text-muted-foreground">{ruleText(firstProblem.ruleCode, firstProblem.params)}</span>}
      </span>
    </label>
  );
}

/** Ranked people for a slot; people who fail are folded away with the reason, urgent sources on request */
export function CandidatePicker({
  segmentId,
  role,
  replacingAssignmentId,
  selected,
  onSelect,
  initialStaffId,
}: {
  segmentId: number;
  role: AssignmentRole;
  replacingAssignmentId?: number;
  selected: CandidateCheck | null;
  onSelect: (c: CandidateCheck) => void;
  /** Picks this person once the list arrives */
  initialStaffId?: number | null;
}) {
  const t = useTranslations("RosterPlatform.flights.candidate");
  const [showFailed, setShowFailed] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const query = useSegmentCandidates(segmentId, { role, replacingAssignmentId, includeIneligible: true });
  const urgentQuery = useUrgentCandidates(segmentId, { role }, { enabled: urgent });
  const data = query.data;

  useEffect(() => {
    if (!data || selected || !initialStaffId) return;
    const found = [...data.eligible, ...(data.csAsMechFallback?.staff ?? [])].find((c) => c.staff.staffId === initialStaffId);
    if (found) onSelect(found);
    // Only when the list first arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  if (!data) return <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={3} />;
  const same = (c: CandidateCheck) => selected?.staff.staffId === c.staff.staffId && selected.role === c.role;
  const list = (people: CandidateCheck[], canPick = true) =>
    people.map((c) => (
      <CandidateRow
        key={`${c.staff.staffId}-${c.role}-${c.source}`}
        name={`candidate-${segmentId}`}
        candidate={c}
        checked={same(c)}
        onSelect={canPick && c.eligible ? () => onSelect(c) : undefined}
      />
    ));
  // A reassignment keeps the slot's role, so the fallback only applies to an open Mech slot
  const fallback = replacingAssignmentId ? null : data.csAsMechFallback;

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">
        {t("heading", { count: data.counts.eligible })}
        {data.counts.eligibleWithOverlapWarn > 0 && (
          <span className="ml-1 font-normal text-muted-foreground">{t("withOverlap", { count: data.counts.eligibleWithOverlapWarn })}</span>
        )}
      </p>
      {data.noEligible && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{t("none")}</p>}
      <div className="max-h-64 space-y-1.5 overflow-y-auto">{list(data.eligible)}</div>
      {fallback && fallback.staff.length > 0 && (
        <div className="space-y-1.5 rounded-md border border-amber-200 bg-amber-50/50 p-2">
          <p className="text-xs font-medium text-amber-900">
            {t("fallback", { count: fallback.available })} {fallback.csStillEnoughForCrs ? t("fallbackCsOk") : t("fallbackCsShort")}
          </p>
          <div className="max-h-48 space-y-1.5 overflow-y-auto">{list(fallback.staff)}</div>
        </div>
      )}
      {data.ineligible.length > 0 && (
        <div>
          <button type="button" aria-expanded={showFailed} onClick={() => setShowFailed((v) => !v)} className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
            {showFailed ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            {t("failed", { count: data.ineligible.length })}
          </button>
          {showFailed && <div className="mt-1.5 max-h-48 space-y-1.5 overflow-y-auto">{list(data.ineligible, false)}</div>}
        </div>
      )}
      {!urgent ? (
        <button type="button" onClick={() => setUrgent(true)} className="text-xs font-medium text-primary hover:underline">
          {t("urgent")}
        </button>
      ) : urgentQuery.data ? (
        <div className="space-y-2 rounded-md border border-border p-2">
          <p className="text-xs text-muted-foreground">{t("responseTarget", { minutes: urgentQuery.data.responseTargetMinutes })}</p>
          {urgentQuery.data.tiers.map((tier) => (
            <div key={tier.source} className="space-y-1.5">
              <p className="text-xs font-semibold">{t(`source.${tier.source}`)}</p>
              {tier.candidates.length ? list(tier.candidates) : <p className="text-xs text-muted-foreground">{t("tierEmpty")}</p>}
            </div>
          ))}
        </div>
      ) : (
        <QueryState isError={urgentQuery.isError} onRetry={() => void urgentQuery.refetch()} rows={2} />
      )}
    </div>
  );
}

// ── Impacts ────────────────────────────────────────────────

const IMPACT_STYLE: Record<ImpactEffect, { icon: typeof Check; cls: string }> = {
  STILL_OK: { icon: CheckCircle2, cls: "text-emerald-700" },
  RELEASED: { icon: RotateCcw, cls: "text-blue-700" },
  NEW_CONFLICT: { icon: AlertTriangle, cls: "text-amber-700" },
  FLIGHT_BECOMES_SHORT: { icon: X, cls: "text-red-700" },
  NEXT_SHIFT_REST_SHORT: { icon: AlertTriangle, cls: "text-amber-700" },
  HANDOVER_REQUIRED: { icon: Info, cls: "text-blue-700" },
};

/** Flight number from an id (impacts only carry ids) */
export function FlightName({ flightId }: { flightId: number }) {
  const { data } = useFlightDetail(flightId);
  return <>{data ? flightLabel(data.row.flight) : "…"}</>;
}

export function ImpactList({ impacts, staffName }: { impacts: Impact[]; staffName: (staffId: number) => string }) {
  const t = useTranslations("RosterPlatform.flights.impact");
  if (!impacts.length) return null;
  return (
    <div className="space-y-1">
      <p className="text-sm font-semibold">{t("title")}</p>
      <ul className="space-y-1">
        {impacts.map((i, idx) => {
          const { icon: Icon, cls } = IMPACT_STYLE[i.effect];
          return (
            <li key={idx} className={cn("flex items-start gap-1.5 text-sm", cls)}>
              <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <span className="font-medium">{staffName(i.staffId)}</span> · {t(`effect.${i.effect}`)}
                {i.flightId && (
                  <>
                    {" · "}
                    <FlightName flightId={i.flightId} />
                  </>
                )}
                {typeof i.params?.minutes === "number" && ` · ${t("minutes", { minutes: i.params.minutes })}`}
                {i.suggestion && (
                  <span className="block text-xs text-muted-foreground">
                    {t("suggestion")} <FlightName flightId={i.suggestion.flightId} />
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Checking() {
  const t = useTranslations("RosterPlatform.flights.assign");
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      {t("checking")}
    </p>
  );
}

// ── Cards ──────────────────────────────────────────────────

export function StatCard({
  label,
  value,
  children,
  tone,
  onClick,
}: {
  label: ReactNode;
  value: ReactNode;
  children?: ReactNode;
  tone?: "bad" | "warn";
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      {...(onClick ? { type: "button" as const, onClick } : {})}
      className={cn("flex flex-col items-start justify-start rounded-lg border border-border bg-card p-3 text-left", onClick && "hover:bg-muted/50 focus:outline-none focus:ring-2 focus:ring-primary/30")}
    >
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={cn("text-2xl font-bold tabular-nums", tone === "bad" && "text-red-700", tone === "warn" && "text-orange-700")}>{value}</div>
      {children && <div className="mt-1 text-xs text-muted-foreground">{children}</div>}
    </Tag>
  );
}
