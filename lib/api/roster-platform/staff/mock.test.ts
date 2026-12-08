import { describe, expect, it } from "vitest";
import { handleMockRequest } from "../common/mockServer";
import "./mock";
import type * as T from "./types";

const call = async <R,>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown) => {
  const r = await handleMockRequest(method, path, body);
  return { status: r.status, code: r.body.errorCode, data: r.body.responseData as R, body: r.body as { total?: number; totalAll?: number } };
};
const f = { stationCode: "", positions: [] };

describe("staff mock", () => {
  it("counts people = B1 + B2 − both", async () => {
    const { data } = await call<T.EngineSummary>("POST", "/roster/engine-summary", { station: "BKK", stationBasis: "ACTUAL" });
    const rows = data.families.flatMap((x) => x.engines);
    expect(rows.length).toBeGreaterThan(5);
    for (const { capability: c } of rows) expect(c.unique).toBe(c.b1 + c.b2 - c.both);
    expect(data.actionItems.length).toBeGreaterThan(0);
  });
  it("finds a licence number without its dashes and hides restricted columns", async () => {
    const r = await call<T.StaffSearchData>("POST", "/roster/staff/search", { stationCode: "BKK", stationBasis: "HOME", positions: ["CS"], q: "tcar66", columns: ["name", "amelNo", "faaNo"], page: 1, perPage: 5 });
    expect(r.data.rows[0].matchedOn).toContain("amelNo");
    expect(r.data.maskedColumns).toEqual(["faaNo"]);
    expect(r.body.total).toBe(r.body.totalAll);
  });
  it("saves a column set once per version", async () => {
    const put = () => call<T.ColumnSet>("PUT", "/roster/me/column-sets/CS_LIST", { selected: ["name"], rowVersion: 0 });
    expect((await put()).data.selected).toEqual(["name"]);
    expect((await put()).code).toBe("VERSION_CONFLICT");
    expect((await call<T.ColumnSet>("DELETE", "/roster/me/column-sets/CS_LIST")).data.isDefault).toBe(true);
  });
  it("never changes a qualification, and does not notify twice in a day", async () => {
    expect((await call("POST", "/roster/qualifications", {})).code).toBe("READ_ONLY_SOURCE");
    const body = { ownerRole: "TRAINING", topic: "EXPIRING", targets: [{ refType: "QUALIFICATION", refId: 1 }], message: "", attachImpact: true, force: false };
    expect((await call<T.NoticeResult>("POST", "/roster/qualification-notices", { ...body, dryRun: true })).data.status).toBe("PREVIEW");
    expect((await call<T.NoticeResult>("POST", "/roster/qualification-notices", body)).data.status).toBe("SENT");
    expect((await call<T.NoticeResult>("POST", "/roster/qualification-notices", body)).data.status).toBe("ALREADY_NOTIFIED");
    expect((await call<T.NoticeResult>("POST", "/roster/qualification-notices", { ...body, force: true })).data.status).toBe("SENT");
    expect((await call("POST", "/roster/qualification-notices", { ...body, topic: "PROPOSE_COMPANY_AUTH" })).code).toBe("VALIDATION_FAILED");
  });
  it("gives every tab something, matching its count", async () => {
    const s = (await call<T.TrackingSummary>("POST", "/roster/qualification-tracking/summary", f)).data;
    const n = async (p: string) => (await call<unknown[]>("POST", `/roster/qualification-tracking/${p}/search`, f)).data.length;
    expect([await n("expiring"), await n("recency"), await n("pending")]).toEqual([s.tabs.expiring, s.tabs.recency, s.tabs.pending]);
    expect(s.tabs.trainingPlan).toBeGreaterThan(0);
    expect(new Set((await call<T.ExpiringRow[]>("POST", "/roster/qualification-tracking/expiring/search", f)).data.map((r) => r.qualification.id)).size).toBe(s.tabs.expiring);
  });
  it("sends a person to auto-roster once", async () => {
    const [r] = (await call<T.RecencyRow[]>("POST", "/roster/qualification-tracking/recency/search", f)).data;
    const body = { staffId: r.staff.staffId, aircraftTypeCode: r.aircraftTypeCode, until: "2027-01-31" };
    const id = (await call<{ boostId: number }>("POST", "/roster/recency-boosts", body)).data.boostId;
    expect((await call("POST", "/roster/recency-boosts", body)).code).toBe("VERSION_CONFLICT");
    expect((await call("DELETE", `/roster/recency-boosts/${id}`)).status).toBe(200);
  });
  it("does not let a Mech sign CRS, and answers 404 for nobody", async () => {
    const mech = (await call<T.MechSkills>("POST", "/roster/mech-staff/skills", { stationCode: "BKK", stationBasis: "HOME", q: "", jobTitleCodes: [], quickFilters: ["HAS_AMEL"], familiarizationTypes: [], page: 1, perPage: 5 })).data.rows[0].staff;
    const r = await call<T.QualificationCheckResult>("POST", "/roster/qualifications/check", { staffIds: [mech.staffId], role: "B1", at: "2026-12-20T05:00:00Z", gates: [3, 4, 5], context: { stationCode: "BKK", airlineCode: null, aircraftTypeCodes: ["A320"], engineCode: "V2500", workType: "FULL_CRS" } });
    expect(r.data.results[0].checkResult.outcome).toBe("BLOCK");
    expect((await call("GET", "/roster/staff/1/profile")).status).toBe(404);
  });
});
