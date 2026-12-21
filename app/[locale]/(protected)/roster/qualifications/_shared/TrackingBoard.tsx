"use client";

/** Qualification Tracking (prototypes 35–35c): what expires, what it does to the roster, and telling the owner of the data. */
import { Fragment, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import * as api from "@/lib/api/roster-platform/staff/api";
import { useStaff, useStaffWrite } from "@/lib/api/roster-platform/staff/hooks";
import type * as T from "@/lib/api/roster-platform/staff/types";
import { addDays, addMonths, isDate, monthEnd, monthLabel, rangeLabel } from "@/lib/roster/schedule/grid";
import { Notice, Segmented } from "../../schedule/_shared/common";
import { DataTable, Tag, type Tone } from "../../settings/_shared/common";
import { EmptyState, Loaded, NotifyButton, PersonLink, Sources, StatCards, TabBar, dateParams, fieldClass, fullDay, useCanNotify, useLabel, useQualName, useStaffError, useStationScope, useTab } from "../../staff/_shared/common";
import { StaffDrawer } from "../../staff/_shared/StaffDrawer";
import { toast } from "sonner";

const TABS = ["expiring", "recency", "training", "pending"] as const;

export function TrackingBoard() {
  const t = useTranslations("RosterPlatform.staff.tracking");
  const tc = useTranslations("RosterPlatform.staff");
  const tab = useTab(TABS);
  const { station, today } = useStationScope();
  const [position, setPosition] = useState<"ALL" | T.Position>("ALL");
  const f: T.TrackingFilter = { stationCode: station, positions: position === "ALL" ? [] : [position] };
  const summary = useStaff(["tracking-summary", f], () => api.getTrackingSummary(f), { keep: true });
  const s = summary.data;
  const counts = { expiring: s?.tabs.expiring, recency: s?.tabs.recency, training: s?.tabs.trainingPlan, pending: s?.tabs.pending };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{t("hint")}</p>
        <Segmented label={tc("col.position")} value={position} onChange={setPosition} options={[{ value: "ALL", label: "CS + Mech" }, { value: "CS", label: "CS" }, { value: "MECH", label: "Mech" }]} />
      </div>
      <TabBar label={tc("tabsLabel")} value={tab} tabs={TABS.map((v) => ({ value: v, label: t(`tab.${v}`), count: counts[v] }))} />
      <Loaded q={summary} rows={2}>{(d) => <Cards tab={tab} s={d} />}</Loaded>
      {tab === "expiring" && <Expiring f={f} />}
      {tab === "recency" && <Recency f={f} today={today} mro={!!s?.recencyCards.mroConnected} />}
      {tab === "training" && <Training f={f} today={today} />}
      {tab === "pending" && <Pending f={f} />}
      <p className="text-xs text-muted-foreground">{t(`foot.${tab}`)}</p>
      {s && <Sources list={s.sources} />}
      <StaffDrawer />
    </div>
  );
}

function Cards({ tab, s }: { tab: (typeof TABS)[number]; s: T.TrackingSummary }) {
  const t = useTranslations("RosterPlatform.staff.tracking.card");
  const { expiringCards: e, recencyCards: r, trainingCards: n, pendingCards: p } = s;
  const red = (v: number) => (v ? ("red" as const) : undefined);
  const amber = (v: number) => (v ? ("amber" as const) : undefined);
  if (tab === "expiring") return <StatCards items={[{ label: t("expired"), value: e.expired, hint: t("expiredHint", { count: e.expiredNotRenewed }), tone: red(e.expired) }, { label: t("in30"), value: e.within30, hint: t("in30Hint", { count: e.within30AffectingRoster }), tone: amber(e.within30) }, { label: t("in90"), value: e.within31to90, hint: t("in90Hint", { count: e.within31to90Registered }) }, { label: t("shifts"), value: e.shiftsAfterExpiry, hint: t("shiftsHint"), tone: amber(e.shiftsAfterExpiry) }]} />;
  if (tab === "recency") return <StatCards items={[{ label: t("near"), value: r.nearLapse, hint: t("nearHint", { count: r.horizonMonths }), tone: amber(r.nearLapse) }, { label: t("lapsed"), value: r.lapsed, tone: red(r.lapsed) }, { label: t("riskiest"), value: r.riskiestType?.aircraftTypeCode ?? "—", hint: t("riskiestHint") }, { label: t("boosted"), value: r.boosted, hint: t("boostedHint") }]} />;
  if (tab === "training") return <StatCards items={[{ label: t("sessions"), value: n.sessions, hint: rangeLabel(n.fromDate, n.toDate) }, { label: t("days"), value: n.staffDaysOut, hint: t("daysHint") }, { label: t("clashes"), value: n.clashes, hint: t("clashesHint"), tone: amber(n.clashes) }, { label: t("unregistered"), value: n.notRegistered, hint: t("unregisteredHint"), tone: amber(n.notRegistered) }]} />;
  return <StatCards items={[{ label: t("waiting"), value: p.total, hint: t("waitingHint") }, { label: t("over14"), value: p.over14Days, tone: red(p.over14Days) }, { label: t("excel"), value: p.fromExcel, hint: t("excelHint") }, { label: t("lms"), value: p.fromLms }]} />;
}

function Person({ s }: { s: T.TrackedStaff }) {
  return <><PersonLink id={s.staffId}>{s.shortName}</PersonLink><span className="block text-xs text-muted-foreground">{[s.employeeNo, s.currentStationCode].filter(Boolean).join(" · ")}</span></>;
}

// ── 35 expiring ────────────────────────────────────────────

const RENEWAL: Record<T.RenewalStatus, Tone> = { NOT_REGISTERED: "red", REGISTERED: "green", SUBMITTED: "blue", NOT_RENEWING: "grey", PENDING_ASSESSMENT: "blue" };
function Expiring({ f }: { f: T.TrackingFilter }) {
  const t = useTranslations("RosterPlatform.staff.tracking");
  const tc = useTranslations("RosterPlatform.staff");
  const name = useQualName();
  const renewal = useLabel("renewal");
  const impact = useLabel("tracking.impact");
  const q = useStaff(["expiring", f], () => api.searchExpiring(f), { keep: true });
  return (
    <Loaded q={q} rows={8}>
      {(list) => !list.length ? <EmptyState>{t("noExpiring")}</EmptyState> : (
        <DataTable head={[tc("col.name"), tc("col.item"), tc("col.expires"), t("owner"), t("renewal"), t("impactCol"), t("action")]}>
          {(["EXPIRED", "WITHIN_30", "WITHIN_31_90"] as const).map((b) => {
            const rows = list.filter((r) => r.bucket === b);
            return rows.length ? (
              <Fragment key={b}>
                <tr className="bg-muted/40"><td colSpan={7} className={cn("text-xs font-semibold", b === "EXPIRED" && "text-red-800")}>{t(`bucket.${b}`)} · {t("items", { count: rows.length })}</td></tr>
                {rows.map((r) => (
                  <tr key={r.qualification.id}>
                    <td><Person s={r.staff} /></td>
                    <td>{name(r.qualification)}</td>
                    <td className="whitespace-nowrap">{fullDay(r.qualification.validTo)}</td>
                    <td>{[...r.ownerRoles.map((o) => tc(`owner.${o}`)), r.customerOwner].filter(Boolean).join(" · ")}</td>
                    <td><Tag tone={RENEWAL[r.renewal.status]}>{renewal(r.renewal.status)}{r.renewal.sessionDate ? ` ${fullDay(r.renewal.sessionDate)}` : ""}</Tag></td>
                    <td>{impact(r.rosterImpact.code, r.rosterImpact.params)}</td>
                    <td>{r.suggestedNotice ? <NotifyButton stationCode={r.staff.currentStationCode} state={r.noticeState} {...r.suggestedNotice} targets={[{ refType: "QUALIFICATION", refId: r.qualification.id, staffId: r.staff.staffId }]} items={[`${r.staff.shortName} · ${name(r.qualification)} · ${fullDay(r.qualification.validTo)}`]} /> : "—"}</td>
                  </tr>
                ))}
              </Fragment>
            ) : null;
          })}
        </DataTable>
      )}
    </Loaded>
  );
}

// ── 35a recency ────────────────────────────────────────────

const RECENCY: Record<T.RecencyRow["status"], Tone> = { NEAR_LAPSE: "amber", WATCH: "blue", LAPSED: "red", OK: "green" };
function Recency({ f, today, mro }: { f: T.TrackingFilter; today: string; mro: boolean }) {
  const t = useTranslations("RosterPlatform.staff.tracking");
  const tc = useTranslations("RosterPlatform.staff");
  const suggest = useLabel("tracking.suggestion");
  const onError = useStaffError();
  const q = useStaff(["recency", f], () => api.searchRecency(f), { keep: true });
  const add = useStaffWrite(api.addBoost);
  const remove = useStaffWrite(api.removeBoost);
  const busy = add.isPending || remove.isPending;
  // A boost lasts until the end of next month
  const until = monthEnd(addMonths(`${today.slice(0, 7)}-01`, 1));
  return (
    <div className="space-y-3">
      {!mro && <Notice>{t("noMro")}</Notice>}
      <Loaded q={q} rows={6}>
        {(list) => !list.length ? <EmptyState>{t("noRecency")}</EmptyState> : (
          <DataTable head={[tc("col.name"), t("type"), t("lastWorked"), t("monthsCol"), tc("col.status"), t("suggestionCol"), t("action")]}>
            {list.map((r) => (
              <tr key={`${r.staff.staffId}${r.aircraftTypeCode}`}>
                <td><Person s={r.staff} /></td>
                <td>{r.aircraftTypeCode}</td>
                <td className="whitespace-nowrap">{r.lastWorkedMonth ? monthLabel(`${r.lastWorkedMonth}-01`) : "—"}</td>
                <td className="min-w-36">
                  <span className="relative block h-2.5 rounded bg-muted" aria-hidden="true"><span className={cn("absolute inset-y-0 left-0 rounded", r.monthsWorked < r.thresholdMonths ? "bg-red-500" : r.status === "OK" ? "bg-emerald-500" : "bg-amber-500")} style={{ width: `${Math.min(100, (r.monthsWorked / r.windowMonths) * 100)}%` }} /><span className="absolute -inset-y-0.5 w-0.5 bg-black" style={{ left: `${(r.thresholdMonths / r.windowMonths) * 100}%` }} /></span>
                  <span className="text-xs">{tc("months", { worked: r.monthsWorked, window: r.windowMonths })} · {t("needs", { count: r.thresholdMonths })}</span>
                  {r.historyStartsAt && <span className="block text-xs text-muted-foreground">{t("partial", { date: fullDay(r.historyStartsAt) })}</span>}
                </td>
                <td><Tag tone={RECENCY[r.status]}>{t(`recency.${r.status}`)}</Tag>{r.lapseMonth && <span className="block text-xs text-muted-foreground">{t("lapses", { month: monthLabel(`${r.lapseMonth}-01`) })}</span>}</td>
                <td>{suggest(r.suggestion.code, dateParams(r.suggestion.params))}</td>
                <td><BoostAction row={r} busy={busy} onAdd={() => add.mutate({ staffId: r.staff.staffId, aircraftTypeCode: r.aircraftTypeCode, engineCode: null, until, reason: { code: "RECENCY", text: `${r.monthsWorked}/${r.windowMonths}` } }, { onSuccess: () => toast.success(t("boostSent")), onError: (e) => { onError(e); void q.refetch(); } })} onRemove={() => remove.mutate(r.boost!.boostId, { onSuccess: () => toast.success(t("boostRemoved")), onError })} /></td>
              </tr>
            ))}
          </DataTable>
        )}
      </Loaded>
    </div>
  );
}
function BoostAction({ row, busy, onAdd, onRemove }: { row: T.RecencyRow; busy: boolean; onAdd: () => void; onRemove: () => void }) {
  const t = useTranslations("RosterPlatform.staff.tracking");
  const can = useCanNotify(row.staff.currentStationCode, ["PLANNER"]);
  if (row.boost) return <span className="space-y-1"><span className="block text-xs">{t("boostUntil", { date: fullDay(row.boost.until) })}</span>{can && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onRemove}>{t("boostRemove")}</Button>}</span>;
  return can ? <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onAdd}>{t("boost")}</Button> : <>—</>;
}

// ── 35b training plan ──────────────────────────────────────

function Training({ f, today }: { f: T.TrackingFilter; today: string }) {
  const t = useTranslations("RosterPlatform.staff.tracking");
  const tc = useTranslations("RosterPlatform.staff");
  const course = useLabel("training");
  const clash = useLabel("tracking.clash");
  const suggest = useLabel("tracking.suggestion");
  const [range, setRange] = useState({ from: today, to: addDays(today, 180) });
  const valid = isDate(range.from) && isDate(range.to) && range.from <= range.to;
  const q = useStaff(["training-plan", f, range], () => api.searchTrainingPlan(f, range.from, range.to), { keep: true, enabled: valid });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {(["from", "to"] as const).map((k) => <label key={k} className="flex items-center gap-1.5">{t(k)}<input type="date" value={range[k]} onChange={(e) => setRange({ ...range, [k]: e.target.value })} className={`${fieldClass} !w-auto`} /></label>)}
        {!valid && <span className="text-red-700">{t("badRange")}</span>}
      </div>
      <Loaded q={q} rows={6}>
        {(d) => (
          <div className="space-y-4">
            {!d.items.length ? <EmptyState>{t("noSessions")}</EmptyState> : (
              <DataTable head={[t("course"), t("session"), t("attendees"), t("clashCol"), t("suggestionCol"), t("action")]}>
                {d.items.map((r) => {
                  const s = r.session;
                  return (
                    <tr key={s.sessionId}>
                      <td><span className="font-medium">{course(s.courseCode)}</span> <Tag>{t(`courseKind.${s.courseKind}`)}</Tag><span className="block text-xs text-muted-foreground">{s.stationCode}</span></td>
                      <td className="whitespace-nowrap">{s.startDate === s.endDate ? fullDay(s.startDate) : rangeLabel(s.startDate, s.endDate)}</td>
                      <td>
                        <Popover>
                          <PopoverTrigger className="font-medium text-primary hover:underline">{t("people", { count: r.attendeeCount })}</PopoverTrigger>
                          <PopoverContent className="w-56 p-3"><ul className="max-h-60 space-y-1 overflow-y-auto text-sm">{r.attendees.map((a) => <li key={a.staffId} className="flex justify-between gap-2"><PersonLink id={a.staffId}>{a.shortName}</PersonLink><span className="text-xs text-muted-foreground">{t(`booking.${a.bookingStatus}`)}</span></li>)}</ul></PopoverContent>
                        </Popover>
                        <span className="block text-xs text-muted-foreground">{t("daysOut", { count: r.staffDaysOut })}</span>
                      </td>
                      <td>{r.clash ? <Tag tone={r.clash.code === "STATION_SHORTAGE" ? "red" : "amber"}>{clash(r.clash.code, r.clash.params)}</Tag> : t("noClash")}</td>
                      <td>{r.suggestion ? suggest(r.suggestion.code, dateParams(r.suggestion.params)) : "—"}</td>
                      <td>{r.clash ? <NotifyButton stationCode={s.stationCode} roles={["PLANNER", "STATION_MANAGER"]} state={r.noticeState} ownerRole="TRAINING" topic="TRAINING_SESSION_CLASH" targets={[{ refType: "TRAINING_SESSION", refId: s.sessionId }]} items={[`${course(s.courseCode)} · ${fullDay(s.startDate)}`]} /> : "—"}</td>
                    </tr>
                  );
                })}
              </DataTable>
            )}
            {d.unregistered.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">{t("unregisteredTitle")}</h3>
                <DataTable head={[tc("col.name"), t("course"), tc("col.expires"), t("nextSession"), t("action")]}>
                  {d.unregistered.map((r) => <tr key={r.qualificationId}><td><Person s={r.staff} /></td><td>{course(r.trainingCode)}</td><td className="whitespace-nowrap">{fullDay(r.validTo)}</td><td className="whitespace-nowrap">{r.nextSessionStart ? fullDay(r.nextSessionStart) : t("noNext")}</td><td><NotifyButton stationCode={r.staff.currentStationCode} roles={["PLANNER", "STATION_MANAGER"]} state={r.noticeState} ownerRole="TRAINING" topic="REQUEST_TRAINING_ENROLMENT" targets={[{ refType: "QUALIFICATION", refId: r.qualificationId, staffId: r.staff.staffId }]} items={[`${r.staff.shortName} · ${course(r.trainingCode)}`]} /></td></tr>)}
                </DataTable>
              </section>
            )}
          </div>
        )}
      </Loaded>
    </div>
  );
}

// ── 35c pending ────────────────────────────────────────────

const REMIND = ["PLANNER", "STATION_MANAGER"] as const;
function Pending({ f }: { f: T.TrackingFilter }) {
  const t = useTranslations("RosterPlatform.staff.tracking");
  const tc = useTranslations("RosterPlatform.staff");
  const kind = useLabel("kind");
  const effect = useLabel("effect");
  const origin = useLabel("origin");
  const can = useCanNotify(f.stationCode || null, [...REMIND]);
  const [picked, setPicked] = useState<number[]>([]);
  const q = useStaff(["pending", f], () => api.searchPending(f), { keep: true });
  const who = (r: T.PendingRow) => r.staff?.shortName ?? r.employeeNo;
  const what = (r: T.PendingRow) => [kind(r.item.kind), r.item.code ?? r.item.stationCode].filter(Boolean).join(" ");
  const send = (rows: T.PendingRow[]) => ({ topic: "PENDING_CONFIRMATION" as const, targets: rows.map((r) => ({ refType: r.refType, refId: r.pendingId, staffId: r.staff?.staffId })), items: rows.map((r) => `${who(r)} · ${what(r)}`) });
  return (
    <Loaded q={q} rows={6}>
      {(list) => {
        const chosen = list.filter((r) => picked.includes(r.pendingId));
        if (!list.length) return <EmptyState>{t("noPending")}</EmptyState>;
        return (
          <div className="space-y-2">
            {chosen.length > 0 && <div className="flex flex-wrap gap-2">{(["QA", "TRAINING", "HR"] as const).map((o) => { const rows = chosen.filter((r) => r.ownerRole === o); return rows.length ? <NotifyButton key={`${o}${rows.map((r) => r.pendingId).join()}`} stationCode={f.stationCode || null} roles={[...REMIND]} ownerRole={o} {...send(rows)} label={t("remindMany", { owner: tc(`owner.${o}`), count: rows.length })} onSent={() => setPicked(picked.filter((id) => !rows.some((r) => r.pendingId === id)))} /> : null; })}</div>}
            <DataTable head={[...(can ? [<span key="x" className="sr-only">{t("select")}</span>] : []), tc("col.name"), tc("col.item"), t("originCol"), t("waitingFor"), t("waitingDays"), t("effectCol"), t("action")]}>
              {list.map((r) => (
                <tr key={r.pendingId}>
                  {can && <td><input type="checkbox" className="accent-primary" aria-label={`${t("select")} ${who(r)} ${what(r)}`} checked={picked.includes(r.pendingId)} onChange={(e) => setPicked(e.target.checked ? [...picked, r.pendingId] : picked.filter((x) => x !== r.pendingId))} /></td>}
                  <td>{r.staff ? <Person s={r.staff} /> : t("noName", { no: r.employeeNo })}</td>
                  <td>{what(r)}</td>
                  <td>{origin(r.origin)}</td>
                  <td>{tc(`owner.${r.ownerRole}`)}</td>
                  <td className={cn("whitespace-nowrap", r.waitingDays > 14 && "font-semibold text-red-700")}>{t("daysCount", { count: r.waitingDays })}</td>
                  <td>{effect(r.effectWhilePending)}</td>
                  <td><NotifyButton stationCode={r.stationCode} roles={[...REMIND]} state={r.noticeState} ownerRole={r.ownerRole} {...send([r])} label={t("remind", { owner: tc(`owner.${r.ownerRole}`) })} /></td>
                </tr>
              ))}
            </DataTable>
          </div>
        );
      }}
    </Loaded>
  );
}
