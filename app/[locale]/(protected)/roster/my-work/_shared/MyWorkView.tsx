"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowLeftRight, Bell, CalendarPlus, ClipboardList, ExternalLink, HandHelping, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import * as api from "@/lib/api/roster-platform/requests/api";
import { useMyWork, useRequestWrite } from "@/lib/api/roster-platform/requests/hooks";
import type { MyFlight, MyWork, PendingAck } from "@/lib/api/roster-platform/requests/types";
import { useReasonText, Notice, ShiftChip } from "../../schedule/_shared/common";
import { QueryState } from "../../flights/_shared/AssignBits";
import { Pill, useRequestError, dateText } from "../../requests/_shared/common";
import { freshnessOf } from "@/lib/roster/freshness";
import { dowLabel, fullDate, hours, monthLabel, shiftTimes } from "@/lib/roster/schedule/grid";
import { formatStationDateTime, formatStationTime } from "@/lib/roster/time";
import { MySheets, type SheetState } from "./MySheets";

const PHASE: Record<string, string> = { COMPLETED: "bg-emerald-100 text-emerald-800", ON_GROUND: "bg-blue-100 text-blue-800", AWAITING_THF: "bg-amber-100 text-amber-900", INCOMING: "bg-slate-100 text-slate-700" };

function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    on();
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
    };
  }, []);
  return online;
}

export function MyWorkView() {
  const t = useTranslations("RosterPlatform.myWork");
  const params = useSearchParams();
  const q = useMyWork();
  const online = useOnline();
  const [sheet, setSheet] = useState<SheetState | null>(params.get("openShift") ? { kind: "OPEN_SHIFTS", highlight: Number(params.get("openShift")) } : null);
  const d = q.data;

  return (
    <div className="mx-auto w-full max-w-[480px] space-y-4 text-sm">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold">{d ? t("title", { name: d.me.nameEn }) : t("titlePlain")}</h1>
          {d && (
            <p className="text-muted-foreground">
              {fullDate(d.today.date)} · {d.today.isWorking ? t("shift", { code: d.today.shiftCode, times: shiftTimes(d.today.segments) }) : t("offToday")}
              <br />
              {t("place", { team: d.me.teamName, station: d.me.stationCode })}
            </p>
          )}
        </div>
        <div className="flex shrink-0">
          <IconButton label={t("refresh")} onClick={() => void q.refetch()}>
            <RefreshCw className={cn("h-5 w-5", q.isFetching && "animate-spin")} aria-hidden="true" />
          </IconButton>
          <IconButton label={t("notifications.title")} onClick={() => setSheet({ kind: "NOTIFICATIONS" })} badge={d?.counts.unreadNotifications}>
            <Bell className="h-5 w-5" aria-hidden="true" />
          </IconButton>
        </div>
      </header>

      {!online && <Notice tone="warn">{t("offline", { time: q.dataUpdatedAt ? new Date(q.dataUpdatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "—" })}</Notice>}
      {d && freshnessOf(d.dataFreshness.humanOsSyncedAt) === "STALE" && <Notice tone="warn">{t("stale", { time: formatStationDateTime(d.dataFreshness.humanOsSyncedAt, d.me.timezone) })}</Notice>}
      {!d || q.isError ? <QueryState isError={q.isError} onRetry={() => void q.refetch()} rows={6} /> : null}
      {d && <Body d={d} disabled={!online} ackId={Number(params.get("ack")) || null} onSheet={setSheet} />}
      {d && sheet && <MySheets work={d} state={sheet} disabled={!online} onSheet={setSheet} onClose={() => setSheet(null)} />}
    </div>
  );
}

function IconButton({ label, badge, onClick, children }: { label: string; badge?: number; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={badge ? `${label} (${badge})` : label} onClick={onClick} className="relative flex h-11 w-11 items-center justify-center rounded-full hover:bg-muted">
      {children}
      {!!badge && <span className="absolute right-1 top-1 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold text-white">{badge}</span>}
    </button>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-card p-3">
      <h2 className="mb-2 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Body({ d, disabled, ackId, onSheet }: { d: MyWork; disabled: boolean; ackId: number | null; onSheet: (s: SheetState) => void }) {
  const t = useTranslations("RosterPlatform.myWork");
  const time = (v: string) => formatStationTime(v, d.me.timezone);
  const nextShift = d.next7Days.find((x) => x.segments?.length);
  const now = Date.now();
  const nextFlight = d.flightsToday.find((f) => Date.parse(f.startAt) > now);
  return (
    <>
      {d.pendingAcks.map((a) => <AckCard key={a.kind === "ROSTER_VERSION" ? `p${a.periodId}` : a.notificationId} ack={a} tz={d.me.timezone} disabled={disabled} highlight={a.kind !== "ROSTER_VERSION" && a.notificationId === ackId} onSheet={onSheet} />)}

      {d.today.isWorking || d.flightsToday.length > 0 ? (
        <Block title={t("flights", { count: d.flightsToday.length })}>
          {!d.flightsToday.length && <p className="text-muted-foreground">{t("noFlights")}</p>}
          <ul className="-mx-1 divide-y divide-border">
            {d.flightsToday.map((f) => (
              <li key={f.assignmentId}>
                <button type="button" onClick={() => onSheet({ kind: "FLIGHT", flight: f })} className="flex min-h-11 w-full items-center gap-3 rounded px-1 py-2 text-left hover:bg-muted">
                  <span className="w-11 shrink-0 font-semibold tabular-nums">{time(f.startAt)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{flightName(f)}</span>
                    <span className="block text-muted-foreground">{[f.aircraftTypeCode, f.role, f.bay ? t("bay", { bay: f.bay }) : null].filter(Boolean).join(" · ")}</span>
                    {f.changeTag && <Pill className="bg-orange-100 text-orange-800">{t(`tag.${f.changeTag}`)}</Pill>}
                  </span>
                  <Pill className={PHASE[f.opsStatus] ?? PHASE.INCOMING}>{f.level === "FORECAST" && f.opsStatus === "INCOMING" ? t("preliminary") : f === nextFlight ? t("next") : t.has(`phase.${f.opsStatus}`) ? t(`phase.${f.opsStatus}`) : f.opsStatus}</Pill>
                </button>
              </li>
            ))}
          </ul>
        </Block>
      ) : (
        nextShift && <Block title={t("nextShift")}><p>{fullDate(nextShift.date)} · {t("shift", { code: nextShift.shiftCode, times: shiftTimes(nextShift.segments ?? []) })}</p></Block>
      )}

      <Block title={t("week7")}>
        <button type="button" aria-label={t("openMonth")} onClick={() => onSheet({ kind: "MONTH" })} className="flex w-full gap-1 overflow-x-auto">
          {d.next7Days.map((x) => (
            <span key={x.date} className="flex min-w-13 flex-1 flex-col items-center gap-1 rounded-md border border-border py-2 text-xs">
              <span className="text-muted-foreground">{dowLabel(x.date)} {+x.date.slice(8)}</span>
              <span className="flex items-center">
                <ShiftChip code={x.shiftCode} />
                {x.trainingStatus === "PENDING_CONFIRM" && <span title={t("trainingPending")}>?</span>}
              </span>
            </span>
          ))}
        </button>
        {d.next7Days.filter((x) => x.type === "SPLIT").slice(0, 1).map((x) => <p key={x.date} className="mt-2 text-xs text-muted-foreground">{t("split", { code: x.shiftCode, times: shiftTimes(x.segments ?? []), net: hours(x.netMinutes) })}</p>)}
        <p className="mt-2">{t("totals", { total: hours(d.week.dutyMinutes), net: hours(d.week.netMinutes), ot: hours(d.week.ot7dNetOver48), cap: hours(d.week.ot7dCap) })}</p>
      </Block>

      <div className="grid grid-cols-2 gap-2">
        <Tile icon={<ArrowLeftRight className="h-5 w-5" />} onClick={() => onSheet({ kind: "SWAP" })}>{t("swap.title")}</Tile>
        <Tile icon={<HandHelping className="h-5 w-5" />} onClick={() => onSheet({ kind: "OPEN_SHIFTS" })}>{t("openShifts.button", { count: d.counts.openShiftsAvailable })}</Tile>
        {d.links.humanOsLeaveUrl && (
          <a href={d.links.humanOsLeaveUrl} target="_blank" rel="noopener noreferrer" className={tileClass}>
            <ExternalLink className="h-5 w-5" aria-hidden="true" /> {t("leave")}
          </a>
        )}
        <Tile icon={<CalendarPlus className="h-5 w-5" />} onClick={() => onSheet({ kind: "CALENDAR" })}>{t("calendar.title")}</Tile>
        <Tile icon={<ClipboardList className="h-5 w-5" />} onClick={() => onSheet({ kind: "REQUESTS" })}>{t("requests.button", { count: d.counts.myOpenRequests })}</Tile>
      </div>
      <p className="pb-4 text-center text-xs text-muted-foreground">{t("footer")}</p>
    </>
  );
}

const tileClass = "flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg border border-border bg-card p-2 text-center font-medium hover:bg-muted";
function Tile({ icon, onClick, children }: { icon: ReactNode; onClick: () => void; children: ReactNode }) {
  return <button type="button" onClick={onClick} className={tileClass}>{icon} {children}</button>;
}

export const flightName = (f: MyFlight) => [f.arrivalFlightNo, f.departureFlightNo].filter(Boolean).join(" / ");

// ── Things to acknowledge ──────────────────────────────────

function AckCard({ ack: a, tz, disabled, highlight, onSheet }: { ack: PendingAck; tz: string; disabled: boolean; highlight: boolean; onSheet: (s: SheetState) => void }) {
  const t = useTranslations("RosterPlatform.myWork");
  const note = useTranslations("RosterPlatform.myWork.note");
  const reasonText = useReasonText("DEFAULT");
  const showError = useRequestError();
  const ref = useRef<HTMLDivElement>(null);
  const ack = useRequestWrite(() => (a.kind === "ROSTER_VERSION" ? api.ackRoster(a.periodId, a.version) : api.ackNotification(a.notificationId, "ACK")));
  useEffect(() => {
    if (highlight) ref.current?.scrollIntoView({ block: "center" });
  }, [highlight]);
  const urgent = a.kind === "CALLOUT";
  const at = (v: string) => formatStationDateTime(v, tz, "LT", "DD MMM HH:mm");
  return (
    <div ref={ref} className={cn("space-y-2 rounded-lg border p-3", urgent ? "border-red-300 bg-red-50 text-red-900" : "border-amber-300 bg-amber-50 text-amber-950", highlight && "ring-2 ring-primary")}>
      <p className="text-xs font-semibold uppercase">{t(`ack.${a.kind}`)}</p>
      {a.kind === "ROSTER_VERSION" ? (
        <p className="font-medium">{t("ack.roster", { month: monthLabel(a.periodLabel), version: a.version, due: dateText(formatStationDateTime(a.dueAt, tz, "LT", "YYYY-MM-DD")) })}</p>
      ) : (
        <>
          <p className="font-medium">{note.has(a.summary.code) ? note(a.summary.code, a.summary.params) : a.summary.code}</p>
          <p className="text-xs">{[t("ack.by", { name: a.changedBy?.shortName ?? "—", time: at(a.changedAt) }), reasonText(a.reason), t("ack.due", { time: at(a.ackDueAt) })].filter(Boolean).join(" · ")}</p>
        </>
      )}
      <div className="flex gap-2">
        {a.kind === "ROSTER_VERSION" && a.canReportProblem && <Button type="button" variant="outline" color="secondary" className="h-11 flex-1 px-2" disabled={disabled} onClick={() => onSheet({ kind: "PROBLEM", ack: a })}>{t("problem.title")}</Button>}
        {urgent && <Button type="button" variant="outline" color="destructive" className="h-11 flex-1 px-2" disabled={disabled} onClick={() => onSheet({ kind: "DECLINE", notificationId: a.notificationId })}>{t("decline.title")}</Button>}
        <Button type="button" className="h-11 flex-1 px-2" color={urgent ? "destructive" : "primary"} disabled={disabled || ack.isPending} onClick={() => ack.mutate(undefined, { onSuccess: () => toast.success(t("ack.done")), onError: showError })}>{urgent ? t("ack.coming") : t("ack.button")}</Button>
      </div>
    </div>
  );
}
