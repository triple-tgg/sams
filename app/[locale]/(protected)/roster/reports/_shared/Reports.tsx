"use client";

/** Coverage & SLA (33), Fairness (33b), Fatigue (33c) and Qualifications (33d). */
import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useRosterContext } from "@/components/roster";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import * as api from "@/lib/api/roster-platform/reports/api";
import { useReport } from "@/lib/api/roster-platform/reports/hooks";
import type * as T from "@/lib/api/roster-platform/reports/types";
import { hours } from "@/lib/roster/schedule/grid";
import { Card } from "../../schedule/_shared/common";
import { Tag, type Tone } from "../../settings/_shared/common";
import { EmptyState, Loaded, Pager, fullDay, useHref, useQualName } from "../../staff/_shared/common";
import { Num, Person, ReportTable, ReportView, periodLabel, useReportFilter, useReportLabel } from "./common";

function usePlace() {
  const t = useTranslations("RosterPlatform");
  const { stationCode } = useRosterContext();
  return !stationCode || stationCode === "ALL" ? t("allStations") : stationCode;
}

export function CoverageReport() {
  const t = useTranslations("RosterPlatform.reports");
  const work = useReportLabel("workType");
  const place = usePlace();
  const href = useHref();
  const { stationCode } = useRosterContext();
  const flights = useMenuPermission(MENU.FLIGHT_ROSTER).canView;
  const cs = useMenuPermission(MENU.CERTIFYING_STAFF).canView;
  const state = useReportFilter(["airline", "position"]);
  const { filter } = state;
  const q = useReport(["coverage", filter], () => api.getCoverage(filter), { enabled: state.valid, keep: true });
  // The whole list for the airline picker, so picking one does not remove the others
  const every = useReport(["coverage", { ...filter, airlineCodes: undefined }], () => api.getCoverage({ ...filter, airlineCodes: undefined }), { enabled: state.valid && !!filter.airlineCodes });
  const airlines = (filter.airlineCodes ? every.data : q.data)?.byCustomer.map((r) => r.airlineCode) ?? [];
  const at = `station=${stationCode ?? ""}`;
  return (
    <ReportView slug="coverage" code="COVERAGE_SLA" kinds={["airline", "position"]} state={state} q={q} airlines={airlines} trend={{ format: (v) => `${v}%`, floor: 90, targetLabel: t("slaLine"), strong: (p) => p.target !== undefined && p.value >= p.target }} noteLinks={cs ? { CUSTOMER_BELOW_SLA_CONSECUTIVE: { href: href(`/roster/certifying-staff?${at}`), label: t("openCs") } } : undefined}>
      {(d) => (
        <>
          <ReportTable title={t("byCustomer", { place, period: periodLabel(filter.period) })} head={[[t("col.customer")], [t("col.stations")], [t("col.flights"), true], [t("col.manned"), true], [t("col.crsShort"), true], [t("col.delays"), true], [t("col.target"), true], [t("col.result")]]}>
            {!d.byCustomer.length && <tr><td colSpan={8}><EmptyState>{t("noData")}</EmptyState></td></tr>}
            {d.byCustomer.map((r) => (
              <tr key={r.airlineCode} className={cn(r.result === "BELOW" && "bg-red-50")}>
                <td title={r.airlineName}>{flights ? <Link href={href(`/roster/flights?airlines=${r.airlineCode}&${at}`)} className="font-medium text-primary hover:underline">{r.airlineCode}</Link> : <span className="font-medium">{r.airlineCode}</span>}</td>
                <td>{r.stationCodes.join(" · ")}</td>
                <Num>{r.flights.toLocaleString("en")}</Num>
                <Num className={cn("font-semibold", r.result === "BELOW" && "text-red-700")}>{r.fullyMannedPct}%</Num>
                <Num>{hours(r.crsShortMin)}</Num>
                <Num>{r.manpowerDelays}</Num>
                <Num>{r.slaTargetPct === null ? "—" : `${r.slaTargetPct}%`}</Num>
                <td><Tag tone={({ PASS: "green", BELOW: "red", NO_TARGET: "grey" } as const)[r.result]}>{t(`result.${r.result}`)}</Tag></td>
              </tr>
            ))}
          </ReportTable>
          <Card title={t("csAsMech.title")}>
            <p className="text-sm">{t("csAsMech.text", { now: d.csAsMech.totalThisMonth, before: d.csAsMech.totalPrevMonth })}</p>
            {d.csAsMech.totalThisMonth > 0 && <p className="text-sm text-muted-foreground">{[...d.csAsMech.byStation.map((s) => `${s.stationCode} ${s.count}`), ...d.csAsMech.byWorkType.map((w) => `${work(w.workType)} ${w.count}`)].join(" · ")}</p>}
          </Card>
        </>
      )}
    </ReportView>
  );
}

const FAIR: Record<T.FairnessRow["status"], Tone> = { NORMAL: "green", ABOVE_AVG: "amber", BELOW_AVG: "blue", EXEMPT: "grey" };
export function FairnessReport() {
  const t = useTranslations("RosterPlatform.reports");
  const place = usePlace();
  const state = useReportFilter(["team", "position"]);
  const { filter } = state;
  const [page, setPage] = useState(1);
  const q = useReport(["fairness", filter], () => api.getFairness(filter), { enabled: state.valid, keep: true });
  const size = 25;
  return (
    <ReportView slug="fairness" code="FAIRNESS" kinds={["team", "position"]} state={state} q={q} trend={{ format: String, targetLabel: t("nightLine"), strong: (p) => p.target !== undefined && p.value > p.target }}>
      {(d) => {
        const now = Math.min(page, Math.max(1, Math.ceil(d.persons.length / size)));
        return (
          <div>
            <ReportTable title={t("perPerson", { place, period: periodLabel(filter.period) })} head={[[t("col.name")], [t("col.nights"), true], [t("col.vsAvg"), true], [t("col.holidays"), true], [t("col.weekends"), true], [t("col.split"), true], [t("col.preference"), true], [t("col.status")]]}>
              {!d.persons.length && <tr><td colSpan={8}><EmptyState>{t("noData")}</EmptyState></td></tr>}
              {d.persons.slice((now - 1) * size, now * size).map((r) => (
                <tr key={r.staffId}>
                  <td><Person id={r.staffId} name={r.shortName} sub={r.stationCode} /></td>
                  <Num>{r.nightShifts}</Num>
                  <Num className={cn(r.status === "ABOVE_AVG" && "font-semibold text-amber-700")}>{r.nightVsAvg === null ? <span title={t("exempt")}>—</span> : `${r.nightVsAvg > 0 ? "+" : ""}${r.nightVsAvg}`}</Num>
                  <Num>{r.publicHolidaysWorked}</Num>
                  <Num>{r.weekendDaysWorked}</Num>
                  <Num>{r.splitShifts}</Num>
                  <Num>{r.preferenceMetPct === null ? "—" : `${r.preferenceMetPct}%`}</Num>
                  <td><Tag tone={FAIR[r.status]} title={r.status === "EXEMPT" ? t("exempt") : undefined}>{t(`fair.${r.status}`)}</Tag></td>
                </tr>
              ))}
            </ReportTable>
            <Pager page={now} size={size} total={d.persons.length} onPage={setPage} />
          </div>
        );
      }}
    </ReportView>
  );
}

const EVENT_COLS = [["minRest", "MIN_REST"], ["nightCapReached", "NIGHT_CAP_REACHED"], ["callouts", "CALLOUT"], ["editsAfterPublish", "EDIT_AFTER_PUBLISH"]] as const;
export function FatigueReport() {
  const t = useTranslations("RosterPlatform.reports");
  const href = useHref();
  const { me, stationCode } = useRosterContext();
  const audit = useMenuPermission(MENU.ROSTER_AUDIT_LOG).canView;
  const state = useReportFilter(["position"]);
  const { filter } = state;
  const [open, setOpen] = useState<{ station: string; type: T.FatigueEventType } | null>(null);
  const q = useReport(["fatigue", filter], () => api.getFatigue(filter), { enabled: state.valid, keep: true });
  // The list names people, so fewer roles may open it than the numbers
  const canOpen = (station: string) => !!me?.roles.some((r) => ["PLANNER", "STATION_MANAGER", "QA", "HR"].includes(r.role) && (r.stationCodes.includes("*") || r.stationCodes.includes(station)));
  return (
    <ReportView slug="fatigue" code="FATIGUE" kinds={["position"]} state={state} q={q} trend={{ format: String }} noteLinks={audit ? { EDITS_WITHOUT_REASON: { href: href(`/roster/reports/audit?cat=ROSTER&noReason=1&station=${stationCode ?? ""}`), label: t("openAudit") } } : undefined}>
      {(d) => (
        <>
          <ReportTable title={t("byStation", { period: periodLabel(filter.period) })} hint={t("hardHint")} head={[[t("col.station")], ...EVENT_COLS.map(([, type]): [string, boolean] => [t(`event.${type}`), true]), [t("col.hard"), true]]}>
            {d.byStation.map((r) => (
              <tr key={r.stationCode}>
                <td className="font-medium">{r.stationCode}</td>
                {EVENT_COLS.map(([k, type]) => <Num key={k}>{r[k] > 0 && canOpen(r.stationCode) ? <button type="button" className="font-medium text-primary hover:underline" aria-label={t("openEvents", { count: r[k], type: t(`event.${type}`), station: r.stationCode })} onClick={() => setOpen({ station: r.stationCode, type })}>{r[k]}</button> : r[k]}</Num>)}
                <Num className={r.hardViolations ? "font-semibold text-red-700" : "text-emerald-700"}>{r.hardViolations}{!r.hardViolations && " ✓"}</Num>
              </tr>
            ))}
          </ReportTable>
          {open && <EventSheet key={open.station + open.type} {...open} filter={filter} onClose={() => setOpen(null)} />}
        </>
      )}
    </ReportView>
  );
}
function EventSheet({ station, type, filter, onClose }: { station: string; type: T.FatigueEventType; filter: T.ReportFilter; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.reports");
  const text = useReportLabel("eventText");
  const href = useHref();
  const audit = useMenuPermission(MENU.ROSTER_AUDIT_LOG).canView;
  const [page, setPage] = useState(1);
  const f = { ...filter, stationCodes: [station] };
  const q = useReport(["events", f, type, page], () => api.searchFatigueEvents(f, type, page, 50), { keep: true });
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg" aria-describedby={undefined}>
        <SheetTitle>{t(`event.${type}`)} · {station}</SheetTitle>
        <div className="mt-3">
          <Loaded q={q}>
            {(d) => (
              <>
                <ul className="divide-y divide-border text-sm">{d.items.map((e, i) => <li key={i} className="flex items-baseline justify-between gap-3 py-2"><span><Person id={e.staffId} name={e.shortName} /><span className="block text-xs text-muted-foreground">{text(type, { ...e.params, ...(e.params.minutes ? { hours: hours(Number(e.params.minutes)) } : {}) })}{audit && e.auditId && <> · <Link href={href(`/roster/reports/audit?auditId=${e.auditId}`)} className="text-primary hover:underline">{t("openAudit")}</Link></>}</span></span><span className="shrink-0 tabular-nums">{fullDay(e.date)}</span></li>)}</ul>
                <Pager page={page} size={50} total={d.total} onPage={setPage} />
              </>
            )}
          </Loaded>
        </div>
      </SheetContent>
    </Sheet>
  );
}

const RENEW: Record<T.QualificationItem["renewal"]["status"], Tone> = { NOT_RENEWED: "red", RENEWED: "green", RENEWED_LATE: "amber", TRAINING_BOOKED: "blue", NOT_PLANNED: "grey" };
export function QualificationReport() {
  const t = useTranslations("RosterPlatform.reports");
  const impact = useReportLabel("impact");
  const name = useQualName();
  const href = useHref();
  const place = usePlace();
  const { stationCode } = useRosterContext();
  const tracking = useMenuPermission(MENU.ROSTER_QUALIFICATIONS).canView;
  const state = useReportFilter(["kind"]);
  const { filter } = state;
  const q = useReport(["qualifications", filter], () => api.getQualificationReport(filter), { enabled: state.valid, keep: true });
  return (
    <ReportView slug="qualifications" code="QUALIFICATIONS" kinds={["kind"]} state={state} q={q} trend={{ format: String, strong: (p) => p.value >= 2 }}>
      {(d) => (
        <ReportTable title={t("items", { place, period: periodLabel(filter.period) })} action={tracking && <Link href={href(`/roster/qualifications?station=${stationCode ?? ""}`)} className="text-sm font-medium text-primary hover:underline">{t("openTracking")}</Link>} head={[[t("col.name")], [t("col.qualification")], [t("col.expires")], [t("col.renewal")], [t("col.impact")]]}>
          {!d.items.length && <tr><td colSpan={5}><EmptyState>{t("noItems")}</EmptyState></td></tr>}
          {d.items.map((r) => (
            <tr key={r.qualification.id}>
              <td><Person id={r.staffId} name={r.shortName} sub={r.stationCode} /></td>
              <td>{name(r.qualification)}</td>
              <td>{fullDay(r.qualification.validTo)}</td>
              <td><Tag tone={RENEW[r.renewal.status]}>{t(`renewal.${r.renewal.status}`, { days: r.renewal.lateDays ?? 0 })}</Tag></td>
              <td>{impact(r.impact.code, r.impact.params)}</td>
            </tr>
          ))}
        </ReportTable>
      )}
    </ReportView>
  );
}
