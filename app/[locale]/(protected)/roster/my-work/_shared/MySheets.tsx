"use client";

/** Bottom sheets of My Work: swap, open shifts, calendar, month roster, notifications, requests, problem, flight. */
import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { CheckResultPanel } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/requests/api";
import { useMyCalendar, useMyNotifications, useMyOpenShifts, useMyRoster, useRequest, useRequestWrite, useRequests, useSwapCandidates } from "@/lib/api/roster-platform/requests/hooks";
import type { MyFlight, MyOpenShift, MyWork, PendingAck, ProblemCategory, RequestListItem, RequestOf, SwapCandidate } from "@/lib/api/roster-platform/requests/types";
import { addDays, addMonths, datesBetween, dowLabel, fullDate, hours, monthEnd, monthLabel, monthStart, shiftTimes } from "@/lib/roster/schedule/grid";
import { formatStationDateTime, formatStationTime } from "@/lib/roster/time";
import { Field, Notice, ShiftChip, useDryRun } from "../../schedule/_shared/common";
import { Checking, EmptyState, QueryState, fieldClass } from "../../flights/_shared/AssignBits";
import { SwapList } from "../../requests/_shared/CreateDialogs";
import { BeforeAfterGrid, DryRunError, Pill, RequestStatusPill, TypeBadge, dateText, nameFrom, requirementText, useCodeText, useRequestError } from "../../requests/_shared/common";
import { flightName } from "./MyWorkView";

type RosterAck = Extract<PendingAck, { kind: "ROSTER_VERSION" }>;
export type SheetState =
  | { kind: "SWAP" | "CALENDAR" | "MONTH" | "NOTIFICATIONS" | "REQUESTS" }
  | { kind: "OPEN_SHIFTS"; highlight?: number }
  | { kind: "PROBLEM"; ack: RosterAck }
  | { kind: "DECLINE"; notificationId: number }
  | { kind: "FLIGHT"; flight: MyFlight };

const big = "h-11 w-full";

interface Common {
  work: MyWork;
  disabled: boolean;
  onClose: () => void;
}

export function MySheets({ state, onSheet, ...c }: Common & { state: SheetState; onSheet: (s: SheetState) => void }) {
  const t = useTranslations("RosterPlatform.myWork");
  const titles: Record<SheetState["kind"], string> = { SWAP: t("swap.title"), OPEN_SHIFTS: t("openShifts.title"), CALENDAR: t("calendar.title"), MONTH: t("month.title"), NOTIFICATIONS: t("notifications.title"), REQUESTS: t("requests.title"), PROBLEM: t("problem.title"), DECLINE: t("decline.title"), FLIGHT: t("flight.title") };
  return (
    <Sheet open onOpenChange={(o) => !o && c.onClose()}>
      <SheetContent side="bottom" aria-describedby={undefined} className="mx-auto max-h-[88dvh] max-w-[480px] space-y-4 overflow-y-auto rounded-t-xl p-4 text-sm">
        <SheetTitle className="pr-8 text-base">{titles[state.kind]}</SheetTitle>
        {state.kind === "SWAP" && <SwapSheet {...c} />}
        {state.kind === "OPEN_SHIFTS" && <OpenShiftsSheet {...c} highlight={state.highlight} />}
        {state.kind === "CALENDAR" && <CalendarSheet {...c} />}
        {state.kind === "MONTH" && <MonthSheet {...c} />}
        {state.kind === "NOTIFICATIONS" && <NotificationsSheet {...c} onRequests={() => onSheet({ kind: "REQUESTS" })} />}
        {state.kind === "REQUESTS" && <RequestsSheet {...c} />}
        {state.kind === "PROBLEM" && <ProblemSheet {...c} ack={state.ack} />}
        {state.kind === "DECLINE" && <DeclineSheet {...c} notificationId={state.notificationId} />}
        {state.kind === "FLIGHT" && <FlightSheet work={c.work} flight={state.flight} />}
      </SheetContent>
    </Sheet>
  );
}

// ── Swap ───────────────────────────────────────────────────

function SwapSheet({ work, disabled, onClose }: Common) {
  const t = useTranslations("RosterPlatform.myWork.swap");
  const { me, today } = work;
  const roster = useMyRoster(addDays(today.date, 1), addDays(today.date, 30));
  const [date, setDate] = useState("");
  const [pick, setPick] = useState<SwapCandidate | null>(null);
  const list = useSwapCandidates(date ? me.staffId : null, date || null, date, date ? addDays(date, 7) : "");
  const body = pick ? { stationCode: me.stationCode, requester: { staffId: me.staffId, date }, counterparty: { staffId: pick.staffId, date: pick.theirDate }, counterpartyPreAccepted: false } : null;
  const dry = useDryRun(["my-swap", body], () => api.createSwap({ ...body!, dryRun: true }), !!body);
  const showError = useRequestError();
  const write = useRequestWrite(api.createSwap);
  if (!roster.data) return <QueryState isError={roster.isError} onRetry={() => void roster.refetch()} rows={3} />;
  const days = roster.data.entries.filter((e) => ["DAY", "NIGHT", "SPLIT"].includes(e.type) && !e.leave);
  if (body && pick)
    return (
      <div className="space-y-3">
        {dry.isError ? <DryRunError error={dry.error} onRetry={() => void dry.refetch()} /> : !dry.data ? <Checking /> : (
          <>
            <BeforeAfterGrid rows={dry.data.beforeAfter} name={(id) => (id === me.staffId ? t("me") : pick.shortName)} />
            <CheckResultPanel result={dry.data.checkResult} />
          </>
        )}
        <Notice>{t("next", { name: pick.shortName })}</Notice>
        <Button type="button" className={big} disabled={disabled || !dry.data || dry.data.checkResult.outcome === "BLOCK" || write.isPending} onClick={() => write.mutate({ ...body, dryRun: false }, { onSuccess: () => (toast.success(t("sent")), onClose()), onError: showError })}>{t("send")}</Button>
        <Button type="button" variant="outline" color="secondary" className={big} onClick={() => setPick(null)}>{t("back")}</Button>
      </div>
    );
  return (
    <div className="space-y-3">
      <Field label={t("day")} required>
        <select value={date} onChange={(e) => setDate(e.target.value)} className={cn(fieldClass, "h-11")}>
          <option value="">{t("chooseDay")}</option>
          {days.map((e) => <option key={e.date} value={e.date}>{fullDate(e.date)} · {e.shiftCode}</option>)}
        </select>
      </Field>
      {date && (!list.data ? <QueryState isError={list.isError} onRetry={() => void list.refetch()} rows={3} /> : list.data.items.length ? <SwapList items={list.data.items} onPick={setPick} /> : <Notice>{t("none")}</Notice>)}
    </div>
  );
}

// ── Open shifts ────────────────────────────────────────────

function OpenShiftsSheet({ work, disabled, highlight }: Common & { highlight?: number }) {
  const t = useTranslations("RosterPlatform.myWork.openShifts");
  const q = useMyOpenShifts(true);
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} rows={2} />;
  if (!q.data.items.length) return <EmptyState>{t("none")}</EmptyState>;
  return (
    <div className="space-y-3">
      {highlight && !q.data.items.some((o) => o.requestId === highlight) && <Notice>{t("gone")}</Notice>}
      {q.data.items.map((o) => <OpenShiftCard key={o.requestId} o={o} tz={work.me.timezone} disabled={disabled} highlight={o.requestId === highlight} />)}
    </div>
  );
}

function OpenShiftCard({ o, tz, disabled, highlight }: { o: MyOpenShift; tz: string; disabled: boolean; highlight: boolean }) {
  const t = useTranslations("RosterPlatform.myWork.openShifts");
  const showError = useRequestError();
  const claim = useRequestWrite((d: "INTERESTED" | "DECLINED" | "WITHDRAW") => api.claimShift(o.requestId, d));
  const act = (d: "INTERESTED" | "DECLINED" | "WITHDRAW") => claim.mutate(d, { onSuccess: (r) => toast.success(d === "WITHDRAW" ? t("withdrawn") : t(`result.${r.result}`)), onError: showError });
  const blocked = o.myCheck.outcome === "BLOCK";
  return (
    <div className={cn("space-y-2 rounded-lg border border-border p-3", highlight && "ring-2 ring-primary")}>
      <p className="flex flex-wrap items-center gap-2 font-medium"><ShiftChip code={o.shiftCode} /> {fullDate(o.date)} · {shiftTimes(o.segments)}</p>
      <p className="text-muted-foreground">{requirementText(o.requirement)} · {t("closes", { time: formatStationDateTime(o.closesAt, tz, "LT", "DD MMM HH:mm") })}</p>
      {o.myCheck.outcome !== "PASS" && <CheckResultPanel result={o.myCheck} />}
      {o.myResponse === "INTERESTED" ? (
        <div className="flex items-center justify-between gap-2">
          <Pill className="bg-emerald-100 text-emerald-800">{t("interested")}</Pill>
          <Button type="button" variant="outline" color="secondary" className="h-11" disabled={disabled || claim.isPending} onClick={() => act("WITHDRAW")}>{t("withdraw")}</Button>
        </div>
      ) : (
        <div className="flex gap-2">
          {o.myResponse !== "DECLINED" && <Button type="button" variant="outline" color="secondary" className="h-11 flex-1 px-2" disabled={disabled || claim.isPending} onClick={() => act("DECLINED")}>{t("no")}</Button>}
          <Button type="button" className="h-11 flex-1 px-2" disabled={disabled || blocked || claim.isPending} onClick={() => act("INTERESTED")}>{o.selectionMode === "FIRST_VALID" ? t("take") : t("yes")}</Button>
        </div>
      )}
    </div>
  );
}

// ── Calendar ───────────────────────────────────────────────

function CalendarSheet({ disabled }: Common) {
  const t = useTranslations("RosterPlatform.myWork.calendar");
  const q = useMyCalendar(true);
  const [confirm, setConfirm] = useState(false);
  const showError = useRequestError();
  const rotate = useRequestWrite(() => api.rotateMyCalendar());
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} rows={2} />;
  const webcal = q.data.icsUrl.replace(/^https?:/, "webcal:");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(q.data.icsUrl);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  };
  return (
    <div className="space-y-3">
      <p className="text-muted-foreground">{t("hint")}</p>
      <input readOnly aria-label={t("link")} value={q.data.icsUrl} onFocus={(e) => e.target.select()} className={cn(fieldClass, "h-11")} />
      <Button asChild className={big}><a href={webcal}>{t("phone")}</a></Button>
      <Button asChild variant="outline" className={big}><a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noopener noreferrer">{t("google")}</a></Button>
      <Button type="button" variant="outline" color="secondary" className={big} onClick={copy}>{t("copy")}</Button>
      {confirm ? (
        <div className="space-y-2 rounded-md border border-red-200 bg-red-50 p-3 text-red-900">
          <p>{t("resetHint")}</p>
          <Button type="button" color="destructive" className={big} disabled={disabled || rotate.isPending} onClick={() => rotate.mutate(undefined, { onSuccess: () => (setConfirm(false), toast.success(t("resetDone"))), onError: showError })}>{t("reset")}</Button>
        </div>
      ) : (
        <button type="button" className="min-h-11 w-full text-sm text-muted-foreground underline" onClick={() => setConfirm(true)}>{t("reset")}</button>
      )}
    </div>
  );
}

// ── Month roster ───────────────────────────────────────────

function MonthSheet({ work }: Common) {
  const t = useTranslations("RosterPlatform.myWork.month");
  const [month, setMonth] = useState(monthStart(work.today.date));
  const q = useMyRoster(month, monthEnd(month));
  const pad = (new Date(`${month}T00:00:00Z`).getUTCDay() + 6) % 7;
  const step = (n: 1 | -1) => setMonth(addMonths(month, n));
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <button type="button" aria-label={t("prev")} onClick={() => step(-1)} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-muted"><ChevronLeft className="h-5 w-5" /></button>
        <span className="font-semibold">{monthLabel(month)}</span>
        <button type="button" aria-label={t("next")} onClick={() => step(1)} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-muted"><ChevronRight className="h-5 w-5" /></button>
      </div>
      {!q.data ? (
        <QueryState isError={q.isError} onRetry={() => void q.refetch()} />
      ) : !q.data.entries.some((e) => e.shiftCode) ? (
        <EmptyState>{t("none")}</EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {datesBetween("2024-01-01", "2024-01-07").map((d) => <span key={d} className="text-muted-foreground">{dowLabel(d)}</span>)}
            {Array.from({ length: pad }, (_, i) => <span key={i} />)}
            {q.data.entries.map((e) => (
              <span key={e.date} className={cn("flex flex-col items-center gap-0.5 rounded border py-1", e.date === work.today.date ? "border-primary" : "border-transparent")}>
                <span className="tabular-nums text-muted-foreground">{+e.date.slice(8)}</span>
                {e.shiftCode && <ShiftChip code={e.shiftCode} />}
                {e.leave?.status === "PENDING" && <span className="text-[10px]">{t("leavePending")}</span>}
                {e.changedInVersion && <span className="text-[10px] text-orange-700">{t("changed")}</span>}
              </span>
            ))}
          </div>
          <p>{t("totals", { duty: hours(q.data.totals.dutyMinutes), net: hours(q.data.totals.netMinutes), ot: hours(q.data.totals.otMinutes), nights: q.data.totals.nightShifts })}</p>
        </>
      )}
    </div>
  );
}

// ── Notifications and requests ─────────────────────────────

function NotificationsSheet({ work, onRequests }: Common & { onRequests: () => void }) {
  const t = useTranslations("RosterPlatform.myWork");
  const note = useTranslations("RosterPlatform.myWork.note");
  const q = useMyNotifications(true);
  const read = useRequestWrite((id: number) => api.readNotification(id));
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} rows={3} />;
  if (!q.data.items.length) return <EmptyState>{t("notifications.none")}</EmptyState>;
  return (
    <ul className="space-y-2">
      {q.data.items.map((n) => (
        <li key={n.id}>
          <button type="button" onClick={() => { if (!n.readAt) read.mutate(n.id); if (n.template === "SWAP_REQUEST") onRequests(); }} className={cn("min-h-11 w-full rounded-lg border border-border p-3 text-left", !n.readAt && "border-primary/40 bg-primary/5 font-medium")}>
            <span className="block">{note.has(n.payload.code) ? note(n.payload.code, n.payload.params) : n.payload.code}</span>
            <span className="text-xs font-normal text-muted-foreground">{formatStationDateTime(n.createdAt, work.me.timezone)}{n.ackRequired && ` · ${n.ackAt ? t("ack.done") : t("ack.waiting")}`}{!n.readAt && ` · ${t("notifications.new")}`}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function RequestsSheet({ disabled }: Common) {
  const t = useTranslations("RosterPlatform.myWork.requests");
  const q = useRequests({ stationCodes: [], types: [], quickFilter: "ALL", needsMyAction: false, scope: "MINE" });
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} rows={3} />;
  if (!q.data.items.length) return <EmptyState>{t("none")}</EmptyState>;
  return <div className="space-y-2">{q.data.items.map((i) => <MyRequest key={i.requestId} item={i} disabled={disabled} />)}</div>;
}

function MyRequest({ item: i, disabled }: { item: RequestListItem; disabled: boolean }) {
  const t = useTranslations("RosterPlatform.myWork.requests");
  const title = useCodeText("title");
  const acts = i.myActions;
  const [confirm, setConfirm] = useState(false);
  const detail = useRequest(acts.length ? i.requestId : null);
  const showError = useRequestError();
  const d = detail.data;
  const respond = useRequestWrite((decision: "ACCEPTED" | "DECLINED") => api.respondSwap(i.requestId, { rowVersion: d!.request.rowVersion, decision }));
  const cancel = useRequestWrite(() => api.cancelRequest(i.requestId, { rowVersion: d!.request.rowVersion, reason: { code: "STAFF_REQUEST" } }));
  const busy = disabled || !d || respond.isPending || cancel.isPending;
  return (
    <div className={cn("space-y-2 rounded-lg border border-border p-3", i.status !== "PENDING" && "opacity-70")}>
      <p className="flex flex-wrap items-center gap-2"><TypeBadge type={i.type} /> <span className="min-w-0 flex-1 font-medium">{title(i.title)}</span> <RequestStatusPill status={i.status} stage={i.stage} type={i.type} /></p>
      <p className="text-muted-foreground">{dateText(i.dateFrom, i.dateTo)}</p>
      {d?.request.type === "SWAP" && <BeforeAfterGrid rows={(d.request as RequestOf<"SWAP">).payload.beforeAfter} name={nameFrom(d.people)} />}
      {acts.includes("RESPOND") && (
        <div className="flex gap-2">
          <Button type="button" variant="outline" color="destructive" className="h-11 flex-1 px-2" disabled={busy} onClick={() => respond.mutate("DECLINED", { onSuccess: () => toast.success(t("declined")), onError: showError })}>{t("decline")}</Button>
          <Button type="button" className="h-11 flex-1 px-2" disabled={busy} onClick={() => respond.mutate("ACCEPTED", { onSuccess: (r) => toast.success(r.autoApproved ? t("applied") : t("accepted")), onError: showError })}>{t("accept")}</Button>
        </div>
      )}
      {acts.includes("CANCEL") &&
        (confirm ? (
          <div className="flex gap-2">
            <Button type="button" variant="outline" color="secondary" className="h-11 flex-1 px-2" onClick={() => setConfirm(false)}>{t("keep")}</Button>
            <Button type="button" color="destructive" className="h-11 flex-1 px-2" disabled={busy} onClick={() => cancel.mutate(undefined, { onSuccess: () => toast.success(t("cancelled")), onError: showError })}>{t("confirmCancel")}</Button>
          </div>
        ) : (
          <Button type="button" variant="outline" color="destructive" className={big} disabled={busy} onClick={() => setConfirm(true)}>{t("cancel")}</Button>
        ))}
    </div>
  );
}

// ── Problem, can't come, flight ────────────────────────────

const PROBLEMS: ProblemCategory[] = ["LEAVE_MISSING", "TRAINING_WRONG", "SHIFT_WRONG", "HOURS_CONCERN", "OTHER"];

function ProblemSheet({ ack, disabled, onClose }: Common & { ack: RosterAck }) {
  const t = useTranslations("RosterPlatform.myWork.problem");
  const [category, setCategory] = useState<ProblemCategory>("SHIFT_WRONG");
  const [dates, setDates] = useState<string[]>([]);
  const [text, setText] = useState("");
  const showError = useRequestError();
  const write = useRequestWrite(() => api.reportProblem(ack.periodId, { version: ack.version, dates, category, text: text.trim() }));
  return (
    <div className="space-y-3">
      <Field label={t("category")}><select value={category} onChange={(e) => setCategory(e.target.value as ProblemCategory)} className={cn(fieldClass, "h-11")}>{PROBLEMS.map((p) => <option key={p} value={p}>{t(`categories.${p}`)}</option>)}</select></Field>
      <Field label={t("dates")}><input type="date" min={monthStart(ack.periodLabel)} max={monthEnd(ack.periodLabel)} value="" onChange={(e) => e.target.value && setDates((d) => Array.from(new Set([...d, e.target.value])).sort())} className={cn(fieldClass, "h-11")} /></Field>
      {dates.length > 0 && <p className="flex flex-wrap gap-1">{dates.map((d) => <button key={d} type="button" aria-label={t("removeDate", { date: dateText(d) })} onClick={() => setDates((x) => x.filter((y) => y !== d))} className="min-h-11 rounded-full border border-border px-3">{dateText(d)} ×</button>)}</p>}
      <Field label={t("text")} required><textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} className={cn(fieldClass, "h-auto py-2")} /></Field>
      <Button type="button" className={big} disabled={disabled || !text.trim() || write.isPending} onClick={() => write.mutate(undefined, { onSuccess: () => (toast.success(t("sent")), onClose()), onError: showError })}>{t("send")}</Button>
    </div>
  );
}

function DeclineSheet({ notificationId, disabled, onClose }: Common & { notificationId: number }) {
  const t = useTranslations("RosterPlatform.myWork.decline");
  const [text, setText] = useState("");
  const showError = useRequestError();
  const write = useRequestWrite(() => api.ackNotification(notificationId, "DECLINE", text.trim()));
  return (
    <div className="space-y-3">
      <Field label={t("reason")} required><textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} className={cn(fieldClass, "h-auto py-2")} /></Field>
      <Button type="button" color="destructive" className={big} disabled={disabled || !text.trim() || write.isPending} onClick={() => write.mutate(undefined, { onSuccess: () => (toast.success(t("sent")), onClose()), onError: showError })}>{t("send")}</Button>
    </div>
  );
}

function FlightSheet({ work, flight: f }: { work: MyWork; flight: MyFlight }) {
  const t = useTranslations("RosterPlatform.myWork.flight");
  const time = (v: string) => formatStationTime(v, work.me.timezone);
  const rows: [string, string | undefined][] = [[t("time"), `${time(f.startAt)} – ${time(f.endAt)}`], [t("role"), f.role], [t("aircraft"), [f.aircraftTypeCode, f.registration].filter(Boolean).join(" · ")], [t("bay"), f.bay], [t("team"), f.teammates.map((m) => `${m.shortName} (${m.role})`).join(", ") || t("alone")]];
  return (
    <div className="space-y-2">
      <p className="text-base font-semibold">{flightName(f)}</p>
      <dl className="space-y-2">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex gap-3"><dt className="w-24 shrink-0 text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}</dl>
    </div>
  );
}
