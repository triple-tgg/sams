/**
 * Helpers for showing a server rule check (CheckResult, api-spec/00 §4).
 * The browser never decides a rule outcome; it only groups and explains what the server sent.
 */
import type { CheckItem, CheckResult, CheckSeverity, OverrideReason } from "@/lib/api/roster-platform/common/types";

const SEVERITY_ORDER: Record<CheckSeverity, number> = { BLOCK: 0, APPROVAL_REQUIRED: 1, WARN: 2, INFO: 3 };

/** Items sorted most severe first, then by gate */
export const sortCheckItems = (items: CheckItem[]) =>
  [...items].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || (a.gate ?? 99) - (b.gate ?? 99));

/** Warnings the user must give a reason for before saving */
export const itemsNeedingReason = (result: CheckResult | null | undefined) =>
  (result?.items ?? []).filter((i) => i.severity === "WARN" && i.canOverrideWithReason);

export const blockingItems = (result: CheckResult | null | undefined) =>
  (result?.items ?? []).filter((i) => i.severity === "BLOCK");

/** What the confirm button should do for this result */
export type CheckAction = "SAVE" | "SAVE_WITH_REASONS" | "SEND_FOR_APPROVAL" | "CANNOT_SAVE";

export function checkAction(result: CheckResult | null | undefined): CheckAction {
  if (!result) return "SAVE";
  switch (result.outcome) {
    case "BLOCK":
      return "CANNOT_SAVE";
    case "APPROVAL_REQUIRED":
      return "SEND_FOR_APPROVAL";
    case "WARN":
      return itemsNeedingReason(result).length ? "SAVE_WITH_REASONS" : "SAVE";
    default:
      return "SAVE";
  }
}

/** True when every warning that needs a reason has a reason code */
export function reasonsComplete(result: CheckResult | null | undefined, reasons: OverrideReason[]): boolean {
  return itemsNeedingReason(result).every((item) =>
    reasons.some((r) => r.ruleCode === item.ruleCode && r.reasonCode.trim() !== ""),
  );
}
