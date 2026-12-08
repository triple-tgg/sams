"use client";

/** Today at every station (prototype 34b). Read only; each row opens that station. */
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { useRosterContext } from "@/components/roster";
import { useOpsAllStations } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { StationTodayRow } from "@/lib/api/roster-platform/flight-roster/types";
import { formatStationTime, utcOffsetLabel } from "@/lib/roster/time";
import { QueryState, StatCard } from "../flights/_shared";
import { ProgressBar } from "./ProgressBar";

export function AllStationsToday() {
  const t = useTranslations("RosterPlatform.today");
  const { timezone, timeDisplay } = useRosterContext();
  const query = useOpsAllStations();
  const d = query.data;
  if (!d) return <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={8} />;
  const { totals } = d;
  const note = totals.shortFlights.topNote;
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{t("updated", { time: formatStationTime(d.asOf, timezone, timeDisplay) })}</p>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 2xl:grid-cols-6">
        <StatCard label={t("all.serviced")} value={totals.servicedFlights}>
          {t("all.total", { count: totals.allFlights })}
        </StatCard>
        <StatCard label={t("part.completed")} value={totals.completed}>
          {t("all.completedHint")}
        </StatCard>
        <StatCard label={t("all.remaining")} value={totals.remaining}>
          {t("all.remainingDetail", { onGround: totals.onGround, incoming: totals.incoming, thf: totals.awaitingThf })}
        </StatCard>
        <StatCard label={t("kpi.short")} value={totals.shortFlights.count} tone={totals.shortFlights.count ? "bad" : undefined}>
          {note && t("all.shortNote", { station: note.stationCode, role: note.role === "CS" ? "CS" : "Mech", count: note.count })}
        </StatCard>
        <StatCard label={t("kpi.aog")} value={totals.aog.count} tone={totals.aog.count ? "bad" : undefined}>
          {totals.aog.items.map((i) => `${i.stationCode} ${i.registration}`).join(" · ")}
        </StatCard>
        <StatCard label={t("kpi.unack")} value={totals.unacknowledged.count} tone={totals.unacknowledged.count ? "warn" : undefined}>
          {totals.unacknowledged.stations.join(" · ")}
        </StatCard>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[1100px] text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              {(["station", "progress", "remaining", "awaitingThf", "short", "aog", "delayed", "cancelled", "onShift", "unack", "csAsMech"] as const).map((c) => (
                <th key={c} className={cn("px-2 py-2 font-medium", c !== "station" && c !== "progress" && "text-right")}>
                  {t(`all.col.${c}`)}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {d.stations.map((s) => (
              <StationRow key={s.stationCode} s={s} />
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">{t("all.footnote")}</p>
    </div>
  );
}

function StationRow({ s }: { s: StationTodayRow }) {
  const t = useTranslations("RosterPlatform.today");
  const locale = useLocale();
  const { timeDisplay } = useRosterContext();
  const href = `/${locale}/roster/today?station=${s.stationCode}`;
  const table = (query: string) => `/${locale}/roster/flights?view=table&station=${s.stationCode}&date=${s.localDate}&${query}`;
  if (s.status !== "ACTIVE" || !s.progress) {
    return (
      <tr className="border-t border-border bg-muted/30 text-muted-foreground">
        <td className="px-2 py-2 font-semibold">{s.stationCode}</td>
        <td colSpan={11} className="px-2 py-2 text-xs">
          {t(`all.status.${s.status}`)}
        </td>
      </tr>
    );
  }
  /** A number that links to the filtered table; problems stand out when not zero */
  const num = (n: number | null, query?: string, problem = true) => (
    <td className="px-2 py-2 text-right tabular-nums">
      {n && query ? (
        <Link href={table(query)} className={cn("hover:underline", problem && "font-semibold text-red-700")}>
          {n}
        </Link>
      ) : (
        <span className={cn(n && problem ? "font-semibold text-red-700" : !n && "text-muted-foreground")}>{n ?? "—"}</span>
      )}
    </td>
  );
  return (
    <tr className="border-t border-border">
      <td className="whitespace-nowrap px-2 py-2">
        <Link href={href} className="font-semibold text-primary hover:underline">
          {s.stationCode}
        </Link>
        <span className="block text-[11px] text-muted-foreground">
          {timeDisplay === "LT" ? `${s.localNow.slice(11, 16)} ${utcOffsetLabel(s.timezone)}` : s.localDate}
        </span>
      </td>
      <td className="w-64 px-2 py-2">
        <ProgressBar counts={s.progress} compact />
      </td>
      {num(s.remaining, undefined, false)}
      {num(s.progress.awaitingThf, "phases=AWAITING_THF")}
      <td className="px-2 py-2 text-right tabular-nums">
        {s.shortCs || s.shortMech ? (
          <Link href={table("short=1")} className="font-semibold text-red-700 hover:underline">
            {s.shortCs ?? 0} / {s.shortMech ?? 0}
          </Link>
        ) : (
          <span className="text-muted-foreground">0 / 0</span>
        )}
      </td>
      {num(s.aog, "flags=AOG")}
      {num(s.delayed, "flags=DELAYED")}
      {num((s.cancelled ?? 0) + (s.notServiced ?? 0), undefined, false)}
      {num(s.staffOnShift, undefined, false)}
      {num(s.unacknowledged)}
      {num(s.csAsMech, "flags=CS_AS_MECH")}
      <td className="px-2 py-2">
        <Link href={href} className="text-xs font-medium text-primary hover:underline">
          {t("all.open")}
        </Link>
      </td>
    </tr>
  );
}
