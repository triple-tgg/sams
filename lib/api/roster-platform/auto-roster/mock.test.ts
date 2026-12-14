import { afterEach, describe, expect, it, vi } from "vitest";
import { handleMockRequest } from "../common/mockServer";
import "../schedule/mock";
import "./mock";
import type * as T from "./types";

const base = "/roster/auto-roster/runs";
const call = async <R,>(method: "GET" | "POST" | "PUT", path: string, body?: unknown) => {
  const r = await handleMockRequest(method, path, body);
  return { status: r.status, code: r.body.errorCode, data: r.body.responseData as R };
};
afterEach(() => vi.restoreAllMocks());

describe("auto-roster mock", () => {
  it("calculates, never adds a broken hard rule, and saves a new draft version once", async () => {
    const run = (await call<T.AutoRosterRun[]>("POST", `${base}/search`, {})).data[0];
    expect((await call("POST", `${base}/${run.runId}/accept`, { mode: "ALL", unresolvedDecisions: [], expectedVersionNo: run.baseVersionNo, overrideReasons: [] })).code).toBe("INVALID_STATE");
    const weights = await call<T.AutoRosterRun>("PUT", `${base}/${run.runId}/weights`, { rowVersion: run.rowVersion, softWeights: [{ ruleId: 41, weight: 10 }] });
    expect((await call("PUT", `${base}/${run.runId}/weights`, { rowVersion: weights.data.rowVersion, softWeights: [{ ruleId: 20, weight: 1 }] })).code).toBe("VALIDATION_FAILED");
    expect((await call<T.AutoRosterRun>("POST", `${base}/${run.runId}/compute`, { rowVersion: weights.data.rowVersion })).data.status).toBe("COMPUTING");
    expect((await call("POST", base, { periodId: run.basePeriodId, startDate: run.startDate, endDate: run.endDate })).code).toBe("RUN_IN_PROGRESS");
    const later = Date.now() + 60_000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    expect((await call<T.AutoRosterRun>("GET", `${base}/${run.runId}`)).data.status).toBe("COMPLETED");
    const { data: result } = await call<T.RunResult>("GET", `${base}/${run.runId}/result`);
    expect(result.metrics.solver.hardRuleViolations).toBeLessThanOrEqual(result.metrics.base.hardRuleViolations);
    expect(result.metrics.solver.nightSpread.diff).toBeLessThanOrEqual(result.metrics.base.nightSpread.diff);
    const accept = (extra: object) => call<T.AcceptResult>("POST", `${base}/${run.runId}/accept`, { mode: "ALL", unresolvedDecisions: [], expectedVersionNo: run.baseVersionNo, overrideReasons: [], ...extra });
    expect((await accept({ expectedVersionNo: 1 })).code).toBe("VERSION_CONFLICT");
    expect((await accept({ unresolvedDecisions: [{ slotId: "u-1", alternativeId: "a-2" }] })).code).toBe("OVERRIDE_REASON_REQUIRED");
    expect((await accept({ unresolvedDecisions: [{ slotId: "u-1", alternativeId: "a-3" }] })).code).toBe("RULE_BLOCKED");
    expect((await accept({})).data.versionNo).toBe(run.baseVersionNo + 1);
    expect((await accept({})).code).toBe("INVALID_STATE");
  });
});
