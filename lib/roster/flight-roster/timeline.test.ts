import { describe, expect, it } from "vitest";
import type { CheckResult } from "@/lib/api/roster-platform/common/types";
import type { Flight, FlightAssignee, FlightRow } from "@/lib/api/roster-platform/flight-roster/types";
import { assigneesBySegment, barSpan, dayWindow, groundTimes, mergeChecks, packLanes } from "./timeline";

const flight = (sta: string, std: string, extra: Partial<Flight> = {}) => ({ sta, std, ...extra }) as Flight;
const row = (id: number, sta: string, std: string) => ({ flight: { ...flight(sta, std), flightId: id } }) as FlightRow;

describe("dayWindow", () => {
  it("uses the station day for LT and the UTC day for UTC", () => {
    expect(new Date(dayWindow("2026-12-17", "Asia/Bangkok", "LT").start).toISOString()).toBe("2026-12-16T17:00:00.000Z");
    expect(new Date(dayWindow("2026-12-17", "Asia/Tokyo", "LT").end).toISOString()).toBe("2026-12-17T15:00:00.000Z");
    expect(new Date(dayWindow("2026-12-17", "Asia/Bangkok", "UTC").start).toISOString()).toBe("2026-12-17T00:00:00.000Z");
  });
});

describe("bars", () => {
  const win = dayWindow("2026-12-17", "Asia/Bangkok", "UTC");
  it("prefers actual, then estimated times", () => {
    const g = groundTimes(flight("2026-12-17T06:00:00Z", "2026-12-17T07:00:00Z", { eta: "2026-12-17T06:30:00Z", atd: "2026-12-17T08:00:00Z" }));
    expect(new Date(g.start).toISOString()).toContain("06:30");
    expect(new Date(g.end).toISOString()).toContain("08:00");
  });
  it("clips to the day and drops flights outside it", () => {
    expect(barSpan(flight("2026-12-17T06:00:00Z", "2026-12-17T12:00:00Z"), win)).toEqual({ left: 25, width: 25 });
    expect(barSpan(flight("2026-12-16T18:00:00Z", "2026-12-17T06:00:00Z"), win)).toEqual({ left: 0, width: 25 });
    expect(barSpan(flight("2026-12-18T00:00:00Z", "2026-12-18T01:00:00Z"), win)).toBeNull();
  });
  it("packs without overlap", () => {
    const lanes = packLanes([
      row(1, "2026-12-17T01:00:00Z", "2026-12-17T03:00:00Z"),
      row(2, "2026-12-17T02:00:00Z", "2026-12-17T04:00:00Z"),
      row(3, "2026-12-17T03:00:00Z", "2026-12-17T05:00:00Z"),
    ]);
    expect(lanes.map((l) => l.map((r) => r.flight.flightId))).toEqual([[1, 3], [2]]);
  });
});

describe("assigneesBySegment", () => {
  it("separates CS from Mech and puts Receive before Release", () => {
    const a = (role: string, segmentKind: string) => ({ role, segmentKind }) as FlightAssignee;
    const list = [a("B1", "RELEASE"), a("B2", "RECEIVE"), a("CS_AS_MECH", "RECEIVE")];
    expect(assigneesBySegment(list, "CS").map((s) => s.kind)).toEqual(["RECEIVE", "RELEASE"]);
    expect(assigneesBySegment(list, "MECH")).toHaveLength(1);
  });
});

describe("mergeChecks", () => {
  const item = (ruleCode: string, staffId: number) => ({ gate: null, ruleCode, staffId, severity: "WARN" as const, canOverrideWithReason: true });
  const result = (outcome: CheckResult["outcome"], items: CheckResult["items"]): CheckResult => ({ outcome, items, ruleSetVersion: "1", checkedAt: "" });
  it("keeps the worst outcome and every different item", () => {
    const m = mergeChecks([result("WARN", [item("OVERLAP", 1)]), result("BLOCK", [item("OVERLAP", 1), item("OVERLAP", 2)])]);
    expect(m?.outcome).toBe("BLOCK");
    expect(m?.items).toHaveLength(2);
    expect(mergeChecks([])).toBeNull();
  });
});
