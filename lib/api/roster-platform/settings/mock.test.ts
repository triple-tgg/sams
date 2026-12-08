import { describe, expect, it } from "vitest";
import { handleMockRequest } from "../common/mockServer";
import "./mock";
import type * as T from "./types";

const call = async <R,>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown) => {
  const r = await handleMockRequest(method, path, body);
  return { status: r.status, code: r.body.errorCode, data: r.body.responseData as R };
};
const rules = async () => (await call<T.RuleItem[]>("POST", "/roster/rules/search", { ruleSetIds: [1], kind: "HARD", includePendingDraft: true })).data;
const rule = async (code: string) => (await rules()).find((r) => r.code === code)!;

describe("rules mock", () => {
  it("refuses a value looser than its source", async () => {
    const r = await rule("REST_BETWEEN_SHIFTS");
    const body = { params: { minMinutes: 500 }, action: r.action, effectiveFrom: "2027-02-01", changeReason: "x", rowVersion: r.rowVersion, dryRun: true };
    expect((await call("PUT", `/roster/rules/${r.ruleId}`, body)).code).toBe("RULE_LOOSER_THAN_SOURCE");
    expect((await call("PUT", `/roster/rules/${r.ruleId}`, { ...body, params: { minMinutes: 600 } })).status).toBe(200);
  });
  it("saves a draft, sends it, and does not let the author approve it", async () => {
    const r = await rule("CONTINUOUS_WORK");
    await call("PUT", `/roster/rules/${r.ruleId}`, { params: { maxMinutes: 200 }, action: r.action, effectiveFrom: "2027-02-01", changeReason: "x", rowVersion: r.rowVersion });
    expect((await rule("CONTINUOUS_WORK")).pendingDraft?.status).toBe("DRAFT");
    expect((await call("POST", `/roster/rules/${r.ruleId}/submit`, {})).status).toBe(200);
    const sent = await rule("CONTINUOUS_WORK");
    expect([sent.pendingDraft?.status, sent.canApprove, sent.canPropose]).toEqual(["PENDING_APPROVAL", false, false]);
    expect((await call("POST", `/roster/rules/${r.ruleId}/approve`, { version: 2 })).code).toBe("SELF_APPROVAL_NOT_ALLOWED");
  });
  it("lets only the owner approve", async () => {
    const r = await rule("FLIGHT_OVERLAP");
    expect(r.canApprove).toBe(true);
    await call("POST", `/roster/rules/${r.ruleId}/approve`, { version: 2 });
    expect((await rule("FLIGHT_OVERLAP")).params).toEqual({ maxMinutes: 10 });
    expect((await call<T.RuleImpact>("POST", `/roster/rules/${r.ruleId}/impact`, { params: { maxMinutes: 5 } })).status).toBe(200);
  });
});

describe("teams and manning mock", () => {
  it("blocks a team change that parts an OJT from the mentor", async () => {
    const { data } = await call<T.TeamSetup>("POST", "/roster/teams/search", { stationCode: "BKK" });
    const from = data.teams.find((t) => t.members.some((m) => m.role === "OJT"))!;
    const ojt = from.members.find((m) => m.role === "OJT")!;
    const teams = data.teams.map((t, i) => ({ ...t, members: t === from ? t.members.filter((m) => m !== ojt) : t === data.teams.filter((x) => !x.members.some((m) => m.staffId === ojt.mentorStaffId) && x !== from)[0] ? [...t.members, ojt] : t.members, patternStartDay: i + 1 }));
    const check = await call<T.TeamCoverage>("POST", "/roster/stations/BKK/teams/coverage-check", { teams, flightMonth: "2027-01" });
    expect(check.data.gaps.map((g) => g.code)).toContain("OJT_SEPARATED_FROM_MENTOR");
    expect((await call("PUT", "/roster/stations/BKK/teams", { effectiveFrom: "2027-01-01", rowVersion: data.rowVersion, teams, overrideReasons: [] })).code).toBe("RULE_BLOCKED");
  });
  it("keeps the approved manning until the change is approved", async () => {
    const list = async () => (await call<T.ManningSearch>("POST", "/roster/manning-standards/search", { stationCode: "BKK" })).data.items;
    const m = (await list()).find((i) => i.canApprove)!;
    expect(m.mech).toBe(1);
    await call("POST", `/roster/manning-standards/${m.id}/approve`, {});
    const after = (await list()).find((i) => i.id === m.id)!;
    expect([after.mech, after.pendingChange]).toEqual([2, null]);
  });
});

describe("stations and roles mock", () => {
  it("does not activate a station that is not ready", async () => {
    expect((await call("POST", "/roster/station-setups/FUK/activate", { dryRun: false })).code).toBe("STATION_SETUP_INCOMPLETE");
  });
  it("keeps roles from SSO read-only and needs an end date for acting roles", async () => {
    const { data } = await call<T.RoleAssignment[]>("POST", "/roster/role-assignments/search", { q: "", roles: [], stationCodes: [], statuses: ["ACTIVE"] });
    const sso = data.find((a) => a.source === "SSO")!;
    expect((await call("POST", `/roster/role-assignments/${sso.id}/revoke`, {})).code).toBe("READ_ONLY_SOURCE");
    expect((await call("POST", "/roster/role-assignments", { userId: sso.userId, role: "QA", stationCodes: ["BKK"], isActing: true, validFrom: "2027-01-01", validTo: null })).code).toBe("VALIDATION_FAILED");
  });
});

describe("countries mock", () => {
  it("adds a country once and only saves the latest version", async () => {
    const body = { code: "SG", name: "Singapore", timezone: "Asia/Singapore", regulator: "CAAS", privacyLaw: "PDPA", laborRuleSetId: null };
    expect((await call("POST", "/roster/countries", body)).status).toBe(200);
    expect((await call("POST", "/roster/countries", body)).code).toBe("VALIDATION_FAILED");
    expect((await call("PUT", "/roster/countries/SG", { ...body, rowVersion: 0 })).code).toBe("VERSION_CONFLICT");
    const th = (await call<T.Country[]>("POST", "/roster/countries/search", {})).data.find((c) => c.code === "TH")!;
    expect(th.laborRuleSet?.summary).toEqual({ normalDailyMin: 480, normalWeeklyMin: 2880, otCap7dMin: 2160 });
  });
});
