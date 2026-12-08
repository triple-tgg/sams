"use client";

/** Small pieces shared by the Work Schedule and Draft & Publish screens. */
import { useCallback, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RosterApiError } from "@/lib/api/roster-platform/common/client";
import { scheduleKeys } from "@/lib/api/roster-platform/schedule/hooks";
import type { Reason } from "@/lib/api/roster-platform/common/types";
import { useReasonCodes } from "@/lib/api/roster-platform/lookups/hooks";
import type { PeriodStatus, ShiftCode } from "@/lib/api/roster-platform/schedule/types";
import { SHIFT_STYLE } from "@/lib/roster/schedule/grid";

const KNOWN = ["VERSION_CONFLICT", "FORBIDDEN", "OUTSIDE_DUTY_WINDOW", "RULE_BLOCKED", "OVERRIDE_REASON_REQUIRED", "FROZEN_PERIOD", "PERIOD_NOT_EDITABLE", "PERIOD_OVERLAP", "READ_ONLY_SOURCE", "SUGGESTION_EXPIRED", "CHECKLIST_BLOCKED", "SELF_APPROVAL_NOT_ALLOWED", "UPSTREAM_UNAVAILABLE"];
/** The screen shows old data after these, so reload it */
const RELOAD = ["VERSION_CONFLICT", "PERIOD_NOT_EDITABLE", "SUGGESTION_EXPIRED", "CHECKLIST_BLOCKED", "FROZEN_PERIOD"];

export function useScheduleError() {
  const t = useTranslations("RosterPlatform.schedule.errors");
  const qc = useQueryClient();
  return useCallback(
    (err: unknown) => {
      const code = err instanceof RosterApiError ? err.errorCode : "";
      if (RELOAD.includes(code)) {
        void qc.invalidateQueries({ queryKey: scheduleKeys.all });
        void qc.invalidateQueries({ queryKey: ["roster", "dry-run"] });
      }
      toast.error(KNOWN.includes(code) ? t(code) : err instanceof Error && err.message ? err.message : t("generic"));
    },
    [qc, t],
  );
}

/** A dryRun as a query: runs when its inputs change, never from the cache */
export function useDryRun<R>(key: unknown, fn: () => Promise<R>, enabled = true) {
  return useQuery({ queryKey: ["roster", "dry-run", key], queryFn: fn, enabled, gcTime: 0, staleTime: Infinity, retry: false, refetchOnWindowFocus: false });
}

export function ShiftChip({ code, shifts, className }: { code: string; shifts?: ShiftCode[]; className?: string }) {
  const t = useTranslations("RosterPlatform.schedule");
  // Without the station's codes (dialogs outside the grid) the usual ones still get their colour
  const fallback = ({ D: "DAY", N: "NIGHT", S: "SPLIT", T: "TRAINING" } as const)[code as "D" | "N" | "S" | "T"] ?? "OFF";
  const type = shifts?.find((s) => s.code === code)?.type ?? fallback;
  return <span className={cn("inline-flex min-w-8 items-center justify-center rounded border px-1.5 py-0.5 text-xs font-semibold", SHIFT_STYLE[type], className)}>{type === "OFF" ? t("off") : code}</span>;
}

const STATUS: Record<string, string> = {
  DRAFT: "bg-amber-100 text-amber-900",
  IN_REVIEW: "bg-blue-100 text-blue-800",
  APPROVED: "bg-violet-100 text-violet-800",
  PUBLISHED: "bg-emerald-100 text-emerald-800",
};
export function StatusBadge({ status, version }: { status: PeriodStatus | "NOT_STARTED"; version?: number }) {
  const t = useTranslations("RosterPlatform.schedule.status");
  return (
    <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", STATUS[status] ?? "bg-slate-100 text-slate-700")}>
      {t(status)}
      {version ? ` v${version}` : ""}
    </span>
  );
}

/** Dialog with a scrolling body and a fixed footer */
export function Modal({ title, description, onClose, footer, children, wide }: { title: ReactNode; description?: ReactNode; onClose: () => void; footer?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn("flex max-h-[90dvh] flex-col", wide ? "md:max-w-3xl" : "md:max-w-xl")} {...(description ? {} : { "aria-describedby": undefined })}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto px-1">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
}

export function CancelButton({ onClick, children }: { onClick: () => void; children?: ReactNode }) {
  const t = useTranslations("RosterPlatform");
  return (
    <Button type="button" size="md" variant="outline" color="secondary" onClick={onClick}>
      {children ?? t("cancel")}
    </Button>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn"; children: ReactNode }) {
  return <div className={cn("rounded-md border px-3 py-2 text-sm", tone === "warn" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-blue-200 bg-blue-50 text-blue-900")}>{children}</div>;
}

export function Segmented<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void }) {
  return (
    <div className="inline-flex overflow-hidden rounded-md border border-border" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={cn("h-9 whitespace-nowrap px-3 text-sm font-medium", value === o.value ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-muted")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="font-medium">
        {label} {required && <span className="text-red-600">*</span>}
      </span>
      {children}
    </label>
  );
}

/** A saved reason as text: the code's label plus what the user typed */
export function useReasonText(context: string) {
  const { data = [] } = useReasonCodes(context);
  return (r: Reason | null) => (r ? [data.find((c) => c.code === r.code)?.label ?? r.code, r.text].filter(Boolean).join(": ") : "");
}

export function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(["﻿", text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Card({ title, children, action }: { title: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}
