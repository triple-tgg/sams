"use client";

/**
 * Shows a server rule check (CheckResult). Messages come from the "RosterPlatform.rules"
 * messages by ruleCode with the item's params; an unknown rule falls back to its code and
 * raw params so nothing the server says is hidden.
 */
import { useTranslations } from "next-intl";
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, XOctagon } from "lucide-react";
import { cn } from "@/lib/utils";
import { sortCheckItems } from "@/lib/roster/checkResult";
import type { CheckItem, CheckResult, CheckSeverity } from "@/lib/api/roster-platform/common/types";

const SEVERITY_STYLE: Record<CheckSeverity, { icon: typeof Info; className: string }> = {
  BLOCK: { icon: XOctagon, className: "border-red-200 bg-red-50 text-red-800" },
  APPROVAL_REQUIRED: { icon: ShieldAlert, className: "border-purple-200 bg-purple-50 text-purple-800" },
  WARN: { icon: AlertTriangle, className: "border-amber-200 bg-amber-50 text-amber-800" },
  INFO: { icon: Info, className: "border-slate-200 bg-slate-50 text-slate-700" },
};

const formatParams = (params?: Record<string, unknown>) =>
  params
    ? Object.entries(params)
        .map(([k, v]) => `${k}: ${String(v)}`)
        .join(" · ")
    : "";

function useRuleMessage() {
  const t = useTranslations("RosterPlatform.rules");
  return (item: CheckItem) => {
    const key = item.ruleCode;
    if (t.has(key)) {
      try {
        return t(key, (item.params ?? {}) as Record<string, string | number>);
      } catch {
        // Missing params in the message: fall through to the raw form
      }
    }
    const raw = formatParams(item.params);
    return raw ? `${key} (${raw})` : key;
  };
}

export function CheckResultPanel({
  result,
  className,
  staffName,
}: {
  result: CheckResult | null | undefined;
  className?: string;
  /** Name lookup for items about a person */
  staffName?: (staffId: number) => string | undefined;
}) {
  const t = useTranslations("RosterPlatform");
  const message = useRuleMessage();
  if (!result) return null;

  if (result.outcome === "PASS" && result.items.every((i) => i.severity === "INFO")) {
    return (
      <div
        className={cn(
          "flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800",
          className,
        )}
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        {t("check.pass")}
      </div>
    );
  }

  return (
    <div className={cn("space-y-1.5", className)} role="status">
      <p className="text-sm font-semibold">{t(`check.outcome.${result.outcome}`)}</p>
      <ul className="space-y-1.5">
        {sortCheckItems(result.items).map((item, i) => {
          const style = SEVERITY_STYLE[item.severity];
          const Icon = style.icon;
          const who = item.staffId !== undefined ? staffName?.(item.staffId) : undefined;
          return (
            <li
              key={`${item.ruleCode}-${item.staffId ?? ""}-${item.date ?? ""}-${i}`}
              className={cn("flex gap-2 rounded-md border px-3 py-2 text-sm", style.className)}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p>
                  {item.gate !== null && <span className="mr-1 font-semibold">{t("check.gate", { gate: item.gate })}</span>}
                  {message(item)}
                </p>
                {(who || item.date || item.source) && (
                  <p className="text-xs opacity-80">{[who, item.date, item.source].filter(Boolean).join(" · ")}</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] text-muted-foreground">{t("check.ruleSet", { version: result.ruleSetVersion })}</p>
    </div>
  );
}
