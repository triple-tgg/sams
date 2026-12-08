/**
 * Layout maths for the Flight Roster timelines (day 7b, week 10). Display only.
 */
import type { CheckItem, CheckOutcome, CheckResult, TimeDisplay } from "@/lib/api/roster-platform/common/types";
import type { Flight, FlightAssignee, FlightRow, SegmentKind } from "@/lib/api/roster-platform/flight-roster/types";
import { stationLocalToUtc } from "@/lib/roster/time";
import { addDays } from "./filterQuery";

/** UTC start and end (ms) of a calendar day at the station, or of the UTC day */
export function dayWindow(date: string, timezone: string, basis: TimeDisplay): { start: number; end: number } {
  const tz = basis === "UTC" ? "UTC" : timezone;
  return {
    start: Date.parse(stationLocalToUtc(date, "00:00", tz)),
    end: Date.parse(stationLocalToUtc(addDays(date, 1), "00:00", tz)),
  };
}

/** Best-known arrival and departure: actual, else estimated, else scheduled */
export function groundTimes(f: Flight): { start: number; end: number } {
  const start = Date.parse(f.ata ?? f.eta ?? f.sta);
  const end = Date.parse(f.atd ?? f.etd ?? f.std);
  return { start, end: Math.max(start, end) };
}

/** Bar position in percent of the window, clipped to it; null when the flight is outside the window */
export function barSpan(f: Flight, win: { start: number; end: number }): { left: number; width: number } | null {
  const g = groundTimes(f);
  if (g.end <= win.start || g.start >= win.end) return null;
  const total = win.end - win.start;
  const from = Math.max(g.start, win.start);
  const to = Math.min(g.end, win.end);
  return { left: ((from - win.start) / total) * 100, width: ((to - from) / total) * 100 };
}

/** Puts flights into as few lanes as possible so bars in one lane never overlap */
export function packLanes(rows: FlightRow[]): FlightRow[][] {
  const lanes: { end: number; rows: FlightRow[] }[] = [];
  const sorted = [...rows].sort((a, b) => groundTimes(a.flight).start - groundTimes(b.flight).start);
  for (const row of sorted) {
    const g = groundTimes(row.flight);
    const lane = lanes.find((l) => l.end <= g.start);
    if (lane) {
      lane.rows.push(row);
      lane.end = g.end;
    } else lanes.push({ end: g.end, rows: [row] });
  }
  return lanes.map((l) => l.rows);
}

export const flightLabel = (f: Pick<Flight, "arrivalFlightNo" | "departureFlightNo">) =>
  [f.arrivalFlightNo, f.departureFlightNo].filter(Boolean).join(" / ");

const SEGMENT_ORDER: SegmentKind[] = ["FULL", "RECEIVE", "RELEASE"];

/** People of one role group, split by work segment (an overnight stop shows Receive and Release) */
export function assigneesBySegment(assignees: FlightAssignee[], group: "CS" | "MECH") {
  const inGroup = assignees.filter((a) => (a.role === "B1" || a.role === "B2") === (group === "CS"));
  return SEGMENT_ORDER.map((kind) => ({ kind, people: inGroup.filter((a) => a.segmentKind === kind) })).filter((s) => s.people.length);
}

const OUTCOME_RANK: CheckOutcome[] = ["PASS", "WARN", "APPROVAL_REQUIRED", "BLOCK"];

/** Several server checks shown as one (e.g. both directions of a swap): worst outcome, all items */
export function mergeChecks(results: CheckResult[]): CheckResult | null {
  if (!results.length) return null;
  const outcome = results.reduce<CheckOutcome>(
    (worst, r) => (OUTCOME_RANK.indexOf(r.outcome) > OUTCOME_RANK.indexOf(worst) ? r.outcome : worst),
    "PASS",
  );
  const seen = new Set<string>();
  const items: CheckItem[] = [];
  for (const item of results.flatMap((r) => r.items)) {
    const key = JSON.stringify([item.ruleCode, item.staffId, item.date, item.params]);
    if (!seen.has(key)) {
      seen.add(key);
      items.push(item);
    }
  }
  return { ...results[0], outcome, items };
}
