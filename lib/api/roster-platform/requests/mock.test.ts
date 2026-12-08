import { describe, expect, it } from "vitest";
import { handleMockRequest } from "../common/mockServer";
import "./mock";
import type * as T from "./types";

const call = async <R,>(method: "GET" | "POST", path: string, body?: unknown) => {
  const r = await handleMockRequest(method, path, body);
  return { status: r.status, code: r.body.errorCode, data: r.body.responseData as R };
};
const search = async (over: Partial<T.RequestSearch> = {}) =>
  (await call<T.RequestSearchResult>("POST", "/roster/requests/search", { stationCodes: [], types: [], quickFilter: "ALL", needsMyAction: false, scope: "STATION", ...over })).data;
const detail = async (id: number) => (await call<T.RequestDetail>("GET", `/roster/requests/${id}`)).data;
const first = async (station: string, type: T.RequestType, f: (i: T.RequestListItem) => boolean = () => true) =>
  detail((await search({ stationCodes: [station], types: [type] })).items.find((i) => i.status === "PENDING" && f(i))!.requestId);
const reasonsFor = (d: T.CheckedResponse) => d.checkResult.items.filter((i) => i.canOverrideWithReason).map((i) => ({ ruleCode: i.ruleCode, reasonCode: "OTHER" }));

describe("requests mock", () => {
  it("has every type, and counters that match the list", async () => {
    const r = await search();
    const open = r.items.filter((i) => i.status === "PENDING");
    expect(new Set(open.map((i) => i.type)).size).toBe(6);
    expect(r.counters.byType.ALL).toBe(open.length);
    expect((await search({ types: ["OT"] })).counters.byType).toEqual(r.counters.byType);
    for (const i of r.items) {
      const d = await detail(i.requestId);
      expect(d.steps.filter((s) => s.state === "CURRENT").length).toBeLessThanOrEqual(1);
    }
  }, 60_000);

  it("gives approve buttons only where the user is the manager", async () => {
    expect((await first("HKT", "SWAP")).myActions).toEqual(["APPROVE", "REJECT"]);
    expect((await first("BKK", "SWAP", (i) => i.stage === "AWAITING_APPROVAL")).myActions).toEqual([]);
    expect((await call("POST", `/roster/requests/${(await first("BKK", "OT", (i) => i.stage === "AWAITING_APPROVAL")).request.requestId}/approve`, { dryRun: true })).code).toBe("FORBIDDEN");
  });

  it("approves a swap and changes the roster", async () => {
    const d = await first("HKT", "SWAP");
    const url = `/roster/requests/${d.request.requestId}/approve`;
    const dry = await call<T.CheckedResponse>("POST", url, { dryRun: true });
    expect(dry.data.checkResult.outcome).not.toBe("BLOCK");
    const body = { dryRun: false, rowVersion: d.request.rowVersion, overrideReasons: reasonsFor(dry.data) };
    expect((await call("POST", url, { ...body, rowVersion: 99 })).code).toBe("VERSION_CONFLICT");
    expect((await call("POST", url, body)).status).toBe(200);
    const c = (d.request as T.RequestOf<"SWAP">).payload.beforeAfter[0];
    const grid = await call<{ groups: { rows: { staff: { staffId: number }; cells: { date: string; shiftCode: string }[] }[] }[] }>("POST", "/roster/grid", { stationCode: "HKT", from: c.date, to: c.date, groupBy: "PERSON", filters: {}, include: {} });
    expect(grid.data.groups.flatMap((g) => g.rows).find((r) => r.staff.staffId === c.staffId)!.cells[0].shiftCode).toBe(c.after);
    expect((await call("POST", url, body)).code).toBe("INVALID_STATE");
  });

  it("fills an open shift; not picking the recommended person needs a reason", async () => {
    const list = (await call<T.CandidateList>("GET", "/roster/requests/501/candidates?includeIneligible=false")).data.items;
    expect(list.length).toBeGreaterThan(1);
    const url = "/roster/requests/501/assign";
    const rowVersion = (await detail(501)).request.rowVersion;
    expect((await call("POST", url, { dryRun: false, staffId: list[1].staffId, rowVersion })).status).toBe(400);
    const dry = await call<T.CheckedResponse>("POST", url, { dryRun: true, staffId: list[0].staffId });
    expect((await call("POST", url, { dryRun: false, staffId: list[0].staffId, rowVersion, overrideReasons: reasonsFor(dry.data) })).status).toBe(200);
    expect((await detail(501)).request.status).toBe("APPROVED");
  });

  it("an open shift preview adds nothing", async () => {
    const before = (await search()).items.length;
    const date = (await detail(501)).request.dateFrom;
    const r = await call<T.OpenShiftCreateResponse>("POST", "/roster/requests/open-shifts", { dryRun: true, stationCode: "BKK", date, shiftCode: "D", slots: 1, requirement: { role: "B1" }, closesAt: "2020-01-01T00:00:00Z", offerNow: true });
    expect(r.data.candidateCount).toBeGreaterThan(0);
    expect((await search()).items.length).toBe(before);
  });

  it("runs a call-out from My Work acknowledgement to close", async () => {
    const d = await first("BKK", "CALLOUT");
    const url = `/roster/requests/${d.request.requestId}`;
    const close = { rowVersion: d.request.rowVersion, reason: { code: "RESOLVED" }, outcome: "RESOLVED" };
    expect((await call("POST", `${url}/close`, close)).code).toBe("INVALID_STATE");
    const work = (await call<T.MyWork>("GET", "/roster/me/work")).data;
    const ack = work.pendingAcks[0];
    if (ack.kind === "ROSTER_VERSION") throw new Error("call-out should come first");
    expect(ack.kind).toBe("CALLOUT");
    await call("POST", `/roster/me/notifications/${ack.notificationId}/acknowledge`, { response: "ACK" });
    const callee = ((await detail(d.request.requestId)).request as T.RequestOf<"CALLOUT">).payload.callees[0];
    expect(callee.ackAt).toBeTruthy();
    await call("POST", `${url}/progress`, { staffId: callee.staffId, event: "ARRIVED" });
    expect((await call("POST", `${url}/close`, close)).status).toBe(200);
  });

  it("confirms actual OT row by row", async () => {
    const items = (await search({ stationCodes: ["HKT"], types: ["OT"] })).items.filter((i) => i.origin === "SYSTEM_ATTENDANCE");
    expect(items.length).toBe(2);
    const r = await call<{ results: { ok: boolean }[] }>("POST", "/roster/requests/ot/actuals/confirm", { items: [{ requestId: items[0].requestId, rowVersion: 1, decision: "CONFIRM", reason: { code: "DELAY" } }, { requestId: items[1].requestId, rowVersion: 1, decision: "CONFIRM", reason: { code: "" } }] });
    expect(r.data.results.map((x) => x.ok)).toEqual([true, false]);
  });

  it("My Work: swap request, open shifts and roster acknowledgement", async () => {
    const work = (await call<T.MyWork>("GET", "/roster/me/work")).data;
    expect(work.next7Days).toHaveLength(7);
    expect((await call<{ items: T.MyOpenShift[] }>("GET", "/roster/me/open-shifts")).data.items.length).toBeGreaterThan(0);
    expect((await search({ scope: "MINE" })).items.some((i) => i.myActions.includes("RESPOND"))).toBe(true);
    const a = work.pendingAcks.find((x) => x.kind === "ROSTER_VERSION");
    if (a?.kind !== "ROSTER_VERSION") throw new Error("no roster ack");
    expect((await call("POST", `/roster/me/roster-periods/${a.periodId}/acknowledge`, { version: a.version + 1 })).code).toBe("VERSION_CONFLICT");
    expect((await call("POST", `/roster/me/roster-periods/${a.periodId}/acknowledge`, { version: a.version })).status).toBe(200);
  });
});
