"use client";

/**
 * Asks for a reason for every warning the server allows to override (api-spec/00 §4),
 * then returns them as overrideReasons for the real (non-dryRun) request.
 */
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { itemsNeedingReason, reasonsComplete } from "@/lib/roster/checkResult";
import { useReasonCodes } from "@/lib/api/roster-platform/lookups/hooks";
import type { CheckResult, OverrideReason } from "@/lib/api/roster-platform/common/types";
import { CheckResultPanel } from "./CheckResultPanel";

export function OverrideReasonDialog({
  open,
  onOpenChange,
  result,
  context = "OVERRIDE",
  onConfirm,
  isSubmitting = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  result: CheckResult | null;
  /** Reason-code context for /roster/lookups/reason-codes */
  context?: string;
  onConfirm: (reasons: OverrideReason[]) => void;
  isSubmitting?: boolean;
}) {
  const t = useTranslations("RosterPlatform");
  const { data: codes = [] } = useReasonCodes(context, open);
  // One reason per rule, even when several people trip it
  const items = itemsNeedingReason(result).filter((item, i, all) => all.findIndex((x) => x.ruleCode === item.ruleCode) === i);
  const [reasons, setReasons] = useState<OverrideReason[]>([]);

  // Start empty each time the dialog opens for a new check
  useEffect(() => {
    if (open) setReasons(items.map((i) => ({ ruleCode: i.ruleCode, reasonCode: "", text: "" })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, result]);

  const update = (ruleCode: string, patch: Partial<OverrideReason>) =>
    setReasons((prev) => prev.map((r) => (r.ruleCode === ruleCode ? { ...r, ...patch } : r)));

  const textMissing = reasons.some((r) => codes.find((c) => c.code === r.reasonCode)?.requiresText && !r.text?.trim());
  const canConfirm = reasonsComplete(result, reasons) && !textMissing && !isSubmitting;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("override.title")}</DialogTitle>
          <DialogDescription>{t("override.description")}</DialogDescription>
        </DialogHeader>

        <CheckResultPanel result={result} />

        <div className="space-y-3">
          {items.map((item) => {
            const r = reasons.find((x) => x.ruleCode === item.ruleCode);
            return (
              <div key={item.ruleCode} className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor={`reason-${item.ruleCode}`}>
                  {t("override.reasonFor", { rule: item.ruleCode })}
                </label>
                <select
                  id={`reason-${item.ruleCode}`}
                  value={r?.reasonCode ?? ""}
                  onChange={(e) => update(item.ruleCode, { reasonCode: e.target.value })}
                  className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm"
                >
                  <option value="">{t("override.chooseReason")}</option>
                  {codes.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label || c.code}
                    </option>
                  ))}
                </select>
                <textarea
                  value={r?.text ?? ""}
                  onChange={(e) => update(item.ruleCode, { text: e.target.value })}
                  placeholder={t("override.textPlaceholder")}
                  rows={2}
                  className="w-full rounded-md border border-border bg-card px-2 py-1.5 text-sm"
                />
              </div>
            );
          })}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" color="secondary" onClick={() => onOpenChange(false)}>
            {t("cancel")}
          </Button>
          <Button
            type="button"
            disabled={!canConfirm}
            onClick={() => onConfirm(reasons.map((r) => ({ ...r, text: r.text?.trim() || undefined })))}
          >
            {t("override.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
