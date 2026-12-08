/**
 * Mock of the report and audit endpoints (api-spec/06), mock mode only. Names and values are made up but
 * fixed by person and month, so every report agrees with itself.
 */
import { addMonths, mondayOf, monthEnd } from "@/lib/roster/schedule/grid";
import { stationLocalToUtc } from "@/lib/roster/time";
import { mockError, mockOk, mockRoute } from "../common/mockServer";
import { AIRLINES, MOCK_ME, MOCK_STATIONS, RULE_SET_VERSION, STATION_PROFILES, TEAM_NAMES, addDays, allStaff, flightsOfDay, nowIso, rng, staffById, type MockStaff } from "../flight-roster/mockData";
import * as P from "../staff/mockPeople";
import type * as T from "./types";

const FORBIDDEN = () => mockError(403, "FORBIDDEN", "No access to this report");
const NOT_FOUND = () => mockError(404, "NOT_FOUND", "Not found");
const INVALID = (text: string) => mockError(400, "VALIDATION_FAILED", text);

const thisMonth = () => P.today().slice(0, 7);
const months = (f: T.ReportFilter) => {
  const out: string[] = [];
  for (let m = f.period.from; m <= f.period.to && out.length < 60; m = addMonths(`${m}-01`, 1).slice(0, 7)) out.push(m);
  return out;
};
const scope = (f: { stationCodes?: string[] }) => (f.stationCodes?.length ? f.stationCodes : MOCK_STATIONS.filter((s) => s.status === "ACTIVE").map((s) => s.code));
function problem(f: T.ReportFilter) {
  const list = f.period?.from ? months(f) : [];
  if (!list.length || list.length > 24) return INVALID("The period must be 1 to 24 months");
  if (scope(f).some((c) => !MOCK_STATIONS.some((s) => s.code === c))) return FORBIDDEN();
  return null;
}
const fresh = (...list: string[]): T.Freshness[] => list.map((source) => (source === "MRO" ? { source, syncedAt: null, status: "NOT_CONNECTED" } : { source, syncedAt: P.synced(), status: "OK" }));
const meta = (reportCode: T.ReportCode, f: T.ReportFilter, ...sources: string[]): T.ReportMeta => ({
  reportCode, generatedAt: nowIso(), scopeStationCodes: scope(f), dataFreshness: fresh(...sources),
  partialPeriod: f.period.to >= thisMonth() ? { month: thisMonth(), asOfDate: P.today() } : undefined,
});
const trendOf = (f: T.ReportFilter, value: (m: string) => number, target?: number): T.TrendPoint[] => months(f).filter((m) => m <= thisMonth()).map((month) => ({ month, value: value(month), target, isPartial: month === thisMonth() || undefined }));
const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);
const mean = (n: number[]) => (n.length ? sum(n) / n.length : 0);
const median = (n: number[]) => {
  const s = [...n].sort((a, b) => a - b);
  return s.length ? (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2 : 0;
};
const round1 = (n: number) => Math.round(n * 10) / 10;
const people = (f: { stationCodes?: string[]; positions?: T.Position[]; teamIds?: number[] }) => allStaff().filter((s) => scope(f).includes(s.stationCode) && (!f.positions?.length || f.positions.includes(s.position as T.Position)) && (!f.teamIds?.length || f.teamIds.includes(s.teamId)));
/** Share of the month that has passed; the current month is not over yet */
const passed = (m: string) => (m > thisMonth() ? 0 : m === thisMonth() ? Number(P.today().slice(8)) / Number(monthEnd(`${m}-01`).slice(8)) : 1);

const report = <R extends T.Report>(path: string, make: (f: T.ReportFilter) => R) => mockRoute("POST", `/roster/reports/${path}`, ({ body }) => problem(body) ?? mockOk(make(body)));

// ── R-01 ───────────────────────────────────────────────────

/** One airline at one station in one month */
function cover(airline: string, station: string, m: string, positions?: T.Position[]) {
  const a = AIRLINES.find((x) => x.code === airline)!;
  const r = rng(`sla|${airline}|${station}|${m}|${positions?.length === 1 ? positions[0] : ""}`);
  const flights = Math.round((a.weight * (station === "BKK" ? 9 : 3) + r.int(0, 6)) * passed(m));
  const short = Math.round(flights * (airline === "XMB" ? 0.045 : 0.004 + r.next() * 0.018));
  return { flights, short, shortMin: short * r.int(20, 60), delays: Math.round(short / 4) };
}
report("coverage-sla", (f): T.CoverageReport => {
  const ms = months(f);
  const airlines = AIRLINES.filter((a) => a.status === "CURRENT" && (!f.airlineCodes?.length || f.airlineCodes.includes(a.code)));
  const cells = (code: string, list: string[]) => scope(f).filter((s) => STATION_PROFILES[s]?.airlines.includes(code)).flatMap((s) => list.map((m) => cover(code, s, m, f.positions)));
  const pct = (c: ReturnType<typeof cover>[]) => (sum(c.map((x) => x.flights)) ? round1(100 * (1 - sum(c.map((x) => x.short)) / sum(c.map((x) => x.flights)))) : 100);
  const byCustomer = airlines.map((a, i): T.CustomerRow => {
    const c = cells(a.code, ms);
    const slaTargetPct = i === 6 ? null : i === 4 ? 97.5 : 98;
    const fullyMannedPct = pct(c);
    let consecutiveMonthsBelow = 0;
    for (const m of ms.filter((x) => x <= thisMonth()).reverse()) {
      if (slaTargetPct === null || pct(cells(a.code, [m])) >= slaTargetPct) break;
      consecutiveMonthsBelow++;
    }
    return { airlineCode: a.code, airlineName: a.name, stationCodes: scope(f).filter((s) => STATION_PROFILES[s]?.airlines.includes(a.code)), flights: sum(c.map((x) => x.flights)), fullyMannedPct, crsShortMin: sum(c.map((x) => x.shortMin)), manpowerDelays: sum(c.map((x) => x.delays)), slaTargetPct, result: slaTargetPct === null ? "NO_TARGET" : fullyMannedPct < slaTargetPct ? "BELOW" : "PASS", consecutiveMonthsBelow };
  }).filter((r) => r.flights);
  const all = (list: string[]) => airlines.flatMap((a) => cells(a.code, list));
  const before = ms.map((m) => addMonths(`${m}-01`, -ms.length).slice(0, 7));
  const [now, prev] = [all(ms), all(before)];
  const total = (c: typeof now, k: "shortMin" | "delays") => sum(c.map((x) => x[k]));
  const below = byCustomer.filter((r) => r.result === "BELOW").sort((a, b) => b.consecutiveMonthsBelow - a.consecutiveMonthsBelow);
  const perStation = scope(f).map((stationCode) => ({ stationCode, count: rng(`cam|${stationCode}|${thisMonth()}`).int(stationCode === "BKK" ? 4 : 0, stationCode === "BKK" ? 8 : 4) })).filter((x) => x.count).map((x) => ({ ...x, minutes: x.count * 65 }));
  const cam = sum(perStation.map((x) => x.count));
  const dPct = round1(pct(now) - pct(prev));
  return {
    meta: meta("COVERAGE_SLA", f, "AOG", "COMMERCIAL"),
    kpis: [
      { code: "FULLY_MANNED_PCT", value: pct(now), unit: "PCT", delta: { value: dPct, unit: "PCT_POINT", isImprovement: dPct >= 0 }, glossaryKey: "short-of-people" },
      { code: "CRS_SHORT_MIN", value: total(now, "shortMin"), unit: "MIN", delta: { value: total(now, "shortMin") - total(prev, "shortMin"), unit: "MIN", isImprovement: total(now, "shortMin") <= total(prev, "shortMin") } },
      { code: "MANPOWER_DELAYS", value: total(now, "delays"), unit: "FLIGHTS", delta: { value: total(now, "delays") - total(prev, "delays"), unit: "COUNT", isImprovement: total(now, "delays") <= total(prev, "delays") } },
      { code: "CUSTOMERS_BELOW_SLA", value: below.length, unit: "COUNT", status: below.length ? "BAD" : "OK", secondary: below.length ? { maxConsecutiveMonths: below[0].consecutiveMonthsBelow } : undefined },
    ],
    trend: trendOf(f, (m) => pct(all([m])), 98),
    byCustomer: byCustomer.sort((a, b) => b.flights - a.flights),
    csAsMech: { totalThisMonth: cam, totalPrevMonth: Math.max(0, cam - 5), byStation: perStation, byWorkType: cam ? [{ workType: "TOWING", count: Math.ceil(cam * 0.6) }, { workType: "FULL_CRS", count: cam - Math.ceil(cam * 0.6) }] : [] },
    insights: [...below.slice(0, 1).map((r): T.Insight => ({ code: "CUSTOMER_BELOW_SLA_CONSECUTIVE", severity: "WARN", params: { airlineCode: r.airlineCode, months: r.consecutiveMonthsBelow, mainCause: "B1_SHORT", aircraftTypeCode: AIRLINES.find((a) => a.code === r.airlineCode)!.fleet[0], shiftCode: "N" } })), ...(cam ? [{ code: "CS_AS_MECH_UP", severity: "WARN" as const, params: { count: cam, previous: Math.max(0, cam - 5) } }] : []), { code: "EXCLUDES_CANCELLED", severity: "INFO", params: {} }],
  };
});

// ── R-02 – R-06 ────────────────────────────────────────────

const CAP = { ot: 2160, duty: 4320 };
const CAUSES = ["DELAY", "SHORT_NOTICE_LEAVE", "EMERGENCY", "ONSITE_CHANGE", "NIGHTSTOP_CROSS_SHIFT"];
const newHire = (s: MockStaff) => s.staffId % 43 === 0;
const longLeave = (s: MockStaff) => s.staffId % 47 === 0;
/** Hours of one person in one month */
function worked(s: MockStaff, m: string) {
  const r = rng(`ot|${s.staffId}|${m}`);
  const presenceFactor = newHire(s) || longLeave(s) ? 0.3 : 1;
  const share = passed(m) * presenceFactor;
  const heavy = s.staffId % 17 === 0 ? 2.6 : 1;
  const otMin = Math.round((r.chance(0.75) ? r.int(1, s.position === "CS" ? 15 : 8) * 60 * heavy : 0) * share / 30) * 30;
  return { month: m, otMin, netMin: Math.round((r.int(170, 182) * 60) * share) + otMin, dutyMin: Math.round((r.int(188, 200) * 60) * share) + otMin, presenceFactor };
}
const peak = (s: MockStaff) => {
  const r = rng(`peak|${s.staffId}`);
  return s.staffId % 17 === 0 ? { ot: r.int(60, 70) * 30, duty: r.int(66, 71) * 60 } : { ot: r.int(6, 40) * 30, duty: r.int(48, 63) * 60 };
};
const missing = (s: MockStaff) => (s.staffId % 20 === 0 ? (s.staffId % 3) + 1 : 0);
const statusOf = (s: MockStaff): T.OtStatus => (peak(s).ot >= 1800 || peak(s).duty >= 3960 ? "NEAR_CAP" : missing(s) ? "MISSING_REASON" : "NORMAL");
const personOt = (s: MockStaff, ms: string[]): T.OtPerson => ({ staffId: s.staffId, shortName: s.shortName, stationCode: s.stationCode, position: s.position as T.Position, otTotalMin: sum(ms.map((m) => worked(s, m).otMin)), maxOt7dMin: peak(s).ot, otCap7dMin: CAP.ot, maxNetWeekMin: 2880 + peak(s).ot, maxDuty7dMin: peak(s).duty, dutyCap7dMin: CAP.duty, mainCauses: missing(s) ? [] : [CAUSES[s.staffId % 5]], missingReasonCount: missing(s), status: statusOf(s) });
report("ot-hours", (f): T.OtReport => {
  const ms = months(f);
  const list = people(f).map((s) => personOt(s, ms));
  const total = sum(list.map((x) => x.otTotalMin));
  const near = list.filter((x) => x.status === "NEAR_CAP");
  const noReason = sum(list.map((x) => x.missingReasonCount));
  const both = near.find((x) => x.maxOt7dMin >= 1800 && x.maxDuty7dMin >= 3960);
  const causes = [34, 22, 16, 12, 9, 7].map((pct, i) => ({ causeCode: CAUSES[i] ?? "OTHER", pct, minutes: Math.round((total * pct) / 100) }));
  return {
    meta: meta("OT_HOURS", f, "HUMAN_OS"),
    kpis: [
      { code: "ACTUAL_VS_PLAN_PCT", value: 101.9, unit: "PCT", delta: { value: -0.8, unit: "PCT_POINT", isImprovement: true }, glossaryKey: "net-hours" },
      { code: "OT_TOTAL_MIN", value: total, unit: "MIN", secondary: { plannedPct: 38, unplannedPct: 62 }, glossaryKey: "ot" },
      { code: "NEAR_CAP_PERSONS", value: near.length, unit: "PERSONS", status: near.length ? "WARN" : "OK", secondary: { otNearCap: near.filter((x) => x.maxOt7dMin >= 1800).length, dutyNearCap: near.filter((x) => x.maxDuty7dMin >= 3960).length, otThresholdMin: 1800, dutyThresholdMin: 3960 }, glossaryKey: "duty-hours" },
      { code: "OT_WITHOUT_REASON", value: noReason, unit: "COUNT", status: noReason ? "WARN" : "OK" },
    ],
    trend: trendOf(f, (m) => sum(people(f).map((s) => worked(s, m).otMin))),
    causes,
    topPersons: list.sort((a, b) => b.otTotalMin - a.otTotalMin).slice(0, 10),
    insights: [{ code: "OT_MAIN_CAUSE", severity: "INFO", params: { causeCode: "DELAY", pct: 34 } }, ...(both ? [{ code: "PERSON_NEAR_BOTH_CAPS", severity: "WARN" as const, params: { name: both.shortName, maxOt7dMin: both.maxOt7dMin, maxDuty7dMin: both.maxDuty7dMin } }] : []), { code: "OT_HOW_COUNTED", severity: "INFO", params: {} }],
  };
});
mockRoute("POST", "/roster/reports/ot-by-person", ({ body }) => {
  const f = body as T.ReportFilter & { page: number; perPage: number };
  const bad = problem(f);
  if (bad) return bad;
  const ms = months(f);
  const six = Array.from({ length: 6 }, (_, i) => addMonths(`${f.period.to}-01`, -i).slice(0, 7));
  const list = people(f);
  const counted = list.filter((s) => !newHire(s) && !longLeave(s));
  const past = ms.filter((m) => passed(m) === 1);
  const use = past.length ? past : ms;
  const stat = (k: "otMin" | "netMin" | "dutyMin") => {
    const of = (fn: (n: number[]) => number) => {
      const val = (pos?: string) => {
        const c = counted.filter((s) => !pos || s.position === pos);
        return c.length ? Math.round(fn(c.flatMap((s) => use.map((m) => worked(s, m)[k])))) : null;
      };
      return { all: val() ?? 0, CS: val("CS"), MECH: val("MECH") };
    };
    return { mean: of(mean), median: of(median) };
  };
  const net6 = (s: MockStaff) => sum(six.map((m) => worked(s, m).netMin));
  const avgNet = new Map(scope(f).map((st) => [st, mean(allStaff().filter((s) => s.stationCode === st && !newHire(s) && !longLeave(s)).map(net6))]));
  const avgOt = new Map(scope(f).flatMap((st) => ms.map((m) => [`${st}|${m}`, mean(allStaff().filter((s) => s.stationCode === st).map((s) => worked(s, m).otMin))] as const)));
  const rows = list.map((s): T.OtPersonRow => {
    const perMonth = ms.map((m) => ({ ...worked(s, m), aboveAverage: worked(s, m).otMin > 1.5 * (avgOt.get(`${s.stationCode}|${m}`) ?? 0) }));
    const otTotalMin = sum(perMonth.map((x) => x.otMin));
    const otPlannedMin = Math.round((otTotalMin * 0.38) / 30) * 30;
    return { staffId: s.staffId, employeeNo: s.employeeNo, shortName: s.shortName, position: s.position as T.Position, stationCode: s.stationCode, teamId: s.teamId, perMonth, otTotalMin, otPlannedMin, otUnplannedMin: otTotalMin - otPlannedMin, net6mMin: net6(s), net6mVsStationAvgPct: round1(100 * (net6(s) / (avgNet.get(s.stationCode) || 1) - 1)), maxOt7dMin: peak(s).ot, flags: perMonth.some((x) => x.aboveAverage) ? ["ABOVE_STATION_AVG_50PCT"] : [], status: statusOf(s) };
  }).sort((a, b) => b.otTotalMin - a.otTotalMin);
  const data: T.OtByPerson = { meta: meta("OT_BY_PERSON", f, "HUMAN_OS"), stats: { countedPersons: counted.length, excluded: list.filter((s) => newHire(s) || longLeave(s)).map((s) => ({ staffId: s.staffId, shortName: s.shortName, reason: longLeave(s) ? "LONG_LEAVE" : "NEW_HIRE" })), netMin: stat("netMin"), dutyMin: stat("dutyMin"), otMin: stat("otMin") }, months: ms, rows: rows.slice((f.page - 1) * f.perPage, f.page * f.perPage) };
  return mockOk(data, { page: f.page, perPage: f.perPage, total: rows.length });
});
mockRoute("GET", "/roster/reports/ot-by-person/:id", ({ params, query }) => {
  const s = staffById(Number(params.id));
  if (!s) return NOT_FOUND();
  const end = query.to < P.today() ? query.to : P.today();
  const r = rng(`weeks|${s.staffId}`);
  const top = peak(s);
  const last = mondayOf(end);
  const best = s.staffId % 4;
  const weekly = Array.from({ length: 8 }, (_, i) => ({ weekStart: addDays(last, -7 * (7 - i)), k: 7 - i })).filter((w) => w.weekStart >= addDays(query.from, -6)).map(({ weekStart, k }) => {
    const otMin = k === best ? top.ot : Math.round((top.ot * (0.3 + r.next() * 0.6)) / 30) * 30;
    return { weekStart, otMin, netMin: 2880 + otMin, dutyMin: Math.min(top.duty, 3000 + otMin) };
  });
  const win = { windowFrom: addDays(last, -7 * best), windowTo: addDays(last, -7 * best + 6) };
  const kinds = ["EXTEND_SHIFT", "SWAP", "NIGHTSTOP_CROSS_SHIFT", "HOLIDAY_SHIFT", "CALLOUT", "PLANNED_OT"];
  const otRecords = [0, 4, 7, 11, 14, 23, 37].map((back, i): T.OtRecord => {
    const kind = kinds[i % 6];
    const noReason = i < missing(s);
    return { otRecordId: s.staffId * 100 + i, date: addDays(end, -back), kind, shiftCode: i % 3 ? "D" : "N", netMinutes: [120, 240, 90, 660, 180, 120][i % 6], planned: ["SWAP", "HOLIDAY_SHIFT", "PLANNED_OT"].includes(kind), causeCode: noReason ? null : kind === "CALLOUT" ? "EMERGENCY" : CAUSES[i % 5], flightRef: kind === "EXTEND_SHIFT" || kind === "NIGHTSTOP_CROSS_SHIFT" ? { flightId: 0, label: `XL${118 + i}` } : undefined, approver: noReason ? null : { role: i % 2 ? "SHIFT_LEAD" : "STATION_MANAGER" }, humanOsExport: noReason ? { status: "BLOCKED_NO_REASON", sentAt: null } : i === 0 ? { status: "PENDING", sentAt: null } : { status: "SENT", sentAt: P.synced() } };
  }).filter((x) => x.date >= query.from);
  return mockOk<T.OtPersonDetail>({ staff: { staffId: s.staffId, employeeNo: s.employeeNo, nameEn: s.nameEn, position: s.position as T.Position, stationCode: s.stationCode }, dataFreshness: fresh("HUMAN_OS"), caps: { ot7dMin: CAP.ot, duty7dMin: CAP.duty, monthlyOtCapMin: null, yearlyOtCapMin: null }, weekly, maxOt7d: { valueMin: top.ot, ...win }, maxDuty7d: { valueMin: top.duty, ...win }, otRecords });
});
const cycles = (): T.PayCycle[] => [0, -1, -2].map((n) => {
  const day = Number(P.today().slice(8));
  const to = `${addMonths(`${thisMonth()}-01`, n + (day > 20 ? 1 : 0)).slice(0, 7)}-20`;
  const from = `${addMonths(`${to.slice(0, 7)}-01`, -1).slice(0, 7)}-21`;
  return { cycleId: Number(to.slice(0, 7).replace("-", "")), label: "", from, to, status: n ? "CLOSED" : "OPEN" };
});
mockRoute("GET", "/roster/pay-cycles", () => mockOk(cycles()));
mockRoute("POST", "/roster/reports/hr-payroll/preview", ({ body }) => {
  const q = body as T.PayrollRequest;
  const cycle = cycles().find((c) => c.cycleId === q.cycleId);
  if (!cycle) return NOT_FOUND();
  const list = people(q);
  const rows = list.map((s) => {
    const r = rng(`pay|${s.staffId}|${q.cycleId}`);
    const w = worked(s, cycle.from.slice(0, 7));
    const otPlannedMin = Math.round((w.otMin * 0.38) / 30) * 30;
    return { staffId: s.staffId, employeeNo: s.employeeNo, nameEn: s.nameEn, position: s.position as T.Position, stationCode: s.stationCode, netMin: w.netMin, dutyMin: w.dutyMin, otMin: w.otMin, otPlannedMin, otUnplannedMin: w.otMin - otPlannedMin, publicHolidayShifts: r.int(0, 2), nightShifts: s.shiftRestriction ? 0 : r.int(4, 8), splitShifts: r.chance(0.1) ? 1 : 0 };
  });
  const exceptions = list.flatMap((s): T.PayrollPreview["exceptions"] => [...(missing(s) ? [{ type: "OT_WITHOUT_REASON", staffId: s.staffId, params: { count: missing(s) } }] : []), ...(s.staffId % 34 === 0 ? [{ type: "REST_UNDER_MIN", staffId: s.staffId, params: { date: addDays(cycle.from, 9), actualMin: 500, requiredMin: 540 } }] : [])]);
  const t = (k: "netMin" | "otMin" | "publicHolidayShifts" | "nightShifts" | "splitShifts") => sum(rows.map((x) => x[k]));
  return mockOk<T.PayrollPreview>({ cycle, source: { actualHours: "HUMAN_OS", syncedAt: P.synced(), rosterVersion: `${q.stationCodes[0] ?? "ALL"}-${cycle.to.slice(0, 7)}-v3` }, rows, exceptions, summary: { persons: rows.length, netMin: t("netMin"), otMin: t("otMin"), otPlannedPct: 38, publicHolidayShifts: t("publicHolidayShifts"), nightShifts: t("nightShifts"), splitShifts: t("splitShifts"), exceptionCount: exceptions.length } });
});

// ── R-07 – R-10 ────────────────────────────────────────────

report("fairness", (f): T.FairnessReport => {
  const ms = months(f).filter((m) => m <= thisMonth());
  const exempt = (s: MockStaff) => !!s.shiftRestriction;
  const nights = (s: MockStaff, m: string) => (exempt(s) ? 0 : Math.round((rng(`night|${s.staffId}|${m}`).int(3, 5) + (s.staffId % 17 === 0 ? 1.5 : 0)) * passed(m)));
  const list = people(f);
  const total = (s: MockStaff) => sum(ms.map((m) => nights(s, m)));
  const avg = mean(list.filter((s) => !exempt(s)).map(total));
  const limit = Math.max(1.5, ms.length * 0.6);
  const persons = list.map((s): T.FairnessRow => {
    const r = rng(`fair|${s.staffId}|${ms.length}`);
    const diff = round1(total(s) - avg);
    return { staffId: s.staffId, shortName: s.shortName, stationCode: s.stationCode, nightShifts: total(s), nightVsAvg: exempt(s) ? null : diff, publicHolidaysWorked: s.staffId % 17 === 0 ? 7 : r.int(0, Math.min(4, ms.length)), weekendDaysWorked: r.int(2, 3) * ms.length, splitShifts: r.chance(0.2) ? r.int(1, 3) : 0, preferenceMetPct: r.chance(0.1) ? null : r.int(60, 95), status: exempt(s) ? "EXEMPT" : diff > limit ? "ABOVE_AVG" : diff < -limit ? "BELOW_AVG" : "NORMAL" };
  }).sort((a, b) => b.nightShifts - a.nightShifts);
  const over = persons.filter((x) => x.publicHolidaysWorked > 6);
  const spread = (m: string) => {
    const n = list.filter((s) => !exempt(s)).map((s) => nights(s, m));
    return n.length ? Math.max(...n) - Math.min(...n) : 0;
  };
  const last = ms.length ? spread(ms[ms.length - 1]) : 0;
  const free = persons.find((x) => x.status === "EXEMPT");
  return {
    meta: meta("FAIRNESS", f, "HUMAN_OS"),
    kpis: [
      { code: "NIGHT_SPREAD_MAX_MIN", value: last, unit: "NIGHTS", secondary: { baselineBeforeAutoRoster: 6.4 }, glossaryKey: "night-shift" },
      { code: "PUBLIC_HOLIDAY_WORK_PER_PERSON", value: round1(mean(persons.map((x) => x.publicHolidaysWorked))), unit: "DAYS" },
      { code: "OVER_HOLIDAY_THRESHOLD", value: over.length, unit: "PERSONS", status: over.length ? "WARN" : "OK", secondary: { thresholdDaysPerYear: 6 } },
      { code: "PREFERENCE_MET_PCT", value: Math.round(mean(persons.flatMap((x) => x.preferenceMetPct ?? []))), unit: "PCT", delta: { value: 11, unit: "PCT_POINT", isImprovement: true } },
    ],
    trend: trendOf(f, spread, 3),
    persons,
    insights: [...(over.length ? [{ code: "OVER_HOLIDAY_THRESHOLD", severity: "WARN" as const, params: { names: over.slice(0, 3).map((x) => x.shortName).join(", "), count: over.length } }] : []), ...(free ? [{ code: "EXEMPT_EXCLUDED_FROM_AVG", severity: "INFO" as const, params: { name: free.shortName } }] : [])],
  };
});

const EVENTS: T.FatigueEventType[] = ["MIN_REST", "NIGHT_CAP_REACHED", "CALLOUT", "EDIT_AFTER_PUBLISH"];
const eventsCache = new Map<string, T.FatigueEvent[]>();
/** The events behind the numbers, so a number and its list always agree */
function eventsOf(f: T.ReportFilter): T.FatigueEvent[] {
  return months(f).filter((m) => m <= thisMonth()).flatMap((m) => scope(f).flatMap((st) => {
    const key = `${st}|${m}`;
    if (!eventsCache.has(key)) {
      const r = rng(`fatigue|${key}`);
      const size = st === "BKK" ? 1 : st === "HKT" ? 0.5 : 0.15;
      const list = EVENTS.flatMap((eventType, n) => Array.from({ length: Math.round(r.int(2, [5, 2, 4, 8][n]) * size * passed(m)) }, (): T.FatigueEvent => {
        const s = r.pick(allStaff().filter((x) => x.stationCode === st));
        const day = r.int(1, m === thisMonth() ? Number(P.today().slice(8)) : 28);
        const edit = eventType === "EDIT_AFTER_PUBLISH";
        return { eventType, staffId: s.staffId, shortName: s.shortName, stationCode: st, date: `${m}-${String(day).padStart(2, "0")}`, params: eventType === "MIN_REST" ? { minutes: r.int(18, 24) * 30 } : eventType === "NIGHT_CAP_REACHED" ? { nights: 4 } : eventType === "CALLOUT" ? { cause: r.pick(["AOG", "SHORT_NOTICE_LEAVE"]) } : { reason: r.chance(0.95) ? "YES" : "NO" }, auditId: edit ? logs().find((l) => l.summary.code === "ROSTER_CELL_CHANGED" && l.stationCode === st)?.auditId : undefined };
      }));
      eventsCache.set(key, list);
    }
    return eventsCache.get(key)!;
  })).filter((e) => !f.positions?.length || f.positions.includes(staffById(e.staffId)!.position as T.Position));
}
report("fatigue", (f): T.FatigueReport => {
  const all = eventsOf(f);
  const count = (type: T.FatigueEventType, st?: string) => all.filter((e) => e.eventType === type && (!st || e.stationCode === st)).length;
  const edits = count("EDIT_AFTER_PUBLISH");
  const noReason = all.filter((e) => e.params.reason === "NO").length;
  return {
    meta: meta("FATIGUE", f, "HUMAN_OS"),
    kpis: [
      { code: "MIN_REST_INSTANCES", value: count("MIN_REST"), unit: "COUNT", secondary: { restUpperBoundMin: 720 }, delta: { value: -41, unit: "PCT", isImprovement: true }, glossaryKey: "rest-between-shifts" },
      { code: "CALLOUTS_OUTSIDE_SHIFT", value: count("CALLOUT"), unit: "COUNT", secondary: { AOG: all.filter((e) => e.params.cause === "AOG").length, SHORT_NOTICE_LEAVE: all.filter((e) => e.params.cause === "SHORT_NOTICE_LEAVE").length } },
      { code: "EDITS_AFTER_PUBLISH", value: edits, unit: "COUNT", secondary: edits ? { withReasonPct: Math.round(100 * (1 - noReason / edits)) } : undefined },
      { code: "HARD_RULE_VIOLATIONS", value: 0, unit: "COUNT", status: "OK" },
    ],
    trend: trendOf(f, (m) => all.filter((e) => e.date.startsWith(m) && (e.eventType === "MIN_REST" || e.eventType === "NIGHT_CAP_REACHED")).length),
    byStation: scope(f).map((st) => ({ stationCode: st, minRest: count("MIN_REST", st), nightCapReached: count("NIGHT_CAP_REACHED", st), callouts: count("CALLOUT", st), editsAfterPublish: count("EDIT_AFTER_PUBLISH", st), hardViolations: 0 })),
    insights: noReason ? [{ code: "EDITS_WITHOUT_REASON", severity: "WARN", params: { count: noReason } }] : [],
  };
});
mockRoute("POST", "/roster/reports/fatigue/events/search", ({ body }) => {
  const f = body as T.ReportFilter & { eventTypes: T.FatigueEventType[]; page: number; perPage: number };
  const bad = problem(f);
  if (bad) return bad;
  const list = eventsOf(f).filter((e) => f.eventTypes.includes(e.eventType)).sort((a, b) => b.date.localeCompare(a.date));
  return mockOk(list.slice((f.page - 1) * f.perPage, f.page * f.perPage), { page: f.page, perPage: f.perPage, total: list.length });
});

report("qualifications", (f): T.QualificationReport => {
  const last = monthEnd(`${f.period.to}-01`);
  const items = people(f).flatMap((s) => P.expiries(s).map((e): T.QualificationItem => {
    const expired = e.validTo < P.today();
    const booked = P.renewal(s) === "REGISTERED";
    const late = expired && s.staffId % 2 === 0;
    return {
      staffId: s.staffId, shortName: s.shortName, stationCode: s.stationCode,
      qualification: { id: e.id, kind: e.kind as T.QualKind, trainingCode: e.trainingCode, airlineCode: e.airlineCode, aircraftTypeCode: e.aircraftTypeCode, validTo: e.validTo },
      renewal: late ? { status: "RENEWED_LATE", lateDays: 6 } : { status: booked ? "TRAINING_BOOKED" : "NOT_RENEWED", lateDays: null },
      impact: late || !expired ? { code: "NONE", params: {} } : e.kind === "TRAINING" ? { code: "CANNOT_SIGN_CS", params: { shifts: 6 } } : e.airlineCode ? { code: "NOT_COUNTED_FOR_AIRLINE", params: { airline: e.airlineCode } } : { code: "NONE", params: {} },
    };
  })).filter((i) => i.qualification.validTo >= `${f.period.from}-01` && i.qualification.validTo <= last && (!f.qualificationKinds?.length || f.qualificationKinds.includes(i.qualification.kind))).sort((a, b) => a.qualification.validTo.localeCompare(b.qualification.validTo));
  const gone = items.filter((i) => i.qualification.validTo < P.today());
  // Renewed in time: no longer in the list, so the demo invents how many there were
  const onTime = gone.length * 2;
  const total = gone.length + onTime;
  const hit = gone.filter((i) => i.impact.code !== "NONE");
  const kind = (k: T.QualKind) => gone.filter((i) => i.qualification.kind === k).length;
  const training = gone.filter((i) => i.qualification.kind === "TRAINING").length;
  return {
    meta: meta("QUALIFICATIONS", f, "QA", "TRAINING", "MRO"),
    kpis: [
      { code: "EXPIRED_IN_PERIOD", value: gone.length, unit: "COUNT", secondary: { TRAINING: kind("TRAINING"), CUSTOMER_AUTH: kind("CUSTOMER_AUTH"), COMPANY_AUTH: kind("COMPANY_AUTH") } },
      { code: "RENEWED_BEFORE_EXPIRY", value: total ? Math.round((100 * onTime) / total) : 100, unit: "PCT", secondary: { renewed: onTime, total, targetPct: 100 }, status: gone.length ? "WARN" : "OK" },
      { code: "ROSTER_IMPACT", value: hit.length, unit: "COUNT", secondary: { unassignableShifts: sum(hit.map((i) => Number(i.impact.params.shifts ?? 0))) } },
      { code: "NEAR_RECENCY_LOSS", value: null, unit: "PERSONS" },
    ],
    trend: trendOf({ ...f }, (m) => gone.filter((i) => i.qualification.validTo.startsWith(m)).length),
    items,
    insights: training ? [{ code: "TRAINING_EXPIRED_UNBOOKED", severity: "WARN", params: { count: training } }] : [],
  };
});

// ── R-11 – R-13 ────────────────────────────────────────────

const myCategories = () => (MOCK_ME.permissions.find((p) => p.code === "AUDIT_VIEW")?.categories ?? []) as T.AuditCategory[];
let logCache: T.AuditRow[] | null = null;
function logs(): T.AuditRow[] {
  if (logCache) return logCache;
  const out: T.AuditRow[] = [];
  const cats: [T.AuditCategory, number][] = [["ROSTER", 5], ["ASSIGNMENT", 6], ["REQUEST", 3], ["RULE", 1], ["SETTING", 1], ["DATA", 2], ["NOTIFICATION", 2]];
  for (let n = 0; n < 420; n++) {
    const r = rng(`audit|${n}`);
    const category = r.weighted(cats.map(([value, weight]) => ({ value, weight })));
    const stationCode = r.weighted([{ value: "BKK", weight: 6 }, { value: "HKT", weight: 3 }, { value: "DMK", weight: 2 }, { value: "CNX", weight: 1 }]);
    const s = r.pick(allStaff().filter((x) => x.stationCode === stationCode));
    const date = addDays(P.today(), -Math.floor(n / 7));
    const system = category === "DATA" || category === "NOTIFICATION" || r.chance(0.1);
    const reasonRequired = category === "ROSTER" || category === "RULE";
    const from = r.pick(["OFF", "D"]);
    const flight = `XL${r.int(100, 180)}`;
    const body: Record<string, Pick<T.AuditRow, "entity" | "action" | "summary" | "changes">> = {
      ROSTER: { entity: "RosterEntry", action: "UPDATE", summary: { code: "ROSTER_CELL_CHANGED", params: { name: s.shortName, date, from, to: "N" } }, changes: [{ field: "shiftCode", before: from, after: "N" }] },
      ASSIGNMENT: { entity: "Assignment", action: "CREATE", summary: { code: "ASSIGNMENT_ADDED", params: { flight, name: s.shortName } }, changes: [{ field: "staff", before: null, after: s.shortName }] },
      REQUEST: { entity: "RosterRequest", action: "APPROVE", summary: { code: "REQUEST_APPROVED", params: { name: s.shortName } }, changes: [{ field: "status", before: "PENDING", after: "APPROVED" }] },
      RULE: { entity: "Rule", action: "UPDATE", summary: { code: "RULE_CHANGED", params: { rule: "REST_BETWEEN_SHIFTS" } }, changes: [{ field: "minMinutes", before: 540, after: 600 }] },
      SETTING: { entity: "ManningStandard", action: "UPDATE", summary: { code: "MANNING_CHANGED", params: { airline: "XKD", type: "A320" } }, changes: [{ field: "mech", before: 1, after: 2 }] },
      DATA: { entity: "Staff", action: "SYNC", summary: { code: "QUALIFICATION_SYNCED", params: { name: s.shortName } }, changes: [{ field: "validTo", before: date, after: addDays(date, 365) }] },
      NOTIFICATION: { entity: "Notification", action: "SEND", summary: { code: "NOTIFICATION_SENT", params: { name: s.shortName } }, changes: [] },
    };
    const b = body[category];
    const manager = r.pick(["PLANNER", "STATION_MANAGER", "SHIFT_LEAD"]);
    const hhmm = `${String(23 - (n % 7) * 3).padStart(2, "0")}:${String(r.int(0, 59)).padStart(2, "0")}`;
    const at = stationLocalToUtc(date, hhmm, "Asia/Bangkok");
    if (at > nowIso()) continue;
    out.push({ auditId: 880000 - n, at, category, actorKind: system ? "SYSTEM" : "USER", actorName: system ? null : manager === "PLANNER" ? MOCK_ME.user.nameEn : `Team ${TEAM_NAMES[n % 4]} lead`, actorRole: system ? null : manager, stationCode, ...b, entityId: ["Staff", "RosterEntry", "Notification"].includes(b.entity) ? s.staffId : 5000 + n, reasonRequired, reason: reasonRequired ? (r.chance(0.12) ? null : { code: r.pick(["STAFF_SHORTAGE", "SICK", "TRAINING"]), text: r.chance(0.5) ? "B1 short on shift N" : undefined }) : null, ruleSetVersion: category === "ROSTER" || category === "ASSIGNMENT" ? RULE_SET_VERSION : undefined });
  }
  logCache = out.sort((a, b) => b.at.localeCompare(a.at));
  return logCache;
}
mockRoute("POST", "/roster/audit-logs/search", ({ body }) => {
  const q = body as T.AuditSearch;
  if (!(Date.parse(q.dateTo) > Date.parse(q.dateFrom)) || Date.parse(q.dateTo) - Date.parse(q.dateFrom) > 367 * 86_400_000) return INVALID("Search up to 366 days at a time");
  if (q.categories.some((c) => !myCategories().includes(c))) return FORBIDDEN();
  const text = q.q?.toLowerCase();
  const list = logs().filter((l) => l.at >= q.dateFrom && l.at <= q.dateTo && (!q.stationCodes.length || q.stationCodes.includes(l.stationCode ?? "")) && (!q.categories.length || q.categories.includes(l.category)) && (!q.actorKinds.length || q.actorKinds.includes(l.actorKind)) && (!q.missingReason || (l.reasonRequired && !l.reason)) && (!text || JSON.stringify([l.summary.params, l.actorName, l.reason]).toLowerCase().includes(text)) && (!q.entity || (q.entity === "Staff" ? l.entityId === q.entityId : l.entity === q.entity && (!q.entityId || l.entityId === q.entityId))));
  return mockOk(list.slice((q.page - 1) * q.perPage, q.page * q.perPage), { page: q.page, perPage: q.perPage, total: list.length });
});
mockRoute("GET", "/roster/audit-logs/:id", ({ params }) => {
  const l = logs().find((x) => x.auditId === Number(params.id));
  if (!l) return NOT_FOUND();
  const same = logs().find((x) => x.auditId !== l.auditId && x.category === l.category && x.entityId === l.entityId);
  return mockOk<T.AuditDetail>({ ...l, checkResult: l.ruleSetVersion ? { outcome: "PASS", ruleSetVersion: l.ruleSetVersion, checkedAt: l.at, items: [] } : null, relatedAuditIds: same ? [same.auditId] : [] });
});
mockRoute("POST", "/roster/audit-logs/point-in-time", ({ body }) => {
  const reg = String(body.registration ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  // The station's day, as in Thailand
  const date = new Date(Date.parse(body.at) + 7 * 3_600_000).toISOString().slice(0, 10);
  for (const st of Object.keys(STATION_PROFILES)) {
    const f = flightsOfDay(st, date).find((x) => x.registration?.replace(/[^A-Z0-9]/g, "") === reg);
    if (!f) continue;
    const type = f.aircraftTypeCodes[0] ?? null;
    const team = allStaff().filter((s) => s.stationCode === st);
    const cs = team.filter((s) => s.position === "CS" && type && s.typeRatings.includes(type));
    const r = rng(`pit|${f.flightId}`);
    const chosen = [...(cs.length ? [r.pick(cs)] : []), r.pick(team.filter((s) => s.position === "MECH"))];
    return mockOk<T.PointInTime>({
      flight: { flightId: f.flightId, label: `${f.arrivalFlightNo} / ${f.departureFlightNo}`, workType: "FULL_CRS", registration: f.registration!, stationCode: st },
      rosterVersion: `${st}-${date.slice(0, 7)}-v3`,
      confirmed: { byName: `Team ${TEAM_NAMES[f.flightId % 4]} lead`, byRole: "SHIFT_LEAD", at: new Date(Date.parse(body.at) - 3_600_000).toISOString() },
      people: chosen.map((s): T.PointInTime["people"][number] => ({ staffId: s.staffId, employeeNo: s.employeeNo, shortName: s.shortName, role: s.position === "CS" ? s.licenseCategories[0] : "MECH", aircraftTypeCode: s.position === "CS" ? type : null, gates: [...(s.position === "CS" ? [{ gate: 3, ok: true, code: "ORG_APPROVAL", params: { stationCode: st } }, { gate: 5, ok: true, code: "CUSTOMER_AUTH", params: { airlineCode: f.airlineCode } }, { gate: 4, ok: true, code: "PERSONAL_AUTH", params: { category: s.licenseCategories[0], type: type ?? "" } }] : [{ gate: 4, ok: true, code: "BASIC_SKILLS", params: {} }]), { gate: 6, ok: true, code: "REST_BETWEEN_SHIFTS", params: { actualMin: 780 } }], qualificationSource: { source: s.position === "CS" ? "QA" : "TRAINING", syncedAt: new Date(Date.parse(body.at) - 10 * 3_600_000).toISOString() } })),
    });
  }
  return NOT_FOUND();
});

// ── R-16 – R-19 (exports are in schedule/mock) ─────────────

const filter = (relative: T.RelativePeriod, stationCodes: string[] = []) => ({ relative, stationCodes });
const subs: T.Subscription[] = [
  { id: 1, ownerId: 77, ownerName: "Executive office", name: "Monthly SLA for executives", reportCode: "COVERAGE_SLA", filter: filter("LAST_6_MONTHS"), schedule: { kind: "MONTHLY", dayOfMonth: 1, time: "08:00", timezone: "Asia/Bangkok" }, recipients: { roles: ["EXECUTIVE"] }, format: "PDF", lang: "en", isActive: true, rowVersion: 1 },
  { id: 2, ownerId: MOCK_ME.user.userId, ownerName: MOCK_ME.user.nameEn, name: "BKK team OT", reportCode: "OT_HOURS", filter: filter("LAST_MONTH", ["BKK"]), schedule: { kind: "WEEKLY", dayOfWeek: 1, time: "08:00", timezone: "Asia/Bangkok" }, recipients: { roles: ["STATION_MANAGER", "HR"] }, format: "XLSX", lang: "en", isActive: true, rowVersion: 1 },
];
let subId = 2;
const mine = (id: string) => subs.find((s) => s.id === Number(id));
mockRoute("POST", "/roster/report-subscriptions/search", () => mockOk(subs.map((s) => ({ ...s }))));
mockRoute("POST", "/roster/report-subscriptions", ({ body }) => {
  if (!body.name?.trim() || !body.recipients?.roles?.length) return INVALID("Name and recipients are required");
  const s: T.Subscription = { ...body, id: ++subId, ownerId: MOCK_ME.user.userId, ownerName: MOCK_ME.user.nameEn, rowVersion: 1 };
  subs.push(s);
  return mockOk({ ...s });
});
mockRoute("PUT", "/roster/report-subscriptions/:id", ({ params, body }) => {
  const s = mine(params.id);
  if (!s) return NOT_FOUND();
  if (s.ownerId !== MOCK_ME.user.userId) return FORBIDDEN();
  if (s.rowVersion !== body.rowVersion) return mockError(409, "VERSION_CONFLICT", "Changed by someone else");
  Object.assign(s, body, { rowVersion: s.rowVersion + 1 });
  return mockOk({ ...s });
});
mockRoute("DELETE", "/roster/report-subscriptions/:id", ({ params }) => {
  const s = mine(params.id);
  if (!s) return NOT_FOUND();
  if (s.ownerId !== MOCK_ME.user.userId) return FORBIDDEN();
  subs.splice(subs.indexOf(s), 1);
  return mockOk(null);
});
