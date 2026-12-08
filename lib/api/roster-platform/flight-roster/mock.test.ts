import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { handleMockRequest } from "../common/mockServer";
import "./mock";
import { __test, mockTriggers } from "./mock";
import { activeAssignmentsOfSegment, flightsOfDay, segmentsOfFlight, staffOf, store, todayAt } from "./mockData";
import type { FlightDetail, FlightRow, SwapResponse } from "./types";

// 08:00 in Bangkok: late in the evening too few flights are left today to find a swap
vi.hoisted(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-07T01:00:00Z") });
});
afterAll(() => {
  vi.useRealTimers();
});

const call = async (method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown) => handleMockRequest(method, path, body);
const data = <T>(res: { body: { responseData: unknown } }) => res.body.responseData as T;

const today = todayAt("BKK");

/** Future, serviced BKK flights of today that have a B1 assignment */
function futureFlightsWithB1() {
  const now = Date.now();
  return flightsOfDay("BKK", today)
    .map((f) => ({ f, row: __test.buildRow(f) }))
    .filter(({ row }) => row.phase === "INCOMING" && !row.flags.isCancelled && !row.flags.isNotServiced && Date.parse(row.flight.sta) > now + 30 * 60000)
    .filter(({ row }) => row.assignees.some((a) => a.role === "B1"));
}

describe("flight roster mock", () => {
  beforeAll(() => {
    flightsOfDay("BKK", today);
  });

  it("generates a realistic BKK day and nothing for a SETUP station", async () => {
    const res = await call("POST", "/roster/flights/day-view", { filter: { stationCodes: ["BKK"], dateFrom: today, dateTo: today } });
    expect(res.status).toBe(200);
    const day = data<{ cards: { today: { total: number } }; aircraftRows: unknown[] }>(res);
    expect(day.cards.today.total).toBeGreaterThan(50);
    expect(day.aircraftRows.length).toBeGreaterThan(10);
    expect(flightsOfDay("FUK", today)).toHaveLength(0);
  });

  it("a dryRun assign does not change state", async () => {
    const { row } = futureFlightsWithB1()[0];
    const segmentId = row.assignees[0].segmentId;
    const other = staffOf("BKK").find((s) => s.position === "CS" && !row.assignees.some((a) => a.staff.staffId === s.staffId))!;
    const before = { count: store.assignments.size, version: store.version, onSeg: activeAssignmentsOfSegment(segmentId).length };
    const res = await call("POST", "/roster/assignments", { segmentId, staffId: other.staffId, role: "B1", level: "ACTUAL", dryRun: true });
    expect(res.status).toBe(200);
    expect(data<{ change: unknown }>(res).change).toBeNull();
    expect(store.assignments.size).toBe(before.count);
    expect(store.version).toBe(before.version);
    expect(activeAssignmentsOfSegment(segmentId)).toHaveLength(before.onSeg);
  });

  it("blocks a Mech in a CS slot with 422 RULE_BLOCKED", async () => {
    const { row } = futureFlightsWithB1()[0];
    const mech = staffOf("BKK").find((s) => s.position === "MECH" && !s.isOjt)!;
    const res = await call("POST", "/roster/assignments", { segmentId: row.assignees[0].segmentId, staffId: mech.staffId, role: "B1", level: "ACTUAL" });
    expect(res.status).toBe(422);
    expect(res.body.errorCode).toBe("RULE_BLOCKED");
    const check = res.body.responseData as { outcome: string; items: { ruleCode: string }[] };
    expect(check.outcome).toBe("BLOCK");
    expect(check.items.map((i) => i.ruleCode)).toContain("ROLE_NOT_ALLOWED");
  });

  it("answers 409 VERSION_CONFLICT for a stale rowVersion", async () => {
    const { row } = futureFlightsWithB1()[0];
    const a = row.assignees[0];
    const other = staffOf("BKK").find((s) => s.position === "CS" && s.staffId !== a.staff.staffId)!;
    const res = await call("POST", `/roster/assignments/${a.assignmentId}/reassign`, {
      rowVersion: 999,
      newStaffId: other.staffId,
      reason: { code: "DELAY" },
    });
    expect(res.status).toBe(409);
    expect(res.body.errorCode).toBe("VERSION_CONFLICT");
  });

  it("swaps two people and updates both flights", async () => {
    const flights = futureFlightsWithB1();
    let done = false;
    // Find a pair the mock rules let through, then swap it for real
    for (let i = 0; i < flights.length && !done; i++) {
      for (let j = i + 1; j < flights.length && !done; j++) {
        const A = flights[i].row;
        const B = flights[j].row;
        const dry = await call("POST", "/roster/assignments/swap", {
          flightIdA: A.flight.flightId,
          flightIdB: B.flight.flightId,
          pairs: [],
          reason: { code: "WORKLOAD" },
          dryRun: true,
        });
        const pair = data<SwapResponse>(dry).pairs.find(
          (p) => p.role === "B1" && p.aToB.checkResult.outcome === "PASS" && p.bToA.checkResult.outcome === "PASS",
        );
        if (!pair) continue;
        const aBefore = store.assignments.get(pair.assignmentIdA)!;
        const bBefore = store.assignments.get(pair.assignmentIdB)!;
        const staffA = aBefore.staffId;
        const staffB = bBefore.staffId;
        const versionA = aBefore.rowVersion;
        const res = await call("POST", "/roster/assignments/swap", {
          flightIdA: A.flight.flightId,
          flightIdB: B.flight.flightId,
          pairs: [{ assignmentIdA: pair.assignmentIdA, assignmentIdB: pair.assignmentIdB, rowVersionA: versionA, rowVersionB: bBefore.rowVersion }],
          reason: { code: "WORKLOAD" },
        });
        expect(res.status).toBe(200);
        expect(data<SwapResponse>(res).change?.type).toBe("SWAP");
        const detailA = data<FlightDetail>(await call("GET", `/roster/flights/${A.flight.flightId}`));
        const detailB = data<FlightDetail>(await call("GET", `/roster/flights/${B.flight.flightId}`));
        // The swapped assignment rows now carry the other person on each flight
        const who = (d: FlightDetail, assignmentId: number) => d.row.assignees.find((x) => x.assignmentId === assignmentId)?.staff.staffId;
        expect(who(detailA, pair.assignmentIdA)).toBe(staffB);
        expect(who(detailB, pair.assignmentIdB)).toBe(staffA);
        expect(store.assignments.get(pair.assignmentIdA)!.rowVersion).toBe(versionA + 1);
        done = true;
      }
    }
    expect(done).toBe(true);
  }, 60_000);

  it("a dryRun ops edit leaves the flight untouched", async () => {
    const { f } = futureFlightsWithB1()[0];
    const version = f.rowVersion;
    const segStart = segmentsOfFlight(f.flightId)[0].startAt;
    const eta = new Date(Date.parse(f.sta) + 45 * 60000).toISOString().replace(/\.\d{3}Z$/, "Z");
    const res = await call("PUT", `/roster/flights/${f.flightId}/ops`, { rowVersion: version, eta, dryRun: true });
    expect(res.status).toBe(200);
    expect(data<{ row: FlightRow }>(res).row.flight.eta).toBe(eta);
    expect(store.flights.get(f.flightId)!.rowVersion).toBe(version);
    expect(store.flights.get(f.flightId)!.opsOverride).toBeNull();
    expect(segmentsOfFlight(f.flightId)[0].startAt).toBe(segStart);
  });

  it("needs override reasons for a warning and saves with them", async () => {
    const { row } = futureFlightsWithB1().find((x) => x.row.staffing.status === "COVERED")!;
    const a = row.assignees.find((x) => x.role === "B1")!;
    const rowVersion = store.assignments.get(a.assignmentId)!.rowVersion;
    const res = await call("POST", `/roster/assignments/${a.assignmentId}/remove`, { rowVersion, reason: { code: "WORKLOAD" } });
    // Removing the only B1 makes the flight short: WARN needs a reason
    expect(res.status).toBe(422);
    expect(res.body.errorCode).toBe("OVERRIDE_REASON_REQUIRED");
    const ok = await call("POST", `/roster/assignments/${a.assignmentId}/remove`, {
      rowVersion,
      reason: { code: "WORKLOAD" },
      overrideReasons: [{ ruleCode: "FLIGHT_BECOMES_SHORT", reasonCode: "WORKLOAD" }],
    });
    expect(ok.status).toBe(200);
    expect(store.assignments.get(a.assignmentId)!.active).toBe(false);
  });

  it("has one rule trigger person per BKK team", () => {
    expect(mockTriggers("BKK").map((t) => t.trigger).sort()).toEqual(["NO_CUSTOMER_AUTH", "NO_TYPE_RATING", "PARTIAL_TYPE_RATING", "REST_SHORT"]);
  });

  it("forbids attaching a THF where the user has no THF right", async () => {
    const awaiting = flightsOfDay("BKK", today).find((f) => __test.eff(f).phase === "AWAITING_THF");
    if (!awaiting) return; // depends on the time of day
    const res = await call("POST", `/roster/flights/${awaiting.flightId}/attach-thf`, { lineMaintenancesId: 1, rowVersion: awaiting.rowVersion });
    expect(res.status).toBe(403);
    expect(res.body.errorCode).toBe("FORBIDDEN");
  });
});
