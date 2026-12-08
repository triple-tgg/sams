"use client";

/** Timeline pieces shared by the day (7b) and week (10) views: bars, hour axis, aircraft-on-ground strip. */
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { cn } from "@/lib/utils";
import { useRosterContext } from "@/components/roster";
import { FAMILY_COLORS, STAFFING_OUTLINE_CLASS, airlineColor, familyColor, staffingTone } from "@/lib/roster/flight-roster/colors";
import { barSpan, flightLabel } from "@/lib/roster/flight-roster/timeline";
import type { FlightRow } from "@/lib/api/roster-platform/flight-roster/types";
import { FlagChips, StaffingPill, TimeCell } from "./FlightBits";

export type ColorBy = "type" | "airline";

export interface TimelineWindow {
  start: number;
  end: number;
}

export function FlightBar({
  row,
  window: win,
  colorBy = "type",
  showLabel = true,
  onOpen,
}: {
  row: FlightRow;
  window: TimelineWindow;
  colorBy?: ColorBy;
  showLabel?: boolean;
  onOpen: (flightId: number) => void;
}) {
  const t = useTranslations("RosterPlatform.flights");
  const span = barSpan(row.flight, win);
  if (!span) return null;
  const f = row.flight;
  const { isCancelled, isNotServiced, isPlanning, isPast, carriedOver } = row.flags;
  const off = isCancelled || isNotServiced;
  const hex = colorBy === "airline" ? airlineColor(f.airlineCode) : familyColor(row.aircraftFamilyCode).hex;
  const hollow = !off && isPlanning;
  return (
    <HoverCard openDelay={200} closeDelay={50}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          onClick={() => onOpen(f.flightId)}
          aria-label={`${flightLabel(f)} · ${t(`staffing.status.${row.staffing.status}`)}`}
          style={{ left: `${span.left}%`, width: `${span.width}%`, ...(off ? {} : hollow ? { borderColor: hex, color: hex } : { backgroundColor: hex }) }}
          className={cn(
            "absolute top-0.5 flex h-6 min-w-[6px] items-center overflow-hidden rounded px-1 text-[10px] font-bold leading-none text-white focus:z-10 focus:outline-none focus:ring-2 focus:ring-primary",
            off && "border border-dashed border-slate-400 bg-slate-100 text-slate-500 line-through",
            hollow && "border-2 border-dashed bg-card",
            (isPast || carriedOver) && "opacity-45",
            !off && STAFFING_OUTLINE_CLASS[staffingTone(row.staffing.status)],
          )}
        >
          {showLabel && <span className="truncate">{hollow ? `P ${f.arrivalFlightNo}` : f.arrivalFlightNo}</span>}
        </button>
      </HoverCardTrigger>
      <HoverCardContent className="w-72 space-y-1.5 p-3 text-sm">
        <div className="flex items-center justify-between gap-2">
          <b>{flightLabel(f)}</b>
          <span className="rounded bg-muted px-1.5 text-xs font-semibold">{f.airlineCode}</span>
        </div>
        <p className="text-xs text-muted-foreground">
          {[f.registration, f.aircraftTypeCodes.join("/"), row.stand && t("stand", { stand: row.stand }), t(`workType.${f.workType}`)].filter(Boolean).join(" · ")}
        </p>
        <div className="flex gap-4 text-xs">
          <span>
            {t("col.arrival")} <TimeCell scheduled={f.sta} estimated={f.eta} actual={f.ata} />
          </span>
          <span>
            {t("col.departure")} <TimeCell scheduled={f.std} estimated={f.etd} actual={f.atd} />
          </span>
        </div>
        <div className="flex flex-wrap gap-1">
          <StaffingPill staffing={row.staffing} />
          <FlagChips flags={row.flags} />
        </div>
        <p className="text-xs font-medium text-primary">{t("openHint")}</p>
      </HoverCardContent>
    </HoverCard>
  );
}

/** 00 02 … 22 above a 24-hour lane */
export function HourAxis() {
  return (
    <div className="relative h-5 text-[10px] text-muted-foreground" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => (
        <span key={i} className="absolute font-mono" style={{ left: `${(i / 12) * 100}%` }}>
          {String(i * 2).padStart(2, "0")}
        </span>
      ))}
    </div>
  );
}

/** Vertical line at the current time, when it is inside the window */
export function NowLine({ window: win }: { window: TimelineWindow }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 60 * 1000);
    return () => clearInterval(id);
  }, []);
  if (now === null || now < win.start || now >= win.end) return null;
  return (
    <div
      className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-slate-900"
      style={{ left: `${((now - win.start) / (win.end - win.start)) * 100}%` }}
      aria-hidden="true"
    />
  );
}

/** Aircraft on the ground per hour, stacked by family */
export function HourlyStrip({
  buckets,
  peakHour,
  height = 96,
}: {
  buckets: { hour: number; byFamily: Record<string, number> }[];
  peakHour?: number | null;
  height?: number;
}) {
  const t = useTranslations("RosterPlatform.flights");
  const { timeDisplay } = useRosterContext();
  const total = (b: { byFamily: Record<string, number> }) => Object.values(b.byFamily).reduce((s, n) => s + n, 0);
  const max = Math.max(1, ...buckets.map(total));
  return (
    <div className="flex items-end gap-px" style={{ height }} role="img" aria-label={t("hourly.label")}>
      {buckets.map((b) => (
        <div
          key={b.hour}
          className={cn("flex min-w-0 flex-1 flex-col justify-end", b.hour === peakHour && "ring-1 ring-slate-900")}
          style={{ height: `${(total(b) / max) * 100}%` }}
          title={t("hourly.tip", { hour: `${String(b.hour).padStart(2, "0")}:00 ${timeDisplay}`, count: total(b) })}
        >
          {Object.entries(b.byFamily)
            .filter(([, n]) => n > 0)
            .sort(([a], [c]) => a.localeCompare(c))
            .map(([family, n]) => (
              <div key={family} style={{ flexGrow: n, flexBasis: 0, backgroundColor: familyColor(family).hex }} />
            ))}
        </div>
      ))}
    </div>
  );
}

export function TimelineLegend({ families, colorBy = "type" }: { families: string[]; colorBy?: ColorBy }) {
  const t = useTranslations("RosterPlatform.flights.legend");
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {colorBy === "type" &&
        families.map((f) => (
          <span key={f} className="inline-flex items-center gap-1.5">
            <span className="h-3 w-4 rounded-sm" style={{ backgroundColor: familyColor(f).hex }} />
            {FAMILY_COLORS[f]?.label ?? f}
          </span>
        ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-4 rounded-sm ring-2 ring-orange-400" /> {t("short")}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-4 rounded-sm ring-2 ring-red-500" /> {t("shortBoth")}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-4 rounded-sm border-2 border-dashed border-slate-500" /> {t("planning")}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-4 rounded-sm border border-dashed border-slate-400 bg-slate-100" /> {t("cancelled")}
      </span>
      <span>{t("faded")}</span>
    </div>
  );
}
