"use client";

/**
 * Confirm assignments for a team's work block (prototype 26). The shift lead checks every day,
 * solves the open issues and confirms before the briefing; the team then sees it in My Work.
 */
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { OverrideReasonDialog, useRosterAccess, useRosterContext } from "@/components/roster";
import type { CheckResult, OverrideReason } from "@/lib/api/roster-platform/common/types";
import { useAssignConfirmation, useAssignConfirmations, useConfirmAssignBlock } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { AssignConfirmationBlock, AssignConfirmationDetail, ConfirmBlockStatus, ConfirmDay, ConfirmDayRow, ConfirmSlot } from "@/lib/api/roster-platform/flight-roster/types";
import { flightLabel } from "@/lib/roster/flight-roster/timeline";
import { formatDuration, formatStationDateTime, stationToday } from "@/lib/roster/time";
import { EmptyState, QueryState, ReassignDialog, SolverDialog, TimeCell, checkFromError, useApiErrorToast, useFlightSelection, type FlightViewProps } from "../../_shared";

const STATUS_CLASS: Record<ConfirmBlockStatus, string> = {
  NOT_DUE: "bg-muted text-muted-foreground",
  PENDING: "bg-amber-100 text-amber-900",
  PARTIAL: "bg-amber-100 text-amber-900",
  OVERDUE: "bg-red-100 text-red-800",
  CONFIRMED: "bg-emerald-100 text-emerald-800",
};
const ROW_STATUS_CLASS: Record<ConfirmDayRow["statusCode"], string> = {
  READY: "text-emerald-700",
  TIME_CHANGED: "text-amber-700",
  ADJUSTED: "text-amber-700",
  WARN: "text-amber-700",
  SHORT: "text-red-700",
};
const dayName = (d: string, f = "ddd D MMM") => formatStationDateTime(`${d}T12:00:00Z`, "UTC", "UTC", f);

export function ConfirmView(_: FlightViewProps) {
  const t = useTranslations("RosterPlatform.flights.confirm");
  const { stationCode } = useRosterContext();
  const [picked, setPicked] = useState<number | null>(null);
  const single = !!stationCode && stationCode !== "ALL";
  const list = useAssignConfirmations({ stationCode: stationCode ?? "" }, { enabled: single });
  const blocks = list.data?.blocks ?? [];
  // Open the block that needs action first
  const block = blocks.find((b) => b.blockId === picked) ?? blocks.find((b) => b.status === "OVERDUE") ?? blocks.find((b) => b.status === "PENDING") ?? blocks[0];
  const detail = useAssignConfirmation(block?.blockId);

  if (!single) return <EmptyState>{t("pickStation")}</EmptyState>;
  if (!list.data) return <QueryState isError={list.isError} onRetry={() => void list.refetch()} rows={8} />;
  if (!block) return <EmptyState>{t("none")}</EmptyState>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-2" role="group" aria-label={t("teams")}>
        <span className="text-sm font-semibold">{t("teams")}</span>
        {blocks.map((b) => (
          <button
            key={b.blockId}
            type="button"
            aria-pressed={b === block}
            onClick={() => setPicked(b.blockId)}
            className={cn("rounded-md px-3 py-1.5 text-xs", STATUS_CLASS[b.status], b === block && "ring-2 ring-primary")}
          >
            <b>{b.teamName}</b> {dayName(b.dateFrom, "D")}–{dayName(b.dateTo, "D MMM")} · {t(`status.${b.status}`)}
            {b.openIssues > 0 && ` · ${t("issueCount", { count: b.openIssues })}`}
          </button>
        ))}
      </div>
      {detail.data ? <Detail key={block.blockId} detail={detail.data} /> : <QueryState isError={detail.isError} onRetry={() => void detail.refetch()} rows={8} />}
    </div>
  );
}

function BlockBanner({ block }: { block: AssignConfirmationBlock }) {
  const t = useTranslations("RosterPlatform.flights.confirm");
  const { timezone, timeDisplay } = useRosterContext();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 60 * 1000);
    return () => clearInterval(id);
  }, []);
  const at = (v: string | null) => formatStationDateTime(v, timezone, timeDisplay, "DD MMM HH:mm");
  const left = now === null ? null : Math.round((Date.parse(block.dueAt) - now) / 60000);
  const text =
    block.status === "CONFIRMED"
      ? t("confirmedBy", { time: at(block.confirmedAt), name: block.confirmedBy?.shortName ?? "—" })
      : block.status === "NOT_DUE"
        ? t("notDue", { time: at(block.dueAt) })
        : left !== null && left > 0
          ? t("dueIn", { time: at(block.dueAt), left: formatDuration(left) })
          : t("overdue", { time: at(block.dueAt) });
  return <p className={cn("rounded-md px-3 py-2 text-sm font-medium", STATUS_CLASS[block.status])}>{text}</p>;
}

function Detail({ detail }: { detail: AssignConfirmationDetail }) {
  const t = useTranslations("RosterPlatform.flights");
  const { timezone } = useRosterContext();
  const access = useRosterAccess();
  const { canEdit } = useMenuPermission(MENU.FLIGHT_ROSTER);
  const { openFlight } = useFlightSelection();
  const { block, days } = detail;
  const today = stationToday(timezone);
  const [date, setDate] = useState(days.find((d) => d.date === today)?.date ?? days[0]?.date);
  const [only, setOnly] = useState<"ALL" | "CHANGED" | "ISSUES">("ALL");
  const [solverFor, setSolverFor] = useState<number | null>(null);
  const [reassign, setReassign] = useState<{ assignmentId: number; segmentId: number; flightId: number } | null>(null);
  const day = days.find((d) => d.date === date) ?? days[0];
  const canAssign = canEdit && access.can("ASSIGNMENT_EDIT");
  // TODO(roster): may a planner / station manager confirm for the shift lead? (API spec 01 §10 Q2). Until answered only the shift lead's role or the explicit permission may.
  const canConfirm = canEdit && (access.can("ASSIGNMENT_CONFIRM") || access.hasRole("SHIFT_LEAD"));
  const isOpen = block.status === "PENDING" || block.status === "OVERDUE" || block.status === "PARTIAL";
  const isIssue = (r: ConfirmDayRow) => r.statusCode === "SHORT" || r.statusCode === "WARN";
  const isChanged = (r: ConfirmDayRow) => r.slots.some((s) => s.changedFromForecast);
  const rows = (day?.rows ?? []).filter((r) => (only === "CHANGED" ? isChanged(r) : only === "ISSUES" ? isIssue(r) : true));

  return (
    <>
      <BlockBanner block={block} />
      <p className="text-sm text-muted-foreground">
        {block.teamName} · {dayName(block.dateFrom)} – {dayName(block.dateTo)} ({block.pattern.join(" ")}) · {t("confirm.lead", { name: detail.shiftLead?.shortName ?? "—" })}
      </p>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {days.map((d) => (
          <button
            key={d.date}
            type="button"
            aria-pressed={d === day}
            onClick={() => setDate(d.date)}
            className={cn("rounded-lg border p-3 text-left text-sm", d === day ? "border-2 border-primary bg-primary/5" : "border-border hover:bg-muted/50")}
          >
            <span className="flex justify-between font-semibold">
              {dayName(d.date)} <span className={cn("rounded px-1.5 text-xs", d.shiftCode === "N" ? "bg-slate-800 text-white" : "bg-blue-100 text-blue-800")}>{d.shiftCode}</span>
            </span>
            <span className="block text-xs text-muted-foreground">{t("confirm.dayAssigned", { flights: d.flights, assigned: d.assignedFlights })}</span>
            <span className={cn("block text-xs font-semibold", d.dayStatus === "ISSUES" ? "text-red-700" : "text-emerald-700")}>
              {d.dayStatus === "ISSUES" ? t("confirm.issueCount", { count: d.issues }) : t(`confirm.dayStatus.${d.dayStatus}`)}
              {d.changedFromForecast > 0 && ` · ${t("confirm.changedCount", { count: d.changedFromForecast })}`}
            </span>
          </button>
        ))}
      </div>

      <div className="grid gap-3 xl:grid-cols-[1fr_320px]">
        {day && (
          <section className="min-w-0 rounded-lg border border-border">
            <div className="flex flex-wrap items-center justify-between gap-2 p-3">
              <h2 className="text-sm font-semibold">{t("confirm.dayTitle", { day: dayName(day.date), shift: day.shiftCode, time: `${day.shiftStart}–${day.shiftEnd}` })}</h2>
              <div className="inline-flex overflow-hidden rounded-md border border-border">
                {(["ALL", "CHANGED", "ISSUES"] as const).map((k) => (
                  <button key={k} type="button" aria-pressed={only === k} onClick={() => setOnly(k)} className={cn("h-8 px-3 text-xs font-medium", only === k ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>
                    {t(`confirm.only.${k}`)} {k === "ALL" ? day.rows.length : day.rows.filter(k === "CHANGED" ? isChanged : isIssue).length}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                  <tr>
                    {(["time", "flight", "cs", "mech", "status"] as const).map((c) => (
                      <th key={c} className="px-3 py-1.5 font-medium">
                        {t(`col.${c}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const f = r.row.flight;
                    const slots = (cs: boolean) => (
                      <div className="flex flex-col items-start gap-1">
                        {r.slots
                          .filter((s) => (s.role === "B1" || s.role === "B2") === cs)
                          .map((s, i) => (
                            <SlotChip
                              key={s.assignmentId ?? `open-${i}`}
                              slot={s}
                              onClick={() => {
                                const a = r.row.assignees.find((x) => x.assignmentId === s.assignmentId);
                                if (a && canAssign) setReassign({ assignmentId: a.assignmentId, segmentId: a.segmentId, flightId: f.flightId });
                                else openFlight(f.flightId);
                              }}
                            />
                          ))}
                      </div>
                    );
                    return (
                      <tr key={f.flightId} className={cn("border-t border-border align-top", r.statusCode === "SHORT" && "bg-red-50/60")}>
                        <td className="whitespace-nowrap px-3 py-2">
                          <TimeCell scheduled={f.sta} estimated={f.eta} actual={f.ata} />
                          <br />
                          <TimeCell scheduled={f.std} estimated={f.etd} actual={f.atd} />
                        </td>
                        <td className="px-3 py-2">
                          <button type="button" className="font-semibold hover:underline" onClick={() => openFlight(f.flightId)}>
                            {flightLabel(f)}
                          </button>
                          <div className="text-xs text-muted-foreground">{[f.registration, f.aircraftTypeCodes.join("/"), f.airlineCode].filter(Boolean).join(" · ")}</div>
                        </td>
                        <td className="px-3 py-2">{slots(true)}</td>
                        <td className="px-3 py-2">{slots(false)}</td>
                        <td className="px-3 py-2">
                          <span className={cn("font-semibold", ROW_STATUS_CLASS[r.statusCode])}>{t(`confirm.row.${r.statusCode}`)}</span>
                          {r.ojtFollowing.length > 0 && <div className="text-xs text-muted-foreground">{t("confirm.ojt", { names: r.ojtFollowing.map((o) => o.shortName).join(", ") })}</div>}
                        </td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-sm text-muted-foreground">
                        {t("empty")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">{t("confirm.legend")}</p>
          </section>
        )}

        <aside className="space-y-3">
          <section className="space-y-2 rounded-lg border border-border p-3">
            <h2 className="text-sm font-semibold">{t("confirm.todo")}</h2>
            {detail.issues.length === 0 && <p className="text-sm text-emerald-700">{t("confirm.noIssues")}</p>}
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {detail.issues.map((i) => {
                const flightId = Number(i.params.flightId) || null;
                return (
                  <div key={i.issueId} className={cn("rounded-md border p-2 text-sm", i.type === "RULE_WARN" ? "border-amber-200 bg-amber-50" : "border-red-200 bg-red-50")}>
                    <p className="font-semibold">
                      {dayName(i.date)} · {String(i.params.label ?? "")}
                    </p>
                    <p className="text-xs">{t(`confirm.issue.${i.type}`, { role: String(i.params.role ?? "") })}</p>
                    {flightId && canAssign && (
                      <div className="mt-1.5 flex gap-1.5">
                        {i.suggestion?.kind === "SOLVER" && (
                          <Button type="button" size="sm" onClick={() => setSolverFor(flightId)}>
                            {t("confirm.useProposal")}
                          </Button>
                        )}
                        <Button type="button" size="sm" variant="outline" onClick={() => openFlight(flightId)}>
                          {t("confirm.chooseMyself")}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
          <PerPerson detail={detail} />
          {isOpen && canConfirm && <ConfirmButtons detail={detail} today={days.find((d) => d.date === today)} />}
          {isOpen && !canConfirm && <p className="text-xs text-muted-foreground">{t("confirm.leadOnly")}</p>}
        </aside>
      </div>
      <SolverDialog flightId={solverFor} onClose={() => setSolverFor(null)} />
      <ReassignDialog
        open={!!reassign}
        onOpenChange={(o) => !o && setReassign(null)}
        assignmentId={reassign?.assignmentId ?? null}
        segmentId={reassign?.segmentId ?? null}
        flightId={reassign?.flightId ?? null}
      />
    </>
  );
}

function SlotChip({ slot, onClick }: { slot: ConfirmSlot; onClick: () => void }) {
  const t = useTranslations("RosterPlatform.flights");
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-md border px-2 py-1 text-left text-xs font-semibold",
        !slot.staff ? "border-red-300 bg-red-100 text-red-800" : slot.changedFromForecast ? "border-amber-400 bg-amber-50" : "border-transparent bg-muted",
      )}
    >
      <span className="mr-1 font-normal text-muted-foreground">{t(`role.${slot.role}`)}</span>
      {slot.staff?.shortName ?? t("detail.open")}
      {slot.changedFromForecast && slot.forecastStaff && <span className="block font-normal">{t("confirm.was", { name: slot.forecastStaff.shortName })}</span>}
    </button>
  );
}

function PerPerson({ detail }: { detail: AssignConfirmationDetail }) {
  const t = useTranslations("RosterPlatform.flights.confirm");
  return (
    <section className="rounded-lg border border-border p-3">
      <h2 className="mb-1 text-sm font-semibold">{t("perPerson", { team: detail.block.teamName })}</h2>
      <table className="w-full text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th />
            {detail.days.map((d) => (
              <th key={d.date} className="px-1 font-medium">
                {dayName(d.date, "D")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {detail.perPersonCounts.map((p) => (
            <tr key={p.staff.staffId} className="border-t border-border">
              <td className="py-1">
                {p.staff.shortName}
                <span className="block text-[11px] text-muted-foreground">{p.noteCodes.map((c) => (t.has(`noteCode.${c}`) ? t(`noteCode.${c}`) : c)).join(" · ")}</span>
              </td>
              {detail.days.map((d) => (
                <td key={d.date} className="px-1 text-center tabular-nums">
                  {p.byDate[d.date] ?? "–"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function ConfirmButtons({ detail, today }: { detail: AssignConfirmationDetail; today?: ConfirmDay }) {
  const t = useTranslations("RosterPlatform.flights.confirm");
  const showError = useApiErrorToast();
  const confirm = useConfirmAssignBlock();
  // This endpoint has no dryRun: the first try returns the warnings that need a reason
  const [pending, setPending] = useState<{ scope: "BLOCK" | "DAY"; check: CheckResult } | null>(null);
  const run = (scope: "BLOCK" | "DAY", overrideReasons?: OverrideReason[]) =>
    confirm.mutate(
      { blockId: detail.block.blockId, body: { scope, date: scope === "DAY" ? today?.date : undefined, overrideReasons } },
      {
        onSuccess: (res) => {
          setPending(null);
          toast.success(t("done", { count: res.confirmedAssignments }));
        },
        onError: (err) => {
          const check = checkFromError(err);
          if (check?.outcome === "WARN" && !overrideReasons) setPending({ scope, check });
          else showError(err);
        },
      },
    );
  return (
    <section className="space-y-2 rounded-lg border-2 border-primary p-3">
      <p className="text-xs text-muted-foreground">{t("hint")}</p>
      <Button type="button" size="md" fullWidth disabled={confirm.isPending} onClick={() => run("BLOCK")}>
        {t("confirmBlock")}
      </Button>
      {today && today.dayStatus !== "CONFIRMED" && (
        <Button type="button" size="md" variant="outline" fullWidth disabled={confirm.isPending} onClick={() => run("DAY")}>
          {t("confirmToday")}
        </Button>
      )}
      <OverrideReasonDialog
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        result={pending?.check ?? null}
        isSubmitting={confirm.isPending}
        onConfirm={(reasons) => pending && run(pending.scope, reasons)}
      />
    </section>
  );
}
