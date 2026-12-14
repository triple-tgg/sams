"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { formatStationDateTime, utcOffsetLabel } from "@/lib/roster/time";
import { useRosterContext } from "./RosterContext";

/** Station picker bound to ?station= */
export function StationPicker({ allowAll = false }: { allowAll?: boolean }) {
  const t = useTranslations("RosterPlatform");
  const { stations, stationCode, setStationCode } = useRosterContext();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">{t("station")}</span>
      <select
        value={stationCode ?? ""}
        onChange={(e) => setStationCode(e.target.value)}
        className="h-9 rounded-md border border-border bg-card px-2 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
        aria-label={t("station")}
      >
        {allowAll && <option value="ALL">{t("allStations")}</option>}
        {stations.map((s) => (
          <option key={s.code} value={s.code} disabled={s.status === "INACTIVE"}>
            {s.code}
            {s.status !== "ACTIVE" ? ` (${t(`stationStatus.${s.status}`)})` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

/** LT / UTC switch; saved to the user's preferences */
export function TimeDisplayToggle() {
  const t = useTranslations("RosterPlatform");
  const { timeDisplay, setTimeDisplay } = useRosterContext();
  return (
    <div className="inline-flex overflow-hidden rounded-md border border-border" role="group" aria-label={t("timeDisplay")}>
      {(["LT", "UTC"] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          onClick={() => setTimeDisplay(mode)}
          aria-pressed={timeDisplay === mode}
          className={cn(
            "h-9 px-3 text-sm font-semibold transition-colors",
            timeDisplay === mode ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-muted",
          )}
        >
          {mode}
        </button>
      ))}
    </div>
  );
}

/** Live station clock: "12:20 LT · 05:20 UTC · 17-Nov-2026" */
export function StationClock() {
  const { timezone, station } = useRosterContext();
  const [now, setNow] = useState<string | null>(null);

  // Start after mount so the server and first client render match
  useEffect(() => {
    const tick = () => setNow(new Date().toISOString());
    tick();
    const id = setInterval(tick, 30 * 1000);
    return () => clearInterval(id);
  }, []);

  if (!now || !station) return null;
  return (
    <div className="flex items-center gap-2 rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white" aria-live="off">
      <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
      <span className="font-mono font-semibold">{formatStationDateTime(now, timezone, "LT", "HH:mm")} LT</span>
      <span className="font-mono text-white/70">{formatStationDateTime(now, timezone, "UTC", "HH:mm")} UTC</span>
      <span className="hidden text-white/70 sm:inline">
        · {formatStationDateTime(now, timezone, "LT", "DD-MMM-YYYY")} · {utcOffsetLabel(timezone)}
      </span>
    </div>
  );
}
