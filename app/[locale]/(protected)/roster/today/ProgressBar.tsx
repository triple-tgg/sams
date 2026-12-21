"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export const PROGRESS_PARTS = ["completed", "awaitingThf", "onGround", "incoming"] as const;
export type ProgressPart = (typeof PROGRESS_PARTS)[number];

const PART_CLASS: Record<ProgressPart, string> = {
  completed: "bg-emerald-700 text-white",
  awaitingThf: "bg-orange-500 text-white",
  onGround: "bg-blue-600 text-white",
  incoming: "bg-slate-200 text-slate-800",
};

/** Stacked bar: completed, awaiting THF, on ground, incoming. Each part can link to its flights. */
export function ProgressBar({ counts, hrefs, compact = false }: { counts: Record<ProgressPart, number>; hrefs?: Partial<Record<ProgressPart, string>>; compact?: boolean }) {
  const t = useTranslations("RosterPlatform.today.part");
  const total = PROGRESS_PARTS.reduce((n, k) => n + counts[k], 0);
  if (!total) return null;
  return (
    <div className={cn("flex overflow-hidden rounded-md", compact ? "h-4" : "h-9")}>
      {PROGRESS_PARTS.filter((k) => counts[k] > 0).map((k) => {
        const label = `${t(k)} ${counts[k]}`;
        const cls = cn("flex min-w-[10px] items-center justify-center overflow-hidden whitespace-nowrap text-xs font-semibold", PART_CLASS[k]);
        const style = { flexGrow: counts[k], flexBasis: 0 };
        return hrefs?.[k] ? (
          <Link key={k} href={hrefs[k]!} className={cn(cls, "hover:brightness-95")} style={style} title={label}>
            {label}
          </Link>
        ) : (
          <span key={k} className={cls} style={style} title={label}>
            {compact ? counts[k] : label}
          </span>
        );
      })}
    </div>
  );
}
