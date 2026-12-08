"use client";

/** Two versions side by side. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { useCompare } from "@/lib/api/roster-platform/schedule/hooks";
import type { VersionMetrics } from "@/lib/api/roster-platform/schedule/types";
import { dayMonth, hours } from "@/lib/roster/schedule/grid";
import { QueryState } from "../../flights/_shared/AssignBits";
import { Card, ShiftChip } from "../../schedule/_shared/common";

/** better: 1 = a higher number is better, -1 = lower is better */
const ROWS: { k: string; better: 1 | -1; num: (m: VersionMetrics) => number; show: (m: VersionMetrics) => string | number }[] = [
  { k: "crs", better: 1, num: (m) => m.crsCoveragePct, show: (m) => `${m.crsCoveragePct}%` },
  { k: "crsShort", better: -1, num: (m) => m.crsShortMinutes, show: (m) => hours(m.crsShortMinutes) },
  { k: "ot", better: -1, num: (m) => m.otMinutesTotal, show: (m) => hours(m.otMinutesTotal) },
  { k: "nights", better: -1, num: (m) => m.nightSpread.diff, show: (m) => m.nightSpread.diff },
  { k: "hard", better: -1, num: (m) => m.hardRuleViolations, show: (m) => m.hardRuleViolations },
];

export function MetricsTable({ base, target, baseLabel, targetLabel }: { base: VersionMetrics; target: VersionMetrics; baseLabel: string; targetLabel: string }) {
  const t = useTranslations("RosterPlatform.publish.compare");
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-muted-foreground"><th className="py-1 font-medium">{t("metric")}</th><th className="text-right font-medium">{baseLabel}</th><th className="text-right font-medium">{targetLabel}</th></tr>
      </thead>
      <tbody>
        {ROWS.map((r) => {
          const diff = (r.num(target) - r.num(base)) * r.better;
          return (
            <tr key={r.k} className="border-t border-border">
              <td className="py-1.5">{t(`row.${r.k}`)}</td>
              <td className="text-right tabular-nums">{r.show(base)}</td>
              <td className={cn("text-right font-semibold tabular-nums", diff > 0 && "text-emerald-700", diff < 0 && "text-red-700")}>
                {r.show(target)}
                {diff !== 0 && <span className="sr-only"> {t(diff > 0 ? "better" : "worse")}</span>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function ComparePanel({ periodId, base, target }: { periodId: number; base: number; target: number }) {
  const t = useTranslations("RosterPlatform.publish.compare");
  const { data, isError, refetch } = useCompare(periodId, base, target);
  const [all, setAll] = useState(false);
  return (
    <Card title={t("title", { base, target })} action={data?.cells?.length ? <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => setAll(!all)}>{t(all ? "hide" : "showAll")}</button> : undefined}>
      {!data ? (
        <QueryState isError={isError} onRetry={() => void refetch()} rows={3} />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {[t("changed", { count: data.changedCellCount }), t("staff", { count: data.affectedStaffCount }), ...Object.entries(data.bySource).map(([s, n]) => t("from", { source: t.has(`source.${s}`) ? t(`source.${s}`) : s, count: n }))].join(" · ")}
          </p>
          <MetricsTable base={data.metrics.base} target={data.metrics.target} baseLabel={`v${base}`} targetLabel={`v${target}`} />
          {all && (
            <ul className="max-h-72 divide-y divide-border overflow-y-auto text-sm">
              {data.cells?.map((c) => (
                <li key={`${c.staffId}${c.date}`} className="flex items-center gap-2 py-1">
                  <span className="w-16 text-muted-foreground">{dayMonth(c.date)}</span>
                  <span className="flex-1">{c.shortName}</span>
                  <ShiftChip code={c.before} /> → <ShiftChip code={c.after} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
