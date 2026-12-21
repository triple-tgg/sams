"use client";

/** OT & hours (33a) and OT per person per month (33a-2, ?view=people). Hours only, never money. */
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useRosterAccess, useRosterContext } from "@/components/roster";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import * as api from "@/lib/api/roster-platform/reports/api";
import { useReport } from "@/lib/api/roster-platform/reports/hooks";
import type * as T from "@/lib/api/roster-platform/reports/types";
import { addDays, dayMonth, hours, monthEnd } from "@/lib/roster/schedule/grid";
import { EmptyState, fieldClass } from "../../flights/_shared/AssignBits";
import { useFlightNav } from "../../flights/_shared/useFlightFilter";
import { Card, CancelButton, Field, Modal, Notice } from "../../schedule/_shared/common";
import { DataTable, Tag, useDateTime, type Tone } from "../../settings/_shared/common";
import { Loaded, Pager, StatCards, dateParams, useHref, useStationScope } from "../../staff/_shared/common";
import { CapBar, FilterBar, FreshLine, MAX_MONTHS, Num, Person, ReportFrame, ReportTable, ReportView, shortMonth, useReportFilter, useReportLabel } from "./common";
import { ExportDialog } from "./SaveDialogs";

const STATUS: Record<T.OtStatus, Tone> = { NORMAL: "green", NEAR_CAP: "amber", MISSING_REASON: "red" };
/** Personal hours need this permission at the station, or at every station when all are shown */
function useCanSeePeople() {
  const { me } = useRosterContext();
  const { station } = useStationScope();
  const access = useRosterAccess(station || null);
  return station ? access.can("REPORT_PERSONAL_VIEW") : !!me?.permissions.some((p) => p.code === "REPORT_PERSONAL_VIEW");
}

export function OtPage() {
  const people = useSearchParams().get("view") === "people";
  const can = useCanSeePeople();
  const t = useTranslations("RosterPlatform.staff");
  if (people) return can ? <OtPeople /> : <EmptyState>{t("noAccess")}</EmptyState>;
  return <OtReport />;
}

function OtReport() {
  const t = useTranslations("RosterPlatform.reports");
  const cause = useReportLabel("cause");
  const nav = useFlightNav();
  const href = useHref();
  const { stationCode } = useRosterContext();
  const canPeople = useCanSeePeople();
  const requests = useMenuPermission(MENU.ROSTER_REQUESTS).canView;
  const state = useReportFilter(["team", "position"]);
  const { filter } = state;
  const q = useReport(["ot", filter], () => api.getOt(filter), { enabled: state.valid, keep: true });
  const links = requests ? { OT_WITHOUT_REASON: href(`/roster/requests?type=OT&station=${stationCode ?? ""}`) } : undefined;
  return (
    <ReportView slug="ot" code="OT_HOURS" kinds={["team", "position"]} state={state} q={q} trend={{ format: hours }} kpiLinks={links}>
      {(d) => (
        <>
          <Card title={t("causes")}>
            <ul className="space-y-1.5 text-sm">
              {d.causes.map((c) => (
                <li key={c.causeCode} className="grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)_6rem] items-center gap-3">
                  <span>{cause(c.causeCode)}</span>
                  <span className="h-2.5 rounded bg-muted" aria-hidden="true"><span className="block h-full rounded bg-primary/60" style={{ width: `${c.pct}%` }} /></span>
                  <span className="text-right tabular-nums">{c.pct}% · {hours(c.minutes)} h</span>
                </li>
              ))}
            </ul>
          </Card>
          <ReportTable title={t("topOt")} hint={t("topOtHint")} action={canPeople && <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => nav({ view: "people" })}>{t("openPeople")}</button>} head={[[t("col.name")], [t("col.otTotal"), true], [t("col.ot7")], [t("col.netWeek"), true], [t("col.duty7")], [t("col.mainCause")], [t("col.status")]]}>
            {!d.topPersons.length && <tr><td colSpan={7}><EmptyState>{t("noData")}</EmptyState></td></tr>}
            {d.topPersons.map((p) => (
              <tr key={p.staffId}>
                <td>{canPeople ? <button type="button" className="font-medium text-primary hover:underline" onClick={() => nav({ view: "people", staff: String(p.staffId) })}>{p.shortName}</button> : <span className="font-medium">{p.shortName}</span>}<span className="ml-1.5 text-xs text-muted-foreground">{p.stationCode} · {t(`filter.pos.${p.position}`)}</span></td>
                <Num>{hours(p.otTotalMin)}</Num>
                <td><CapBar value={p.maxOt7dMin} cap={p.otCap7dMin} near={p.status === "NEAR_CAP"} /></td>
                <Num>{hours(p.maxNetWeekMin)}</Num>
                <td><CapBar value={p.maxDuty7dMin} cap={p.dutyCap7dMin} near={p.status === "NEAR_CAP"} /></td>
                <td>{p.mainCauses.map((c) => cause(c)).join(", ") || "—"}</td>
                <td><Tag tone={STATUS[p.status]}>{t(`ot.${p.status}`)}</Tag></td>
              </tr>
            ))}
          </ReportTable>
        </>
      )}
    </ReportView>
  );
}

// ── Person × month ─────────────────────────────────────────

const SIZE = 25;
function OtPeople() {
  const t = useTranslations("RosterPlatform.reports");
  const params = useSearchParams();
  const nav = useFlightNav();
  const perm = useMenuPermission(MENU.ROSTER_REPORTS);
  const { station } = useStationScope();
  const access = useRosterAccess(station || null);
  const state = useReportFilter(["team", "position"]);
  const { filter, valid } = state;
  const { period, ...rest } = filter;
  const page = Math.max(1, Number(params.get("page")) || 1);
  const staff = Number(params.get("staff")) || 0;
  const [payroll, setPayroll] = useState(false);
  const q = useReport(["ot-people", filter, page], () => api.getOtByPerson(filter, page, SIZE), { enabled: valid, keep: true });
  const canHr = perm.canExport && (["HR", "PLANNER", "STATION_MANAGER"] as const).some((r) => access.hasRole(r));
  const h = (v: number | null) => (v === null ? "—" : `${hours(v)} h`);
  const reason = (r: string) => t(`excluded.${r}`);
  return (
    <ReportFrame slug="ot" code="OT_BY_PERSON" exportFilter={valid ? filter : null} relativeFilter={rest} filters={<><button type="button" className="mr-2 text-sm font-medium text-primary hover:underline" onClick={() => nav({ view: null, staff: null, page: null })}>‹ {t("backToOt")}</button><FilterBar filter={filter} kinds={["team", "position"]} airlines={[]} />{canHr && <Button type="button" size="md" variant="outline" onClick={() => setPayroll(true)}>{t("payroll.open")}</Button>}</>}>
      {!valid ? <Notice tone="warn">{t("badPeriod", { max: MAX_MONTHS })}</Notice> : (
        <Loaded q={q} rows={8}>
          {(d) => {
            const s = d.stats;
            const split = (x: { CS: number | null; MECH: number | null }) => [x.CS !== null && `CS ${hours(x.CS)}`, x.MECH !== null && `Mech ${hours(x.MECH)}`].filter(Boolean).join(" · ");
            const foot = (label: string, v: { all: number; CS: number | null; MECH: number | null }) => <tr className="bg-muted/40 font-medium"><td className="sticky left-0 bg-muted">{label}</td><td colSpan={d.months.length + 5}>{h(v.all)} <span className="font-normal text-muted-foreground">{split(v)}</span></td></tr>;
            return (
              <div className="space-y-4">
                <StatCards items={[
                  { label: t("stat.net"), value: h(s.netMin.mean.all), hint: split(s.netMin.mean) },
                  { label: t("stat.duty"), value: h(s.dutyMin.mean.all), hint: split(s.dutyMin.mean) },
                  { label: t("stat.ot"), value: h(s.otMin.mean.all), hint: split(s.otMin.mean) },
                  { label: t("stat.median"), value: h(s.otMin.median.all), hint: split(s.otMin.median) },
                  { label: t("stat.people"), value: s.countedPersons, hint: t("stat.left", { count: s.excluded.length }) },
                ]} />
                <div className={cn("grid items-start gap-4", staff > 0 && "xl:grid-cols-[minmax(0,1fr)_24rem]")}>
                  <div className="min-w-0">
                    <ReportTable title={t("otPeople")} hint={t("otPeopleHint")} head={[[t("col.name")], ...d.months.map((m): [string, boolean] => [`${shortMonth(m)}${d.meta.partialPeriod?.month === m ? "*" : ""}`, true]), [t("col.total"), true], [t("col.plannedSplit"), true], [t("col.net6"), true], [t("col.ot7Short"), true], [t("col.status")]]}>
                      {!d.rows.length && <tr><td colSpan={d.months.length + 6}><EmptyState>{t("noData")}</EmptyState></td></tr>}
                      {d.rows.map((r) => (
                        <tr key={r.staffId} className={cn(staff === r.staffId && "bg-primary/5")}>
                          <td className="sticky left-0 bg-card"><button type="button" aria-pressed={staff === r.staffId} className="font-medium text-primary hover:underline" onClick={() => nav({ staff: staff === r.staffId ? null : String(r.staffId) })}>{r.shortName}</button><span className="block text-xs text-muted-foreground">{r.employeeNo} · {t(`filter.pos.${r.position}`)}</span></td>
                          {r.perMonth.map((m) => <Num key={m.month} className={cn(m.aboveAverage && "font-semibold text-orange-700")}>{hours(m.otMin)}</Num>)}
                          <Num className="font-semibold">{hours(r.otTotalMin)}</Num>
                          <Num>{hours(r.otPlannedMin)} / {hours(r.otUnplannedMin)}</Num>
                          <Num>{hours(r.net6mMin)} <span className="text-xs text-muted-foreground">{r.net6mVsStationAvgPct > 0 ? "+" : ""}{r.net6mVsStationAvgPct}%</span></Num>
                          <Num>{hours(r.maxOt7dMin)}</Num>
                          <td><Tag tone={STATUS[r.status]}>{t(`ot.${r.status}`)}</Tag></td>
                        </tr>
                      ))}
                      {d.rows.length > 0 && foot(t("stat.meanRow"), s.otMin.mean)}
                      {d.rows.length > 0 && foot(t("stat.medianRow"), s.otMin.median)}
                    </ReportTable>
                    <Pager page={page} size={SIZE} total={d.total} onPage={(p) => nav({ page: String(p) })} />
                  </div>
                  {staff > 0 && <OtDetail id={staff} period={period} onClose={() => nav({ staff: null })} />}
                </div>
                {s.excluded.length > 0 && <p className="text-xs text-muted-foreground">{t("notCounted")} {s.excluded.map((x) => `${x.shortName} (${reason(x.reason)})`).join(", ")}</p>}
                <FreshLine meta={d.meta} />
              </div>
            );
          }}
        </Loaded>
      )}
      {payroll && <PayrollDialog station={station} positions={filter.positions ?? []} onClose={() => setPayroll(false)} />}
    </ReportFrame>
  );
}

const SENT: Record<T.OtRecord["humanOsExport"]["status"], Tone> = { PENDING: "amber", SENT: "green", FAILED: "red", BLOCKED_NO_REASON: "red" };
function OtDetail({ id, period, onClose }: { id: number; period: T.ReportFilter["period"]; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.reports");
  const kind = useReportLabel("otKind");
  const cause = useReportLabel("cause");
  const role = useTranslations("RosterPlatform.settings.roleName");
  // The server gives at most 12 months of one person
  const to = monthEnd(`${period.to}-01`);
  const from = [`${period.from}-01`, addDays(to, -364)].sort()[1];
  const q = useReport(["ot-person", id, from, to], () => api.getOtPerson(id, from, to));
  return (
    <aside className="space-y-4 max-xl:order-first rounded-lg border border-primary/40 p-4" aria-label={t("detail.title")}>
      <Loaded q={q} rows={5}>
        {(d) => {
          const top = Math.max(d.caps.ot7dMin, ...d.weekly.map((w) => w.otMin)) * 1.08;
          return (
            <div className="space-y-4 text-sm">
              <div className="flex items-start justify-between gap-2"><div><div className="text-base font-semibold"><Person id={id} name={d.staff.nameEn} /></div><div className="text-xs text-muted-foreground">{d.staff.employeeNo} · {d.staff.stationCode}</div></div><Button type="button" size="sm" variant="outline" color="secondary" onClick={onClose}>{t("detail.close")}</Button></div>
              <section>
                <h3 className="font-semibold">{t("detail.weekly")}</h3>
                <p className="text-xs text-muted-foreground">{t("detail.line", { cap: hours(d.caps.ot7dMin) })}</p>
                {!d.weekly.length ? <p className="py-3 text-muted-foreground">{t("noData")}</p> : (
                  <>
                    <div className="relative mt-2 h-28 border-b border-border">
                      <div className="absolute inset-x-0 border-t-2 border-dashed border-red-700" style={{ bottom: `${(d.caps.ot7dMin / top) * 100}%` }} aria-hidden="true" />
                      <ul className="flex h-full items-end gap-1.5">{d.weekly.map((w) => <li key={w.weekStart} title={`${dayMonth(w.weekStart)}: ${hours(w.otMin)} h`} className="flex h-full flex-1 flex-col justify-end text-center text-xs tabular-nums"><span className="sr-only">{dayMonth(w.weekStart)}</span>{hours(w.otMin)}<span className={cn("block shrink-0 rounded-t", w.otMin >= d.caps.ot7dMin * 0.83 ? "bg-orange-500" : "bg-primary/60")} style={{ height: `${(w.otMin / top) * 85}%` }} aria-hidden="true" /></li>)}</ul>
                    </div>
                    <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{dayMonth(d.weekly[0].weekStart)}</span><span>{dayMonth(d.weekly[d.weekly.length - 1].weekStart)}</span></div>
                  </>
                )}
              </section>
              <ul className="space-y-1">
                <li>{t("detail.maxOt")} <b className="tabular-nums">{hours(d.maxOt7d.valueMin)} / {hours(d.caps.ot7dMin)} h</b> · {dayMonth(d.maxOt7d.windowFrom)} – {dayMonth(d.maxOt7d.windowTo)}</li>
                <li>{t("detail.maxDuty")} <b className="tabular-nums">{hours(d.maxDuty7d.valueMin)} / {hours(d.caps.duty7dMin)} h</b> · {dayMonth(d.maxDuty7d.windowFrom)} – {dayMonth(d.maxDuty7d.windowTo)}</li>
                {d.caps.monthlyOtCapMin !== null && <li>{t("detail.monthCap", { cap: hours(d.caps.monthlyOtCapMin) })}</li>}
                {d.caps.yearlyOtCapMin !== null && <li>{t("detail.yearCap", { cap: hours(d.caps.yearlyOtCapMin) })}</li>}
              </ul>
              <section>
                <h3 className="font-semibold">{t("detail.records")}</h3>
                {!d.otRecords.length && <p className="text-muted-foreground">{t("noData")}</p>}
                <ul className="divide-y divide-border">
                  {d.otRecords.map((r) => (
                    <li key={r.otRecordId} className="flex items-start justify-between gap-2 py-2">
                      <span className="w-14 shrink-0 tabular-nums text-muted-foreground">{dayMonth(r.date)}</span>
                      <span className="min-w-0 flex-1">{kind(r.kind)} {r.shiftCode} · +{hours(r.netMinutes)} h{r.flightRef && ` · ${r.flightRef.label}`}<span className="block text-xs text-muted-foreground">{[t(r.planned ? "detail.planned" : "detail.unplanned"), r.causeCode ? cause(r.causeCode) : t("detail.noReason"), r.approver && t("detail.approvedBy", { role: role.has(r.approver.role) ? role(r.approver.role) : r.approver.role })].filter(Boolean).join(" · ")}</span></span>
                      <Tag tone={SENT[r.humanOsExport.status]}>{t(`sent.${r.humanOsExport.status}`)}</Tag>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          );
        }}
      </Loaded>
    </aside>
  );
}

/** What HR will get for one pay cycle (R-05, R-06), then the file (R-14) */
function PayrollDialog({ station, positions, onClose }: { station: string; positions: T.Position[]; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.reports");
  const ex = useReportLabel("payroll.exception");
  const at = useDateTime();
  const { stations } = useRosterContext();
  const { today } = useStationScope();
  const country = stations.find((s) => s.code === station)?.countryCode ?? "TH";
  const cycles = useReport(["cycles", country, today.slice(0, 4)], () => api.getPayCycles(country, Number(today.slice(0, 4))));
  const [picked, setPicked] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const cycleId = picked ?? cycles.data?.find((c) => c.status === "OPEN")?.cycleId ?? cycles.data?.[0]?.cycleId ?? 0;
  const req = { cycleId, stationCodes: station ? [station] : [], positions };
  const q = useReport(["payroll", req], () => api.previewPayroll(req), { enabled: cycleId > 0, keep: true });
  if (exporting) return <ExportDialog code="HR_PAYROLL" filter={req} onClose={onClose} />;
  const names = new Map(q.data?.rows.map((r) => [r.staffId, r.nameEn]));
  return (
    <Modal wide title={t("payroll.title")} description={t("payroll.hint")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!q.data || q.isPlaceholderData} onClick={() => setExporting(true)}>{t("export")}</Button></>}>
      <Loaded q={cycles} rows={1}>
        {(list) => !list.length ? <EmptyState>{t("noData")}</EmptyState> : <Field label={t("payroll.cycle")}><select value={cycleId} onChange={(e) => setPicked(Number(e.target.value))} className={fieldClass}>{list.map((c) => <option key={c.cycleId} value={c.cycleId}>{dayMonth(c.from)} – {dayMonth(c.to)} {c.to.slice(0, 4)} · {t(`payroll.status.${c.status}`)}</option>)}</select></Field>}
      </Loaded>
      {cycleId > 0 && (
        <Loaded q={q} rows={5}>
          {(d) => (
            <div className="space-y-4">
              <StatCards items={[{ label: t("payroll.people"), value: d.summary.persons }, { label: t("payroll.ot"), value: `${hours(d.summary.otMin)} h`, hint: t("payroll.planned", { pct: d.summary.otPlannedPct }) }, { label: t("payroll.nights"), value: d.summary.nightShifts }, { label: t("payroll.exceptions"), value: d.summary.exceptionCount, tone: d.summary.exceptionCount ? "amber" : undefined }]} />
              {d.exceptions.length > 0 && <Notice tone="warn"><ul className="max-h-28 space-y-0.5 overflow-y-auto">{d.exceptions.map((e, i) => <li key={i}>{names.get(e.staffId) ?? e.staffId}: {ex(e.type, { ...dateParams(e.params), hours: hours(Number(e.params.actualMin) || 0) })}</li>)}</ul></Notice>}
              <div className="max-h-72 overflow-y-auto">
                <DataTable head={[t("col.name"), t("payroll.net"), t("payroll.duty"), t("payroll.ot"), t("col.plannedSplit"), t("col.holidays"), t("col.nights"), t("col.split")]}>
                  {d.rows.map((r) => <tr key={r.staffId}><td className="whitespace-nowrap">{r.nameEn}<span className="block text-xs text-muted-foreground">{r.employeeNo}</span></td><Num>{hours(r.netMin)}</Num><Num>{hours(r.dutyMin)}</Num><Num>{hours(r.otMin)}</Num><Num className="whitespace-nowrap">{hours(r.otPlannedMin)} / {hours(r.otUnplannedMin)}</Num><Num>{r.publicHolidayShifts}</Num><Num>{r.nightShifts}</Num><Num>{r.splitShifts}</Num></tr>)}
                </DataTable>
              </div>
              <p className="text-xs text-muted-foreground">{t("payroll.source", { time: at(d.source.syncedAt), version: d.source.rosterVersion })}</p>
            </div>
          )}
        </Loaded>
      )}
    </Modal>
  );
}
