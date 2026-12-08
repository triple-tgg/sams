import { describe, expect, it } from "vitest";
import { handleMockRequest } from "../common/mockServer";
import { flightsOfDay } from "../flight-roster/mockData";
import "../schedule/mock";
import "./mock";
import type * as T from "./types";

const call = async <R,>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown) => {
  const r = await handleMockRequest(method, path, body);
  return { status: r.status, code: r.body.errorCode, data: r.body.responseData as R, body: r.body as { total?: number } };
};
const now = new Date().toISOString();
const month = now.slice(0, 7);
const f: T.ReportFilter = { period: { from: `${Number(month.slice(0, 4)) - 1}-${month.slice(5)}`, to: month }, stationCodes: ["BKK"] };
const day = 86_400_000;
const audit: T.AuditSearch = { dateFrom: new Date(Date.now() - 60 * day).toISOString(), dateTo: new Date(Date.now() + day).toISOString(), stationCodes: [], actorKinds: [], categories: [], missingReason: false, page: 1, perPage: 200 };

describe("reports mock", () => {
  it("adds up the OT of each person", async () => {
    const people = await call<T.OtByPerson>("POST", "/roster/reports/ot-by-person", { ...f, page: 1, perPage: 500 });
    expect(people.status).toBe(200);
    expect(people.data.rows).toHaveLength(people.body.total!);
    for (const r of people.data.rows) expect(r.otPlannedMin + r.otUnplannedMin).toBe(r.otTotalMin);
    for (const r of people.data.rows) expect(r.perMonth).toHaveLength(people.data.months.length);
    expect(people.data.stats.countedPersons + people.data.stats.excluded.length).toBe(people.body.total);
  });
  it("rejects a period over 24 months and a station out of scope", async () => {
    expect((await call("POST", "/roster/reports/coverage-sla", { ...f, period: { from: "2020-01", to: month } })).code).toBe("VALIDATION_FAILED");
    expect((await call("POST", "/roster/reports/coverage-sla", { ...f, stationCodes: ["ZZZ"] })).code).toBe("FORBIDDEN");
  });
  it("finds only edits without a reason, newest first", async () => {
    const { data } = await call<T.AuditRow[]>("POST", "/roster/audit-logs/search", { ...audit, missingReason: true });
    expect(data.length).toBeGreaterThan(0);
    expect(data.every((x) => x.reasonRequired && !x.reason)).toBe(true);
    expect(data.map((x) => x.at)).toEqual(data.map((x) => x.at).sort().reverse());
  });
  it("refuses an audit category the user may not see, and more than 366 days", async () => {
    expect((await call("POST", "/roster/audit-logs/search", { ...audit, categories: ["PERSONAL_DATA_VIEW"] })).code).toBe("FORBIDDEN");
    expect((await call("POST", "/roster/audit-logs/search", { ...audit, dateFrom: "2020-01-01T00:00:00Z" })).code).toBe("VALIDATION_FAILED");
  });
  it("finds who looked after an aircraft", async () => {
    const date = now.slice(0, 10);
    const reg = flightsOfDay("BKK", date).find((x) => x.registration)!.registration!;
    const { data } = await call<T.PointInTime>("POST", "/roster/audit-logs/point-in-time", { registration: reg.toLowerCase(), at: `${date}T05:00:00Z` });
    expect(data.flight.registration).toBe(reg);
    expect(data.people.length).toBeGreaterThan(0);
    expect((await call("POST", "/roster/audit-logs/point-in-time", { registration: "NOPE", at: now })).code).toBe("NOT_FOUND");
  });
  it("lets only the owner change a saved report", async () => {
    const { data } = await call<T.Subscription[]>("POST", "/roster/report-subscriptions/search", {});
    const [other, own] = data;
    expect((await call("PUT", `/roster/report-subscriptions/${other.id}`, other)).code).toBe("FORBIDDEN");
    expect((await call("DELETE", `/roster/report-subscriptions/${other.id}`)).code).toBe("FORBIDDEN");
    expect((await call("PUT", `/roster/report-subscriptions/${own.id}`, own)).status).toBe(200);
    expect((await call("PUT", `/roster/report-subscriptions/${own.id}`, own)).code).toBe("VERSION_CONFLICT");
  });
});
