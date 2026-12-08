// Mock: holidays, station settings, new stations and roles (S-48–S-72)
import { mockError, mockOk, mockRoute } from "../common/mockServer";
import type { RosterRole } from "../common/types";
import { MOCK_ME, MOCK_STATIONS, STATION_PROFILES, addDays, allStaff, staffById, staffOf, todayAt } from "../flight-roster/mockData";
import { conflict, invalid, invalidState, nextId, notFound } from "./mockRules";
import { mockPatternsOf, mockTeamsOf } from "./mockShifts";
import type * as T from "./types";

// ── Holidays ───────────────────────────────────────────────

const FIXED: Record<string, [string, string][]> = {
  TH: [["01-01", "New Year's Day"], ["04-06", "Chakri Day"], ["04-13", "Songkran"], ["04-14", "Songkran"], ["04-15", "Songkran"], ["05-01", "Labour Day"], ["05-04", "Coronation Day"], ["06-03", "Queen's Birthday"], ["07-28", "King's Birthday"], ["08-12", "Mother's Day"], ["10-13", "King Bhumibol Memorial Day"], ["10-23", "Chulalongkorn Day"], ["12-05", "Father's Day"], ["12-10", "Constitution Day"], ["12-31", "New Year's Eve"]],
  JP: [["01-01", "New Year's Day"], ["02-11", "National Foundation Day"], ["04-29", "Showa Day"], ["05-03", "Constitution Memorial Day"], ["05-05", "Children's Day"], ["11-03", "Culture Day"]],
};
const TENTATIVE: Record<string, [number, string][]> = { TH: [[2, "Makha Bucha"], [5, "Visakha Bucha"], [7, "Asalha Bucha"]], JP: [] };
mockRoute("GET", "/roster/holiday-calendars", ({ query }) => {
  const c = query.countryCode;
  const cal: T.HolidayCalendar = {
    countryCode: c, year: +query.year, source: "HUMAN_OS", syncedAt: `${addDays(todayAt("BKK"), -1)}T23:00:00Z`,
    holidays: [...(FIXED[c] ?? []).map(([d, nameEn]) => ({ date: `${query.year}-${d}`, month: +d.slice(0, 2), nameEn, isTentative: false })), ...(TENTATIVE[c] ?? []).map(([month, nameEn]) => ({ date: null, month, nameEn, isTentative: true }))],
  };
  return mockOk(cal);
});
const b0 = { countryCode: "TH", holidayRef: null, limit: null, rowVersion: 1 };
const blackouts: T.LeaveBlackout[] = [
  { ...b0, id: 1, stationCodes: ["*"], type: "BLACKOUT", dateFrom: "2026-12-24", dateTo: "2027-01-03", reasonText: "New Year, the busiest time of the year" },
  { ...b0, id: 2, stationCodes: ["*"], type: "BLACKOUT", dateFrom: "2027-04-10", dateTo: "2027-04-17", reasonText: "Songkran" },
  { ...b0, id: 3, stationCodes: ["HKT"], type: "LIMITED", dateFrom: null, dateTo: null, holidayRef: { code: "CHINESE_NEW_YEAR", daysBefore: 0, daysAfter: 2 }, limit: { perTeam: 1 }, reasonText: "More flights from China" },
  { ...b0, id: 4, stationCodes: ["HKT"], type: "LIMITED", dateFrom: "2027-10-15", dateTo: "2027-10-31", limit: { perTeam: 1 }, reasonText: "Start of high season" },
];
const badDates = (b: T.BlackoutWrite) => !b.stationCodes.length || (!b.holidayRef && (!b.dateFrom || !b.dateTo || b.dateTo < b.dateFrom)) || (b.type === "LIMITED" && !b.limit?.perTeam);
const affected = (b: T.LeaveBlackout) => (b.dateFrom && b.dateTo && b.stationCodes.includes("*") ? staffOf("BKK").slice(3, 5).map((s) => ({ staffId: s.staffId, shortName: s.shortName, from: b.dateFrom!, to: addDays(b.dateFrom!, 1) })) : []);
mockRoute("POST", "/roster/leave-blackouts/search", ({ body }) => mockOk(blackouts.filter((b) => b.countryCode === body.countryCode && (!b.dateFrom || b.dateFrom.slice(0, 4) === String(body.year) || b.dateTo?.slice(0, 4) === String(body.year)))));
mockRoute("POST", "/roster/leave-blackouts", ({ body }) => {
  if (badDates(body)) return invalid("dates");
  const b: T.LeaveBlackout = { ...body, id: nextId(), rowVersion: 1 };
  blackouts.push(b);
  return mockOk({ blackout: b, affectedApprovedLeaves: affected(b) });
});
mockRoute("PUT", "/roster/leave-blackouts/:id", ({ params, body }) => {
  const b = blackouts.find((x) => x.id === Number(params.id));
  if (!b) return notFound();
  if (badDates(body)) return invalid("dates");
  if (body.rowVersion !== b.rowVersion) return conflict();
  Object.assign(b, body, { rowVersion: b.rowVersion + 1 });
  return mockOk({ blackout: b, affectedApprovedLeaves: affected(b) });
});
mockRoute("DELETE", "/roster/leave-blackouts/:id", ({ params }) => {
  const i = blackouts.findIndex((x) => x.id === Number(params.id));
  if (i < 0) return notFound();
  blackouts.splice(i, 1);
  return mockOk(null);
});
const fairness: T.HolidayFairness["settings"] = { countryCode: "TH", maxPublicHolidaysPerPersonYear: 6, noRepeatEnabled: true, lookbackYears: 2, rowVersion: 3 };
mockRoute("GET", "/roster/holiday-fairness", ({ query }) => {
  const people = query.countryCode === "TH" ? [staffOf("BKK")[4], staffOf("BKK")[9], staffOf("HKT")[0]] : [];
  return mockOk({ settings: { ...fairness, countryCode: query.countryCode }, linkedSoftRule: { ruleCode: "ROTATE_PUBLIC_HOLIDAYS", weight: 6 }, topWorkers: people.map((s, i) => ({ staffId: s.staffId, shortName: s.shortName, stationCode: s.stationCode, days: 8 - i, overThreshold: 8 - i > fairness.maxPublicHolidaysPerPersonYear })) });
});
mockRoute("PUT", "/roster/holiday-fairness", ({ body }) => {
  if (body.rowVersion !== fairness.rowVersion) return conflict();
  Object.assign(fairness, body, { rowVersion: fairness.rowVersion + 1 });
  return mockOk(null);
});

// ── Station settings ───────────────────────────────────────

const profiles = new Map<string, T.ProfileWrite>();
const writable = (code: string): T.ProfileWrite => {
  if (!profiles.has(code))
    profiles.set(code, {
      cycle: { type: "MONTHLY", publishLeadDays: 14, milestones: { draftByDay: 10, approveByDay: 15, publishByDay: 20, acknowledgeByDay: 23 }, freezeDaysBeforeStart: 7 },
      approvers: { roster: "STATION_MANAGER", swap: "SHIFT_LEAD", leave: "HUMAN_OS", ot: code === "HDY" ? null : "STATION_MANAGER" },
      swapAutoApprove: { enabled: code !== "BKK" },
      assignment: { forecastDays: 30, confirmAt: "FIRST_DAY_OF_DUTY_BLOCK", mode: "PROPOSE_THEN_CONFIRM", briefingTimes: ["06:45", "18:45"], standTravelMin: 5, dutyEngineerEditWindow: { scope: "OWN_AND_NEXT_SHIFT", maxHours: 24 }, ruleBacked: { maxOverlapMin: { value: 15, ruleId: 32 }, csAsMech: { value: "LAST_RESORT", ruleId: 29 } } },
      rotateAndEmergency: { maxOutbound: 2, acceptFromStations: code === "BKK" ? ["DMK"] : ["BKK"], emergencySourceOrder: ["IN_SHIFT", "EXTEND_SHIFT", "OFF_DUTY", "OTHER_STATION"], responseTimeMin: 45, contactChain: ["SHIFT_LEAD", "STATION_MANAGER"] },
      rowVersion: 1,
    });
  return profiles.get(code)!;
};
const profile = (code: string): T.StationProfile => {
  const s = MOCK_STATIONS.find((x) => x.code === code)!;
  return {
    master: { code, name: s.name, timezone: s.timezone, status: s.status, orgApprovals: [{ regulator: s.countryCode === "JP" ? "JCAB" : "CAAT", aircraftTypes: ["A320 family", "B737"] }], stationManager: staffOf(code)[0]?.shortName ?? null },
    ...structuredClone(writable(code)),
    teamsSummary: mockTeamsOf(code).teams.map((t) => ({ teamId: t.teamId, name: t.name, shiftLead: staffById(t.shiftLeadStaffId ?? 0)?.shortName ?? null, memberCount: t.members.length })),
    patternSummary: mockPatternsOf(code).map(({ patternId, name }) => ({ patternId, name })),
  };
};
mockRoute("GET", "/roster/stations/setup-status", () =>
  mockOk(MOCK_STATIONS.map((s): T.StationSetupStatus => {
    if (s.status !== "ACTIVE") return { stationCode: s.code, status: s.status, overall: s.status === "SETUP" ? "NO_STAFF" : "PENDING_COMPLIANCE", items: [] };
    const items = ["SHIFTS_PATTERNS", "MANNING", "TEAMS", "HOLIDAYS_BLACKOUTS", "SOFT_WEIGHTS", "APPROVERS"].map((code) => ({ code, ok: code === "APPROVERS" ? !!writable(s.code).approvers.ot : code !== "TEAMS" || !!STATION_PROFILES[s.code] }));
    const missingCount = items.filter((i) => !i.ok).length;
    return { stationCode: s.code, status: s.status, overall: missingCount ? "MISSING" : "COMPLETE", missingCount, items };
  })),
);
mockRoute("GET", "/roster/stations/:code/profile", ({ params }) => (MOCK_STATIONS.some((s) => s.code === params.code) ? mockOk(profile(params.code)) : notFound()));
mockRoute("PUT", "/roster/stations/:code/profile", ({ params, body }) => {
  const cur = writable(params.code);
  if (body.rowVersion !== cur.rowVersion) return conflict();
  const m = body.cycle.milestones;
  if (!(m.draftByDay < m.approveByDay && m.approveByDay < m.publishByDay && m.publishByDay < m.acknowledgeByDay)) return invalid("milestones");
  if (body.assignment.forecastDays < 7 || body.assignment.forecastDays > 60) return invalid("forecastDays");
  if (body.assignment.dutyEngineerEditWindow.maxHours < 12 || body.assignment.dutyEngineerEditWindow.maxHours > 48) return invalid("maxHours");
  profiles.set(params.code, { cycle: body.cycle, approvers: body.approvers, swapAutoApprove: body.swapAutoApprove, assignment: { ...body.assignment, ruleBacked: cur.assignment.ruleBacked }, rotateAndEmergency: body.rotateAndEmergency, rowVersion: cur.rowVersion + 1 });
  return mockOk(profile(params.code));
});
mockRoute("POST", "/roster/stations/:code/profile/copy-from", ({ params, body }) => {
  const from = structuredClone(writable(body.fromStationCode));
  const to = structuredClone(writable(params.code));
  return mockOk({ ...to, cycle: from.cycle, approvers: from.approvers, assignment: { ...from.assignment, ruleBacked: to.assignment.ruleBacked } });
});

// ── New station ────────────────────────────────────────────

const STEPS: [string, RosterRole, RosterRole | null][] = [["COUNTRY", "COMPLIANCE", null], ["STATION", "COMPLIANCE", null], ["LABOR_RULE_SET", "HR", "HR"], ["HOLIDAYS_EMPLOYMENT_GROUPS", "HR", null], ["APPROVALS_LICENSES", "QA", null], ["SHIFTS_TEAMS_MANNING", "PLANNER", null], ["COMPLETENESS_ACTIVATE", "STATION_MANAGER", null]];
const COMPLETE = ["COUNTRY_TZ_REGULATOR", "STATION_COUNTRY_GOLIVE", "LABOR_RULES_APPROVED", "HOLIDAYS_GROUPS", "ORG_APPROVAL", "MIN_STAFF_SHIFTS_TEAMS"];
const setups = new Map<string, Omit<T.StationSetup, "completeness" | "canEditStep" | "canApproveStep" | "canActivate" | "stationStatus">>();
const submitters = new Map<string, number>();
const newSetup = (stationCode: string, countryCode: string, goLiveDate: string, done: number) =>
  setups.set(stationCode, {
    stationCode, countryCode, goLiveDate, ruleSetId: countryCode === "JP" ? 3 : 2, rowVersion: 1,
    steps: STEPS.map(([code, ownerRole, approverRole], i) => ({ stepNo: i + 1, code, ownerRole, approverRole, status: i < done ? "DONE" : "NOT_STARTED", notes: "" })),
    devWork: [{ code: "HR_PAYROLL_INTEGRATION", status: "NOT_NEEDED" }, { code: "PAYROLL_FILE_FORMAT", status: "NOT_NEEDED" }, { code: "NEW_RULE_TEMPLATE", status: "REQUESTED" }, { code: "LOCALE_UI", status: "NOT_NEEDED" }],
  });
newSetup("FUK", "JP", "2027-04-01", 2);
Object.assign(setups.get("FUK")!.steps[2], { status: "PENDING_APPROVAL" });
Object.assign(setups.get("FUK")!.steps[4], { status: "WAITING_EXTERNAL", waitingFor: { code: "JCAB_APPROVAL" } });
submitters.set("FUK|3", 502);
const setupOut = (code: string): T.StationSetup => {
  const s = setups.get(code)!;
  const completeness = COMPLETE.map((c, i) => ({ code: c, ok: s.steps[i].status === "DONE" }));
  return { ...structuredClone(s), stationStatus: MOCK_STATIONS.find((x) => x.code === code)?.status ?? "SETUP", completeness, canEditStep: s.steps.filter((x) => x.status !== "PENDING_APPROVAL" && x.stepNo < 7).map((x) => x.stepNo), canApproveStep: s.steps.filter((x) => x.status === "PENDING_APPROVAL" && submitters.get(`${code}|${x.stepNo}`) !== MOCK_ME.user.userId).map((x) => x.stepNo), canActivate: true };
};
mockRoute("POST", "/roster/station-setups", ({ body }) => {
  const code = String(body.stationCode).toUpperCase();
  if (!/^[A-Z]{3}$/.test(code) || MOCK_STATIONS.some((s) => s.code === code)) return invalid("stationCode");
  MOCK_STATIONS.push({ code, name: body.name, countryCode: body.countryCode, timezone: body.timezone, status: "SETUP", goLiveDate: body.goLiveDate });
  newSetup(code, body.countryCode, body.goLiveDate, 2);
  return mockOk(setupOut(code));
});
mockRoute("GET", "/roster/station-setups/:code", ({ params }) => (setups.has(params.code) ? mockOk(setupOut(params.code)) : notFound()));
mockRoute("PUT", "/roster/station-setups/:code/steps/:no", ({ params, body }) => {
  const s = setups.get(params.code);
  const step = s?.steps[Number(params.no) - 1];
  if (!s || !step) return notFound();
  if (body.rowVersion !== s.rowVersion) return conflict();
  Object.assign(step, { notes: body.notes, status: body.status, waitingFor: null });
  s.rowVersion++;
  return mockOk(setupOut(params.code));
});
mockRoute("POST", "/roster/station-setups/:code/steps/:no/:action", ({ params }) => {
  const s = setups.get(params.code);
  const step = s?.steps[Number(params.no) - 1];
  if (!s || !step) return notFound();
  if (params.action === "submit") {
    if (step.stepNo === 5 && step.status === "WAITING_EXTERNAL") return mockError(422, "STEP_INCOMPLETE", "The step is not complete");
    step.status = step.approverRole ? "PENDING_APPROVAL" : "DONE";
    if (step.approverRole) submitters.set(`${params.code}|${step.stepNo}`, MOCK_ME.user.userId);
  } else if (params.action === "approve") {
    if (submitters.get(`${params.code}|${step.stepNo}`) === MOCK_ME.user.userId) return mockError(403, "SELF_APPROVAL_NOT_ALLOWED", "You sent this");
    step.status = "DONE";
  } else step.status = "IN_PROGRESS";
  s.rowVersion++;
  return mockOk(setupOut(params.code));
});
mockRoute("POST", "/roster/station-setups/:code/activate", ({ params, body }) => {
  if (!setups.has(params.code)) return notFound();
  const { completeness } = setupOut(params.code);
  if (completeness.some((c) => !c.ok)) return mockError(409, "STATION_SETUP_INCOMPLETE", "Not complete", { completeness });
  if (!body.dryRun) MOCK_STATIONS.find((s) => s.code === params.code)!.status = "ACTIVE";
  return mockOk({ completeness });
});

// ── Roles ──────────────────────────────────────────────────

const ROLES: [RosterRole, number][] = [["PLANNER", 4], ["STATION_MANAGER", 8], ["SHIFT_LEAD", 24], ["QA", 5], ["HR", 3], ["TRAINING", 2], ["COMMERCIAL", 2], ["EXECUTIVE", 14], ["TECHNICIAN", 121]];
// One letter per role above: - none, v view, e edit, a approve; upper case = own station only
const MATRIX: [string, [string, string][]][] = [
  ["FLIGHT_ROSTER", [["FLIGHT_VIEW", "vVVvv-vv-"], ["ASSIGNMENT_EDIT", "eEE------"], ["FLIGHT_STATUS_EDIT", "eEE------"], ["THF_ATTACH", "-EEv-----"], ["FLIGHT_ADD_PLANNING", "eE----v--"]]],
  ["ROSTER", [["ROSTER_EDIT", "eVV-v--v-"], ["ROSTER_PUBLISH", "eA-------"], ["ASSIGNMENT_CONFIRM", "vVE------"], ["ON_SHIFT_EDIT", "eEE------"], ["POST_PUBLISH_EDIT", "eE-------"], ["ROSTER_CHANGE_REQUEST", "--E------"]]],
  ["REQUESTS", [["SELF_SERVICE", "--------e"], ["SWAP_APPROVE", "vAA-v----"], ["LEAVE_VIEW", "vVV-v---v"], ["OT_APPROVE", "vA--v----"], ["EMERGENCY_EDIT", "eEEv-----"]]],
  ["STAFF", [["QUALIFICATION_VIEW", "vVVeve--v"], ["LICENSE_NO_VIEW", "vVVevv---"]]],
  ["MANPOWER_REPORTS", [["MANPOWER_EDIT", "eV--vvvv-"], ["TRANSFER_APPROVE", "eV--a----"], ["REPORT_VIEW", "vVVvvvvv-"], ["AUDIT_VIEW", "vV-vv----"]]],
  ["SETTINGS", [["RULE_PROPOSE", "ev-aa----"], ["PRODUCTION_PLAN_IMPORT", "e-----e--"], ["MANNING_EDIT", "ev-v--v--"], ["ROLE_ASSIGN", "vv-vv----"]]],
];
const LEVEL: Record<string, T.MatrixLevel> = { "-": "NONE", v: "VIEW", e: "EDIT", a: "APPROVE" };
mockRoute("GET", "/roster/roles/permission-matrix", () => {
  const m: T.PermissionMatrix = {
    roles: ROLES.map(([role, userCount]) => ({ role, userCount })),
    totalUsers: 183,
    groups: MATRIX.map(([group, rows]) => ({ group, rows: rows.map(([permissionCode, s]) => ({ permissionCode, cells: Object.fromEntries(ROLES.map(([role], i) => [role, { level: LEVEL[s[i].toLowerCase()], ownStationOnly: s[i] !== s[i].toLowerCase() }])) })) })),
  };
  return mockOk(m);
});
const people = [MOCK_ME.user.nameEn, "Siriporn P.", "Narong T."].map((userName, i) => ({ userId: 501 + i, userName, employeeNo: `P010${i + 1}` as string | null })).concat(allStaff().slice(0, 24).map((s) => ({ userId: s.staffId, userName: s.shortName, employeeNo: s.employeeNo })));
const assignments: T.RoleAssignment[] = people.map((u, i) => ({ id: nextId(), ...u, role: i < 2 ? "PLANNER" : i === 2 ? "LM_MANAGER" : i % 6 === 0 ? "SHIFT_LEAD" : "TECHNICIAN", stationCodes: i < 3 ? ["*"] : ["BKK"], isActing: false, validFrom: null, validTo: null, source: "SSO", status: "ACTIVE", requestedBy: 0, canApprove: false, rowVersion: 1 }));
const acting = (u: (typeof people)[number], status: T.RoleAssignment["status"], requestedBy: number) =>
  assignments.push({ id: nextId(), ...u, role: "STATION_MANAGER", stationCodes: ["HKT"], isActing: true, validFrom: "2026-12-01", validTo: "2026-12-31", source: "PLATFORM", status, requestedBy, canApprove: false, rowVersion: 1 });
acting(people[0], "ACTIVE", 502);
acting(people[6], "PENDING_APPROVAL", 502);
mockRoute("POST", "/roster/role-assignments/search", ({ body }) => {
  const q = String(body.q ?? "").toLowerCase();
  return mockOk(assignments.filter((a) => body.statuses.includes(a.status) && `${a.userName} ${a.employeeNo}`.toLowerCase().includes(q) && (!body.roles.length || body.roles.includes(a.role)) && (!body.stationCodes.length || a.stationCodes.includes("*") || body.stationCodes.some((s: string) => a.stationCodes.includes(s)))).map((a) => ({ ...a, canApprove: a.status === "PENDING_APPROVAL" && a.requestedBy !== MOCK_ME.user.userId })));
});
mockRoute("POST", "/roster/role-assignments", ({ body }) => {
  const u = people.find((x) => x.userId === body.userId);
  if (!u) return invalid("userId");
  if (body.isActing && !body.validTo) return invalid("validTo");
  if (body.validTo && body.validFrom && body.validTo < body.validFrom) return invalid("validTo");
  if (!body.stationCodes.length) return invalid("stationCodes");
  assignments.push({ id: nextId(), ...u, role: body.role, stationCodes: body.stationCodes, isActing: body.isActing, validFrom: body.validFrom, validTo: body.validTo, source: "PLATFORM", status: "PENDING_APPROVAL", requestedBy: MOCK_ME.user.userId, canApprove: false, rowVersion: 1 });
  return mockOk(assignments[assignments.length - 1]);
});
mockRoute("PUT", "/roster/role-assignments/:id", ({ params, body }) => {
  const a = assignments.find((x) => x.id === Number(params.id));
  if (!a) return notFound();
  if (a.source === "SSO") return mockError(409, "READ_ONLY_SOURCE", "Managed in SSO");
  if (body.rowVersion !== a.rowVersion) return conflict();
  if (a.isActing && !body.validTo) return invalid("validTo");
  Object.assign(a, { stationCodes: body.stationCodes, validTo: body.validTo, status: "PENDING_APPROVAL", requestedBy: MOCK_ME.user.userId, rowVersion: a.rowVersion + 1 });
  return mockOk(a);
});
mockRoute("POST", "/roster/role-assignments/:id/:action", ({ params }) => {
  const a = assignments.find((x) => x.id === Number(params.id));
  if (!a) return notFound();
  if (params.action === "revoke") {
    if (a.source === "SSO") return mockError(409, "READ_ONLY_SOURCE", "Managed in SSO");
    a.status = "REVOKED";
  } else {
    if (a.status !== "PENDING_APPROVAL") return invalidState();
    if (a.requestedBy === MOCK_ME.user.userId) return mockError(403, "SELF_APPROVAL_NOT_ALLOWED", "You asked for this");
    a.status = params.action === "approve" ? "ACTIVE" : "REJECTED";
  }
  return mockOk(null);
});
