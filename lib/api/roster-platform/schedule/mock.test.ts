import { describe, expect, it } from "vitest";
import { handleMockRequest } from "../common/mockServer";
import "./mock";
import { addMonths, monthEnd } from "@/lib/roster/schedule/grid";
import { todayAt } from "../flight-roster/mockData";
import type * as T from "./types";

const call = async <R,>(method: "GET" | "POST", path: string, body?: unknown) => {
  const r = await handleMockRequest(method, path, body);
  return { status: r.status, code: r.body.errorCode, data: r.body.responseData as R };
};
const next = addMonths(todayAt("BKK"), 1);
const grid = async (stationCode: string, from = next) =>
  (await call<T.RosterGridView>("POST", "/roster/grid", { stationCode, from, to: monthEnd(from), groupBy: "PERSON", filters: {}, include: { checkItems: true, coverage: true, hours: true } })).data;
const list = async () => (await call<T.PeriodSearchResult>("POST", "/roster/periods/search", { stationCodes: [], month: next.slice(0, 7), includeNotStarted: true })).data.items;
const id = async (st: string) => (await list()).find((p) => p.stationCode === st)!.periodId!;
/** An editable off day that becomes a day shift */
const pick = async (st: string, outcome: string) => {
  const g = await grid(st);
  const p = g.periods[0];
  for (const row of g.groups.flatMap((x) => x.rows))
    for (const c of row.cells) {
      if (!c.editable || c.shiftCode !== "OFF" || c.leave) continue;
      const body = { dryRun: true, expectedVersionNo: p.currentVersion, changes: [{ staffId: row.staff.staffId, date: c.date, shiftCode: "D", rowVersion: c.rowVersion }] };
      const r = await handleFast(p.periodId, body);
      if (r.data.outcome === outcome) return { p, body, r };
    }
  throw new Error(`no ${outcome} cell`);
};
const handleFast = (periodId: number, body: unknown) => call<T.CellChangesResponse>("POST", `/roster/periods/${periodId}/cell-changes`, body);

describe("schedule mock", () => {
  it("shows every status next month and a full grid", async () => {
    const items = await list();
    expect(new Set(items.map((i) => i.status))).toEqual(new Set(["DRAFT", "IN_REVIEW", "APPROVED", "PUBLISHED", "NOT_STARTED"]));
    const g = await grid("BKK");
    expect(g.groups[0].rows.length).toBeGreaterThan(60);
    expect(g.groups[0].rows[0].cells).toHaveLength(g.days.length);
  }, 20000);

  it("saves a passing draft edit, and refuses a blocked one and an old version", async () => {
    const ok = await pick("BKK", "PASS");
    expect((await handleFast(ok.p.periodId, { ...ok.body, dryRun: false })).data.applied).toBe(true);
    // Same rowVersion again
    expect((await handleFast(ok.p.periodId, { ...ok.body, dryRun: false })).code).toBe("VERSION_CONFLICT");
    const bad = await pick("BKK", "BLOCK");
    expect(await handleFast(bad.p.periodId, { ...bad.body, dryRun: false })).toMatchObject({ status: 422, code: "RULE_BLOCKED" });
  }, 60000);

  it("needs a reason after publish and makes a new version", async () => {
    const x = await pick("CEI", "PASS");
    expect((await handleFast(x.p.periodId, { ...x.body, dryRun: false })).code).toBe("VALIDATION_FAILED");
    const r = await handleFast(x.p.periodId, { ...x.body, dryRun: false, reason: { code: "SICK" } });
    expect(r.data).toMatchObject({ applied: true, newVersionCreated: true, versionNo: x.p.currentVersion + 1 });
  }, 30000);

  it("walks submit, approve and publish with the right people", async () => {
    const b = await id("BKK");
    const d = (await call<T.PeriodDetail>("GET", `/roster/periods/${b}`)).data;
    const v = d.period.currentVersion;
    const check = (await call<T.PublishChecklist>("GET", `/roster/periods/${b}/publish-checklist?versionNo=${v}`)).data;
    expect(check.canSubmit).toBe(true);
    const orangeReasons = check.items.filter((i) => i.requiresReason).map((i) => ({ code: i.code, reasonCode: "OTHER" }));
    expect((await call("POST", `/roster/periods/${b}/submit`, { versionNo: v, orangeReasons })).status).toBe(200);
    // The planner is not the BKK station manager
    expect((await call("POST", `/roster/periods/${b}/approve`, { versionNo: v })).code).toBe("FORBIDDEN");
    const h = await id("HKT");
    expect((await call("POST", `/roster/periods/${h}/reject`, { versionNo: 2 })).code).toBe("VALIDATION_FAILED");
    expect((await call("POST", `/roster/periods/${h}/approve`, { versionNo: 2 })).status).toBe(200);
    expect((await call("POST", `/roster/periods/${h}/publish`, { versionNo: 2, expectedVersionNo: 2 })).status).toBe(200);
    expect((await call("POST", `/roster/periods/${await id("DMK")}/submit`, { versionNo: 1 })).code).toBe("CHECKLIST_BLOCKED");
  }, 30000);

  it("imports per person: a blocked person is skipped, the rest are saved", async () => {
    const dmk = await id("DMK");
    const g = await grid("DMK");
    const rows = g.groups.flatMap((x) => x.rows);
    const a = rows[0];
    const day = a.cells.findIndex((c, i) => i > 8 && c.shiftCode === "N" && !c.leave && a.cells[i + 1]?.shiftCode === "OFF" && !a.cells[i + 1].leave);
    const form = new FormData();
    form.append("file", new File([`employeeNo,date,code\n${a.staff.employeeNo},${a.cells[day + 1].date},D\n${rows[1].staff.employeeNo},${next},${"O"}\nNOPE,${next},D\n`], "x.csv"));
    form.append("options", JSON.stringify({ dryRun: true, expectedVersionNo: 1 }));
    const r = (await call<T.ImportResult>("POST", `/roster/periods/${dmk}/imports`, form)).data;
    expect(r.rows.map((x) => x.status)[0]).toBe("RULE_BLOCKED");
    expect(r.rows[2].status).toBe("UNKNOWN_STAFF");
    expect(r.totals).toMatchObject({ rows: 3, staffFailed: 1, staffPassed: 1 });
  }, 30000);
});
