import { describe, expect, it } from "vitest";
import { handleMockRequest } from "../common/mockServer";
import en from "@/messages/en.json";
import "./mock";
import { ASSUMPTION_GROUPS } from "./types";
import type * as T from "./types";

const call = async <R,>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown) => {
  const r = await handleMockRequest(method, path, body);
  return { status: r.status, code: r.body.errorCode, data: r.body.responseData as R };
};
const P = "/roster/manpower-plans";

describe("manpower plan mock", () => {
  it("nets rotations and transfers to zero for the organisation", async () => {
    const { data } = await call<T.PlanOverview>("GET", `${P}/32/overview?position=CS&from=2027-01&to=2027-12`);
    const moves = data.stations.flatMap((s) => s.lineRows.filter((l) => l.kind !== "HIRE" && l.kind !== "TYPE_COURSE"));
    expect(moves.flatMap((l) => l.cells).length).toBeGreaterThan(1);
    expect(moves.flatMap((l) => l.cells).reduce((n, c) => n + c.value, 0)).toBe(0);
  });
  it("keeps an approved plan read-only and asks a reason for warnings", async () => {
    const line = { stationCode: "BKK", position: "CS", kind: "HIRE", quantity: 1, startMonth: "2027-01" };
    expect((await call("POST", `${P}/31/lines`, line)).code).toBe("PLAN_VERSION_NOT_EDITABLE");
    expect((await call("POST", `${P}/32/lines`, line)).code).toBe("OVERRIDE_REASON_REQUIRED");
    const dry = await call<T.LineResult>("POST", `${P}/32/lines`, { ...line, startMonth: "2028-06", dryRun: true });
    expect(dry.data.checkResult.outcome).toBe("PASS");
    expect((await call("POST", `${P}/32/lines`, { position: "CS", kind: "ROTATE", quantity: 1, fromStationCode: "BKK", toStationCode: "BKK", startDate: "2027-05-01", endDate: "2027-05-31" })).code).toBe("RULE_BLOCKED");
  });
  it("locks a transfer once HR has issued the order, and one person cannot approve twice", async () => {
    const get = async (id: number) => (await call<T.StaffTransfer>("GET", `/roster/staff-transfers/${id}`)).data;
    let t = await get(44);
    expect((await call("POST", "/roster/staff-transfers/44/approve", { role: "LM_MANAGER", rowVersion: t.rowVersion })).status).toBe(200);
    t = await get(44);
    expect((await call("POST", "/roster/staff-transfers/44/approve", { role: "HR", rowVersion: t.rowVersion })).code).toBe("SELF_APPROVAL_NOT_ALLOWED");
    t = await get(45);
    await call("POST", "/roster/staff-transfers/45/hr-order", { orderNo: "HR-1", orderDate: "2027-01-20", effectiveDate: "2027-04-01", rowVersion: t.rowVersion });
    t = await get(45);
    expect([t.status, t.locked, t.allowedActions]).toEqual(["HR_ORDERED", true, ["REVOKE_ORDER"]]);
    expect((await call("POST", "/roster/staff-transfers/45/cancel", { rowVersion: t.rowVersion })).code).toBe("TRANSFER_LOCKED");
  });
});

describe("scenario mock", () => {
  it("needs a reason when the recommendation is not followed, and allows 4 options at most", async () => {
    const { data: s } = await call<T.Scenario>("GET", "/roster/manpower-scenarios/7");
    const other = s.options.find((o) => o.optionId !== s.recommendedOptionId)!;
    const body = { optionId: other.optionId, reviewConditions: [], reviewDate: "2027-10-01", rowVersion: s.rowVersion };
    expect((await call("POST", "/roster/manpower-scenarios/7/decide", body)).code).toBe("DECISION_REASON_REQUIRED");
    expect((await call("POST", "/roster/manpower-scenarios/7/options", {})).code).toBe("SCENARIO_OPTION_LIMIT");
    const sent = await call<T.Scenario>("POST", "/roster/manpower-scenarios/7/decide", { ...body, reason: { code: "BUDGET" } });
    expect(sent.data.allowedActions).not.toContain("APPROVE");
  });
});

describe("assumption mock", () => {
  it("applies the planner's own values and sends others to the owner", async () => {
    const group = async (g: string) => (await call<T.AssumptionGroupDetail>("GET", `/roster/manpower-assumptions/groups/${g}?planYear=2027`)).data;
    const change = (valueId: number, newValue: number, dryRun = false) => call<T.ChangePreview>("POST", "/roster/manpower-assumptions/changes", { assumptionSetId: 5, items: [{ valueId, newValue }], dryRun });
    const sick = (await group("ALLOWANCE")).values.find((v) => v.key === "ALLOWANCE.SICK" && v.scope.position === "CS")!;
    const preview = await change(sick.valueId, 40, true);
    expect(preview.data.impact.length).toBeGreaterThan(0);
    expect((await change(sick.valueId, 12)).data.status).toBe("PENDING_OWNER_CONFIRMATION");
    expect((await change(sick.valueId, 13)).code).toBe("ASSUMPTION_CHANGE_PENDING");
    const margin = (await group("ALERT_THRESHOLD")).values.find((v) => v.key === "ALERT.TIGHT_MARGIN")!;
    expect((await change(margin.valueId, 2)).data.status).toBe("CONFIRMED");
  });
});

describe("assumption keys", () => {
  it("follow api-spec/05 §11.2 and every one has a label", async () => {
    const has = (tree: unknown, path: string) => typeof path.split(".").reduce((o, p) => (o as Record<string, unknown> | undefined)?.[p], tree) === "string";
    const text = en.RosterPlatform.manpower.assumption;
    for (const g of ASSUMPTION_GROUPS) {
      const { data } = await call<T.AssumptionGroupDetail>("GET", `/roster/manpower-assumptions/groups/${g}?planYear=2027`);
      for (const v of data.values) {
        expect(v.key).toMatch(/^(SHIFT_PATTERN|DEMAND|ALLOWANCE|LEAD_TIME|COUNT|ALERT)\.[A-Z0-9_]+$/);
        // Shifts are shown as a table, without a label
        if (v.key !== "SHIFT_PATTERN.SHIFTS") expect([v.key, has(text.key, v.key)]).toEqual([v.key, true]);
        for (const o of v.options ?? []) expect([o, has(text.option, o)]).toEqual([o, true]);
      }
    }
    const leads = await call<T.LeadTimeItem[]>("GET", `${P}/32/stations/BKK/lead-times`);
    for (const s of leads.data.flatMap((x) => x.steps)) expect([s.key, has(text.key, s.key)]).toEqual([s.key, true]);
  });
});
