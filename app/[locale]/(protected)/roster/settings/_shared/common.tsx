"use client";

/** Small pieces shared by the settings pages. */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useRosterAccess, useRosterContext } from "@/components/roster";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { RosterApiError } from "@/lib/api/roster-platform/common/client";
import type { Reason } from "@/lib/api/roster-platform/common/types";
import { settingsKeys, useSettingsWrite } from "@/lib/api/roster-platform/settings/hooks";
import type { LooserThanSource, SetupCheckItem } from "@/lib/api/roster-platform/settings/types";
import { dayMonth } from "@/lib/roster/schedule/grid";
import { formatStationDateTime } from "@/lib/roster/time";
import { Check, TriangleAlert, X } from "lucide-react";
import { EMPTY_REASON, ReasonPicker, cleanReason, useReasonValid } from "../../flights/_shared/AssignBits";
import { CancelButton, Modal } from "../../schedule/_shared/common";

// ── Errors and saving ──────────────────────────────────────

const KNOWN = ["VALIDATION_FAILED", "VERSION_CONFLICT", "INVALID_STATE", "FORBIDDEN", "SELF_APPROVAL_NOT_ALLOWED", "RULE_OWNER_ONLY", "READ_ONLY_SOURCE", "IN_USE", "RULE_BLOCKED", "OVERRIDE_REASON_REQUIRED", "RATE_LIMITED", "CHANNEL_NOT_AVAILABLE", "STATION_SETUP_INCOMPLETE", "STEP_INCOMPLETE", "UPSTREAM_UNAVAILABLE", "NETWORK_ERROR"];

export function useErrorText() {
  const t = useTranslations("RosterPlatform.settings.errors");
  return useCallback(
    (err: unknown) => {
      const code = err instanceof RosterApiError ? err.errorCode : "";
      if (code === "RULE_LOOSER_THAN_SOURCE") {
        const d = (err as RosterApiError).data as LooserThanSource | null;
        return t("RULE_LOOSER_THAN_SOURCE", { ref: d?.strictestRef ?? "", value: d?.strictestValue ?? "" });
      }
      return KNOWN.includes(code) ? t(code) : err instanceof Error && err.message ? err.message : t("generic");
    },
    [t],
  );
}

/** Saves, shows a toast, then runs `onOk` */
export function useSave<V, R>(fn: (vars: V) => Promise<R>, doneText?: string) {
  const t = useTranslations("RosterPlatform.settings");
  const errorText = useErrorText();
  const qc = useQueryClient();
  const write = useSettingsWrite(fn);
  return {
    pending: write.isPending,
    save: (vars: V, onOk?: (r: R) => void) =>
      write.mutate(vars, {
        onSuccess: (r) => {
          toast.success(doneText ?? t("saved"));
          onOk?.(r);
        },
        onError: (err) => {
          if (err instanceof RosterApiError && ["VERSION_CONFLICT", "INVALID_STATE"].includes(err.errorCode)) void qc.invalidateQueries({ queryKey: settingsKeys.all });
          toast.error(errorText(err));
        },
      }),
  };
}

/** Menu permission AND role × station permission, for buttons */
export function useSettingsPerm(stationCode?: string | null) {
  const menu = useMenuPermission(MENU.ROSTER_SETTINGS);
  const access = useRosterAccess(stationCode);
  return {
    create: (code: string) => menu.canCreate && access.can(code),
    edit: (code: string) => menu.canEdit && access.can(code),
    remove: (code: string) => menu.canDelete && access.can(code),
    menu,
  };
}

/** Asks before the browser leaves a page with unsaved changes */
export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [dirty]);
}

// ── Text ───────────────────────────────────────────────────

/** Server code as text, or the code itself when there is no text for it */
export function useCodeLabel(ns: string) {
  const t = useTranslations(`RosterPlatform.settings.${ns}`);
  return (code: string, params?: Record<string, unknown>) => (t.has(code) ? t(code, params as Record<string, string | number>) : code);
}
export const fullDay = (d: string | null | undefined) => (d ? `${dayMonth(d)} ${d.slice(0, 4)}` : "");
export function useDateTime() {
  const { timezone, timeDisplay } = useRosterContext();
  return (utc: string | null | undefined, format = "DD MMM HH:mm") => formatStationDateTime(utc, timezone, timeDisplay, format);
}

// ── Layout ─────────────────────────────────────────────────

const TONE = { grey: "bg-slate-100 text-slate-700", green: "bg-emerald-100 text-emerald-800", amber: "bg-amber-100 text-amber-900", red: "bg-red-100 text-red-800", blue: "bg-blue-100 text-blue-800", violet: "bg-violet-100 text-violet-800" };
export type Tone = keyof typeof TONE;
export function Tag({ tone = "grey", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return <span title={title} className={cn("inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", TONE[tone])}>{children}</span>;
}

export function DataTable({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full text-sm [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_tbody_tr]:border-t [&_tbody_tr]:border-border">
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
          <tr>{head.map((h, i) => <th key={i} className="whitespace-nowrap px-3 py-2 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** Label on the left, value or input on the right */
export function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <label className="grid grid-cols-[minmax(0,1fr)_minmax(0,11rem)] items-center gap-3 border-b border-border py-1.5 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{children}</span>
    </label>
  );
}

export function NumberInput({ value, onChange, min = 0, max, disabled, className, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; disabled?: boolean; className?: string; label?: string }) {
  return <input type="number" aria-label={label} value={Number.isNaN(value) ? "" : value} min={min} max={max} disabled={disabled} onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))} className={cn("h-9 w-full rounded-md border border-border bg-card px-2 text-sm disabled:bg-muted/50", className)} />;
}

export function Chips<V extends string | number>({ options, value, onChange, disabled, label }: { options: { value: V; label: string }[]; value: V[]; onChange: (v: V[]) => void; disabled?: boolean; label: string }) {
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label={label}>
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button key={o.value} type="button" aria-pressed={on} disabled={disabled} onClick={() => onChange(on ? value.filter((x) => x !== o.value) : [...value, o.value])} className={cn("rounded-full border px-2.5 py-1 text-xs font-medium disabled:opacity-70", on ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted")}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** ✓ / ! / ✕ list of what the server checked */
export function CheckList({ items, text }: { items: SetupCheckItem[]; text: (i: SetupCheckItem) => ReactNode }) {
  return (
    <ul className="space-y-1.5 text-sm">
      {items.map((i, n) => {
        const [Icon, cls] = i.ok ? ([Check, "bg-emerald-100 text-emerald-700"] as const) : i.severity === "BLOCK" ? ([X, "bg-red-100 text-red-700"] as const) : ([TriangleAlert, "bg-amber-100 text-amber-800"] as const);
        return (
          <li key={n} className="flex items-start gap-2">
            <Icon className={cn("mt-0.5 h-4 w-4 shrink-0 rounded-full p-0.5", cls)} aria-hidden="true" />
            <span>{text(i)}</span>
          </li>
        );
      })}
    </ul>
  );
}

// ── Dialogs ────────────────────────────────────────────────

/** Asks for a reason (or only a confirmation) before an action */
export function ConfirmModal({ title, description, confirm, reasonContext, danger, pending, onClose, onConfirm, children }: { title: string; description?: ReactNode; confirm: string; reasonContext?: string; danger?: boolean; pending: boolean; onClose: () => void; onConfirm: (reason: Reason) => void; children?: ReactNode }) {
  const [reason, setReason] = useState<Reason>(EMPTY_REASON);
  const valid = useReasonValid(reasonContext ?? "DEFAULT", reason, !!reasonContext);
  return (
    <Modal
      title={title}
      description={description}
      onClose={onClose}
      footer={
        <>
          <CancelButton onClick={onClose} />
          <Button type="button" size="md" color={danger ? "destructive" : "primary"} disabled={pending || (!!reasonContext && !valid)} onClick={() => onConfirm(cleanReason(reason))}>{confirm}</Button>
        </>
      }
    >
      {children}
      {reasonContext && <ReasonPicker context={reasonContext} value={reason} onChange={setReason} />}
    </Modal>
  );
}

/** Small approve / reject pair; reject asks for a reason */
export function ApproveReject({ onApprove, onReject, pending }: { onApprove: () => void; onReject: (reason: Reason, close: () => void) => void; pending: boolean }) {
  const t = useTranslations("RosterPlatform.settings");
  const [rejecting, setRejecting] = useState(false);
  return (
    <span className="inline-flex gap-1">
      <Button type="button" size="sm" disabled={pending} onClick={onApprove}>{t("approve")}</Button>
      <Button type="button" size="sm" variant="outline" color="destructive" disabled={pending} onClick={() => setRejecting(true)}>{t("reject")}</Button>
      {rejecting && <ConfirmModal title={t("reject")} confirm={t("reject")} danger reasonContext="SETTING" pending={pending} onClose={() => setRejecting(false)} onConfirm={(r) => onReject(r, () => setRejecting(false))} />}
    </span>
  );
}

export function EditButton({ onClick, children }: { onClick: () => void; children?: ReactNode }) {
  const t = useTranslations("RosterPlatform.settings");
  return <Button type="button" size="sm" variant="outline" onClick={onClick}>{children ?? t("edit")}</Button>;
}
