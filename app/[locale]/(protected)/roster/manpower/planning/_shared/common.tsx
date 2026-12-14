"use client";

/** Small pieces shared by the Manpower Planning tabs. Every number comes from the server; nothing is calculated here. */
import { useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useRosterContext } from "@/components/roster";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { RosterApiError, isRosterMock } from "@/lib/api/roster-platform/common/client";
import { manpowerKeys, useManpowerWrite } from "@/lib/api/roster-platform/manpower/hooks";
import type * as T from "@/lib/api/roster-platform/manpower/types";
import { monthLabel } from "@/lib/roster/schedule/grid";
import { CancelButton, Field, Modal } from "../../../schedule/_shared/common";
import { Tag, type Tone } from "../../../settings/_shared/common";
import { useStationScope } from "../../../staff/_shared/common";
import { fieldClass } from "../../../flights/_shared/AssignBits";

// ── Text ───────────────────────────────────────────────────

export const ym = (m: string) => monthLabel(`${m}-01`);
export const shortYm = (m: string) => ym(m).slice(0, 3);
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
/** Server code as text. Months in the numbers are written out; an unknown code shows as it is. */
export function useMpLabel(ns: string) {
  const t = useTranslations(`RosterPlatform.manpower.${ns}`);
  return (code: string, params: T.Params = {}) => {
    if (!t.has(code)) return code;
    const text = t(code, Object.fromEntries(Object.entries(params).map(([k, v]) => [k, typeof v === "string" && /^\d{4}-\d{2}$/.test(v) ? ym(v) : v])));
    return text.startsWith("RosterPlatform.") ? code : text;
  };
}

// ── Access and the station ─────────────────────────────────

/** Menu permission. Buttons also need the server's own flag (allowedActions, canEdit …), which covers role × station. */
export const useMpMenu = () => useMenuPermission(MENU.MANPOWER_ANALYSIS);

/** Station of the tabs that need exactly one, also while "All stations" is picked */
export function useOneStation() {
  const { station } = useStationScope();
  const { me, stations } = useRosterContext();
  return station || me?.preferences.defaultStationCode || stations[0]?.code || "";
}
export function useParam(key: string) {
  return useSearchParams().get(key);
}
export const isMonth = (v: string | null): v is string => !!v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

// ── Saving and files ───────────────────────────────────────

const KNOWN = ["VERSION_CONFLICT", "INVALID_STATE", "FORBIDDEN", "VALIDATION_FAILED", "SELF_APPROVAL_NOT_ALLOWED", "PLAN_VERSION_NOT_EDITABLE", "PLAN_LINE_LOCKED", "TRANSFER_LOCKED", "SCENARIO_OPTION_LIMIT", "SCENARIO_NOT_EVALUATED", "DECISION_REASON_REQUIRED", "IN_USE", "IMPORT_INVALID_FORMAT", "IMPORT_DUPLICATE_FILE", "IMPORT_BASE_CHANGED", "IMPORT_NOT_READY", "IMPORT_WARNINGS_NOT_ACKNOWLEDGED", "ASSUMPTION_CHANGE_PENDING", "READ_ONLY_SOURCE", "RULE_BLOCKED", "OVERRIDE_REASON_REQUIRED", "UPSTREAM_UNAVAILABLE", "NETWORK_ERROR"];
export function useMpError() {
  const t = useTranslations("RosterPlatform.manpower.errors");
  const qc = useQueryClient();
  return (err: unknown) => {
    const code = err instanceof RosterApiError ? err.errorCode : "";
    // The screen shows old data after a 409, so reload it
    if (err instanceof RosterApiError && err.status === 409) void qc.invalidateQueries({ queryKey: manpowerKeys.all });
    toast.error(KNOWN.includes(code) ? t(code) : err instanceof Error && err.message ? err.message : t("generic"));
  };
}
/** Saves, shows a toast, then runs `onOk` */
export function useMpSave<V, R>(fn: (vars: V) => Promise<R>, doneText?: string) {
  const t = useTranslations("RosterPlatform.manpower");
  const onError = useMpError();
  const write = useManpowerWrite(fn);
  return { pending: write.isPending, save: (vars: V, onOk?: (r: R) => void) => write.mutate(vars, { onError, onSuccess: (r) => (toast.success(doneText ?? t("saved")), onOk?.(r)) }) };
}
export function FileButton({ run, children, variant = "outline" }: { run: () => Promise<T.FileLink>; children: ReactNode; variant?: "outline" | "ghost" }) {
  const t = useTranslations("RosterPlatform.flights");
  const onError = useMpError();
  const m = useMutation({ mutationFn: run, onError, onSuccess: (f) => (isRosterMock() ? void toast.info(t("exportMock")) : window.location.assign(f.fileUrl)) });
  return <Button type="button" size="sm" variant={variant} disabled={m.isPending} onClick={() => m.mutate()}><Download className="mr-1 h-4 w-4" aria-hidden="true" />{children}</Button>;
}
/** Asks for a comment before rejecting */
export function CommentModal({ title, confirm, pending, onClose, onConfirm }: { title: string; confirm: string; pending: boolean; onClose: () => void; onConfirm: (comment: string) => void }) {
  const t = useTranslations("RosterPlatform.manpower");
  const [text, setText] = useState("");
  return (
    <Modal title={title} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" color="destructive" disabled={!text.trim() || pending} onClick={() => onConfirm(text.trim())}>{confirm}</Button></>}>
      <Field label={t("comment")} required><textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} className={cn(fieldClass, "h-auto py-2")} /></Field>
    </Modal>
  );
}

// ── Numbers ────────────────────────────────────────────────

export const GAP_TONE: Record<T.GapStatus, Tone> = { OK: "green", TIGHT: "blue", SHORT: "amber", SEVERE: "red" };
export const GAP_CELL: Record<T.GapStatus, string> = { OK: "bg-emerald-50", TIGHT: "bg-sky-50", SHORT: "bg-amber-100", SEVERE: "bg-red-100" };
export function GapTag({ gap, status }: { gap: number; status: T.GapStatus }) {
  const t = useTranslations("RosterPlatform.manpower.gap");
  return <Tag tone={GAP_TONE[status]}>{gap < 0 ? t("short", { count: -gap }) : t(status)}</Tag>;
}
export const gapText = (gap: number) => <span className={cn("tabular-nums", gap < 0 && "font-semibold text-red-700")}>{signed(gap)}</span>;
export function GapLegend() {
  const t = useTranslations("RosterPlatform.manpower.gap");
  return <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">{(["OK", "TIGHT", "SHORT", "SEVERE"] as const).map((s) => <li key={s} className="flex items-center gap-1"><span className={cn("inline-block h-3 w-4 rounded border border-border", GAP_CELL[s])} aria-hidden="true" />{t(s)}</li>)}</ul>;
}
