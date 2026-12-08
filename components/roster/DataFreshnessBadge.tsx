"use client";

import { useTranslations } from "next-intl";
import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { freshnessOf } from "@/lib/roster/freshness";
import { formatStationDateTime } from "@/lib/roster/time";
import type { TimeDisplay } from "@/lib/api/roster-platform/common/types";

/** "Synced 06:00" from another system; orange after 24 hours (spec §12). */
export function DataFreshnessBadge({
  syncedAt,
  sourceLabel,
  timezone,
  timeDisplay = "LT",
  className,
}: {
  syncedAt: string | null | undefined;
  /** e.g. "Flight schedule", "Human OS" */
  sourceLabel?: string;
  timezone: string;
  timeDisplay?: TimeDisplay;
  className?: string;
}) {
  const t = useTranslations("RosterPlatform");
  const state = freshnessOf(syncedAt);
  const time = formatStationDateTime(syncedAt, timezone, timeDisplay, "DD-MMM HH:mm");

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs",
        state === "STALE" ? "border-orange-300 bg-orange-50 text-orange-700" : "border-border bg-muted/40 text-muted-foreground",
        className,
      )}
      title={state === "STALE" ? t("freshness.staleHint") : undefined}
    >
      <RefreshCw className="h-3 w-3" aria-hidden="true" />
      {sourceLabel ? `${sourceLabel} · ` : ""}
      {state === "UNKNOWN" ? t("freshness.unknown") : t("freshness.synced", { time })}
    </span>
  );
}
