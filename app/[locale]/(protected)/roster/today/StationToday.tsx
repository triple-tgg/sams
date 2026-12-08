"use client";

/** Today at one station (prototype 34): progress, key numbers, what needs action now, next flights and the shift. */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { DataFreshnessBadge, useRosterContext } from "@/components/roster";
import { useOpsToday } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { Drilldown, FlightRow, OnShiftStaff, TodayDashboard } from "@/lib/api/roster-platform/flight-roster/types";
import { drilldownToHref } from "@/lib/roster/flight-roster/filterQuery";
import { flightLabel } from "@/lib/roster/flight-roster/timeline";
import { formatStationDateTime, formatStationTime, utcOffsetLabel } from "@/lib/roster/time";
import { FlagChips, FlightDetailPanel, PhaseBadge, QueryState, ReassignDialog, StaffingPill, TimeCell } from "../flights/_shared";
import { FlightName } from "../flights/_shared/AssignBits";
import { ActionList } from "./ActionList";
import { ProgressBar } from "./ProgressBar";

const BADGES = ["delayed", "overnightOnGround", "aog", "cancelled", "notServiced"] as const;
const card = "rounded-lg border border-border bg-card p-3";

export function StationToday({ stationCode }: { stationCode: string }) {
  const t = useTranslations("RosterPlatform.today");
  const locale = useLocale();
  const { timezone, timeDisplay, stations } = useRosterContext();
  const query = useOpsToday({ stationCode });
  const [flightId, setFlightId] = useState<number | null>(null);
  const [reassign, setReassign] = useState<{ assignmentId: number; segmentId: number; flightId: number } | null>(null);
  const d = query.data;
  if (!d) return <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={8} />;

  const href = (x?: Drilldown) => (x ? `/${locale}${drilldownToHref(x, { stationCode, date: d.date })}` : undefined);
  const p = d.progress;
  const stale = d.sync.some((s) => s.stale);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-900 p-3 text-white">
        <span className="font-semibold">{formatStationDateTime(`${d.date}T12:00:00Z`, "UTC", "UTC", "ddd D MMM YYYY")}</span>
        {d.currentShift ? (
          <>
            <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-900">
              {t("shift", { code: d.currentShift.shiftCode, time: `${d.currentShift.start}–${d.currentShift.end}`, team: d.currentShift.teamName })}
            </span>
            <span className="text-sm">{t("lead", { name: d.currentShift.shiftLead?.shortName ?? "—" })}</span>
          </>
        ) : (
          <span className="text-sm text-white/80">{t("noRoster")}</span>
        )}
        <span className="text-xs text-white/70">{t("updated", { time: formatStationTime(d.asOf, timezone, timeDisplay) })}</span>
        {stations.length > 1 && (
          <Link href={`/${locale}/roster/today?station=ALL`} className="ml-auto rounded-md border border-white/40 px-3 py-1 text-sm hover:bg-white/10">
            {t("allStations")}
          </Link>
        )}
      </div>
      {stale && <p className="rounded-md border border-orange-300 bg-orange-50 px-3 py-2 text-sm text-orange-800">{t("stale")}</p>}

      <section className={card}>
        <p className="mb-2 text-sm">
          <b>{t("flightsToday", { count: p.total })}</b> <span className="text-muted-foreground">{t("serviced", { count: p.serviced })} · {timeDisplay === "LT" ? `LT (${utcOffsetLabel(timezone)})` : "UTC"}</span>
        </p>
        {p.total === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noFlights")}</p>
        ) : (
          <ProgressBar
            counts={{ completed: p.completed.count, awaitingThf: p.awaitingThf.count, onGround: p.onGround.count, incoming: p.incoming.count }}
            hrefs={{ completed: href(p.completed.drilldown), awaitingThf: href(p.awaitingThf.drilldown), onGround: href(p.onGround.drilldown), incoming: href(p.incoming.drilldown) }}
          />
        )}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {BADGES.map((k) => {
            const link = href(p.badges[k].drilldown);
            const cls = cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", !p.badges[k].count ? "bg-muted text-muted-foreground" : k === "aog" ? "bg-red-100 text-red-800" : k === "delayed" ? "bg-amber-100 text-amber-900" : "bg-indigo-50 text-indigo-800");
            const text = `${t(`badge.${k}`)} ${p.badges[k].count}`;
            return link ? (
              <Link key={k} href={link} className={cn(cls, "hover:underline")}>
                {text}
              </Link>
            ) : (
              <span key={k} className={cls}>
                {text}
              </span>
            );
          })}
        </div>
      </section>

      <Kpis kpis={d.kpis} href={href} hasRoster={!!d.currentShift} />

      <div className="grid items-start gap-3 lg:grid-cols-2 2xl:grid-cols-3">
        <ActionList stationCode={stationCode} staffName={(id) => d.onShiftStaff.staff.find((s) => s.staff.staffId === id)?.staff.shortName} onOpenFlight={setFlightId} />
        <section className={card}>
          <div className="mb-1 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">{t("upcoming", { hours: Math.round(d.upcoming.windowMinutes / 60) })}</h2>
            <Link href={`/${locale}/roster/flights?view=table&station=${stationCode}`} className="text-xs font-medium text-primary hover:underline">
              {t("openFlights")}
            </Link>
          </div>
          {d.upcoming.rows.length === 0 && <p className="py-4 text-sm text-muted-foreground">{t("noUpcoming")}</p>}
          {d.upcoming.rows.map((r) => (
            <UpcomingRow key={r.flight.flightId} row={r} onOpen={() => setFlightId(r.flight.flightId)} />
          ))}
        </section>
        <div className="space-y-3">
          <section className={card}>
            <div className="mb-1 flex items-baseline justify-between">
              <h2 className="text-sm font-semibold">{t("onShift", { count: d.onShiftStaff.staff.length })}</h2>
              <span className="text-xs text-muted-foreground">
                CS {d.onShiftStaff.counts.cs} · Mech {d.onShiftStaff.counts.mech} · OJT {d.onShiftStaff.counts.ojt}
              </span>
            </div>
            <ul className="max-h-96 overflow-y-auto">
              {d.onShiftStaff.staff.map((s) => (
                <OnShiftRow key={s.staff.staffId} s={s} all={d.onShiftStaff.staff} />
              ))}
            </ul>
          </section>
          {d.nextShift && <NextShift next={d.nextShift} stationCode={stationCode} />}
        </div>
      </div>

      <footer className="flex flex-wrap items-center gap-2">
        {d.sync.map((s) => (
          <DataFreshnessBadge key={s.source} syncedAt={s.syncedAt} sourceLabel={t(`source.${s.source}`)} timezone={timezone} timeDisplay={timeDisplay} />
        ))}
        {d.openDataIssues.count > 0 && (
          <Link href={href(d.openDataIssues.drilldown) ?? "#"} className="text-sm font-semibold text-orange-700 hover:underline">
            {t("dataIssues", { count: d.openDataIssues.count })}
          </Link>
        )}
      </footer>

      <FlightDetailPanel
        flightId={flightId}
        onClose={() => setFlightId(null)}
        onOpenReassign={(assignmentId, segmentId) => flightId && setReassign({ assignmentId, segmentId, flightId })}
      />
      <ReassignDialog
        open={!!reassign}
        onOpenChange={(o) => !o && setReassign(null)}
        assignmentId={reassign?.assignmentId ?? null}
        segmentId={reassign?.segmentId ?? null}
        flightId={reassign?.flightId ?? null}
      />
    </div>
  );
}

function Kpi({ label, value, detail, link, bad, hint }: { label: string; value: ReactNode; detail?: ReactNode; link?: string; bad?: boolean; hint: string }) {
  const body = (
    <>
      <p className="text-xs text-muted-foreground">
        {label}{" "}
        <span title={hint} aria-label={hint}>
          ⓘ
        </span>
      </p>
      <p className={cn("text-2xl font-bold tabular-nums", bad && "text-red-700")}>{value}</p>
      {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
    </>
  );
  return link ? (
    <Link href={link} className={cn(card, "block hover:bg-muted/50")}>
      {body}
    </Link>
  ) : (
    <div className={card}>{body}</div>
  );
}

function Kpis({ kpis, href, hasRoster }: { kpis: TodayDashboard["kpis"]; href: (d?: Drilldown) => string | undefined; hasRoster: boolean }) {
  const t = useTranslations("RosterPlatform.today.kpi");
  const { staffOnShift: on, shortFlights, aog, unacknowledged, csAsMech, allowedOverlap } = kpis;
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
      <Kpi
        label={t("onShift")}
        hint={t("onShiftHint")}
        value={hasRoster ? `${on.present} / ${on.planned}` : "—"}
        detail={on.sickLeave ? t(on.sickLeaveCovered ? "sickCovered" : "sick", { count: on.sickLeave }) : undefined}
        bad={hasRoster && on.present < on.planned}
        link={href(on.drilldown)}
      />
      <Kpi
        label={t("short")}
        hint={t("shortHint")}
        value={shortFlights.count}
        bad={shortFlights.count > 0}
        detail={shortFlights.items
          .slice(0, 3)
          .map((i) => `${i.label} ${i.shortRoles.map((r) => (r === "CS" ? "CS" : "Mech")).join("+")}`)
          .join(" · ")}
        link={href(shortFlights.drilldown)}
      />
      <Kpi label={t("aog")} hint={t("aogHint")} value={aog.count} bad={aog.count > 0} detail={aog.items.map((i) => i.registration).join(" · ")} link={href(aog.drilldown)} />
      <Kpi label={t("unack")} hint={t("unackHint")} value={unacknowledged.count} bad={unacknowledged.count > 0} link={href(unacknowledged.drilldown)} />
      <Kpi label={t("csAsMech")} hint={t("csAsMechHint")} value={csAsMech.count} link={href(csAsMech.drilldown)} />
      <Kpi
        label={t("overlap")}
        hint={t("overlapHint")}
        value={allowedOverlap.count}
        detail={allowedOverlap.count ? t(allowedOverlap.allWithReason ? "overlapReason" : "overlapNoReason", { minutes: allowedOverlap.maxMinutes }) : undefined}
        link={href(allowedOverlap.drilldown)}
      />
    </div>
  );
}

function UpcomingRow({ row, onOpen }: { row: FlightRow; onOpen: () => void }) {
  const f = row.flight;
  const short = row.staffing.status.startsWith("SHORT");
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 border-t border-border py-2 text-left hover:bg-muted/40">
      <TimeCell scheduled={f.sta} estimated={f.eta} actual={f.ata} className="w-24 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">
          {flightLabel(f)} · {f.aircraftTypeCodes.join("/")}
        </span>
        <span className="block truncate text-xs text-muted-foreground">{[f.registration, row.stand, ...new Set(row.assignees.map((a) => a.staff.shortName))].filter(Boolean).join(" · ")}</span>
        <FlagChips flags={row.flags} only={["delayed", "aog"]} />
      </span>
      {short ? <StaffingPill staffing={row.staffing} compact /> : row.phase === "ON_GROUND" ? <PhaseBadge phase={row.phase} /> : <StaffingPill staffing={row.staffing} compact />}
    </button>
  );
}

function OnShiftRow({ s, all }: { s: OnShiftStaff; all: OnShiftStaff[] }) {
  const t = useTranslations("RosterPlatform.today");
  const { timezone, timeDisplay } = useRosterContext();
  const mentor = all.find((x) => x.staff.staffId === s.followingStaffId)?.staff.shortName;
  const restriction = s.shiftRestriction && (t.has(`restriction.${s.shiftRestriction}`) ? t(`restriction.${s.shiftRestriction}`) : s.shiftRestriction);
  return (
    <li className="flex items-center gap-2 border-t border-border py-1.5 text-sm">
      <span className={cn("h-2 w-2 shrink-0 rounded-full", s.state === "FREE" ? "bg-emerald-600" : "bg-blue-600")} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <b className="font-medium">{s.staff.shortName}</b>
        <span className="block truncate text-xs text-muted-foreground">{[...s.roleLabelCodes.map((c) => t(`label.${c}`)), ...s.qualificationSummary, restriction].filter(Boolean).join(" · ")}</span>
      </span>
      <span className="text-right text-xs text-muted-foreground">
        {s.state === "FOLLOWING" ? (
          t("following", { name: mentor ?? "—" })
        ) : s.state === "BUSY" && s.currentFlightId ? (
          <span className="text-blue-700">
            <FlightName flightId={s.currentFlightId} />
          </span>
        ) : s.nextAssignmentAt ? (
          t("freeUntil", { time: formatStationTime(s.nextAssignmentAt, timezone, timeDisplay) })
        ) : (
          t("free")
        )}
      </span>
    </li>
  );
}

function NextShift({ next, stationCode }: { next: NonNullable<TodayDashboard["nextShift"]>; stationCode: string }) {
  const t = useTranslations("RosterPlatform.today");
  const locale = useLocale();
  return (
    <section className={card}>
      <h2 className="text-sm font-semibold">{t("nextShift", { code: next.shiftCode, start: next.start, team: next.teamName })}</h2>
      <p className="text-sm text-muted-foreground">{next.staff.map((s) => s.shortName).join(" · ")}</p>
      {next.gaps.map((g, i) => (
        <div key={i} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md bg-red-50 px-2 py-1.5 text-sm">
          <span>
            <b className="text-red-800">{t("gap", { what: [g.requirementCode, g.aircraftTypeCode].filter(Boolean).join(" ") })}</b>
            {g.suggestion && <span className="block text-xs">{t(g.suggestion.restOk ? "gapSuggest" : "gapSuggestNoRest", { name: g.suggestion.staff.shortName })}</span>}
          </span>
          <Link href={`/${locale}/roster/requests?station=${stationCode}&type=OPEN_SHIFT`} className="rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground">
            {t("openShift")}
          </Link>
        </div>
      ))}
    </section>
  );
}
