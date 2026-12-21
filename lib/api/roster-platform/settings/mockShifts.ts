// Mock: shifts, patterns, exceptions, teams and manning (S-20–S-47)
import { mockError, mockOk, mockRoute } from "../common/mockServer";
import { hasRole } from "@/lib/roster/access";
import { datesBetween } from "@/lib/roster/schedule/grid";
import { AIRLINES, MOCK_ME, STATION_PROFILES, TEAM_NAMES, addDays, airlineByCode, dayNumber, nowIso, staffById, staffOf, stationIndex, todayAt, type MockStaff } from "../flight-roster/mockData";
import { ME, conflict, invalid, invalidState, nextId, notFound } from "./mockRules";
import type * as T from "./types";

const synced = () => `${addDays(todayAt("BKK"), -1)}T23:00:00Z`;

// ── Shift codes ────────────────────────────────────────────

const min = (hhmm: string) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3);
const span = (s: { start: string; end: string }) => (min(s.end) - min(s.start) + 1440) % 1440 || 1440;
const timed = <S extends { segments: T.ShiftSetupCode["segments"]; breakMinutes: number; type: T.ShiftKind }>(s: S) => {
  const dutyMinutes = s.segments.reduce((a, x) => a + span(x), 0);
  return { ...s, dutyMinutes, netMinutes: dutyMinutes - s.breakMinutes, crossesMidnight: s.segments.some((x) => min(x.end) <= min(x.start)) };
};
const codes: T.ShiftSetupCode[] = [];
const patterns: T.RotationPattern[] = [];
const restOf = (days: T.RotationPattern["days"], shifts: T.ShiftSetupCode[]) => {
  let best: number | null = null;
  days.forEach((d, i) => {
    const a = shifts.find((s) => s.code === d.shiftCode);
    const b = shifts.find((s) => s.code === days[(i + 1) % days.length].shiftCode);
    if (!a || !b) return;
    const end = min(a.segments[0].start) + (a.segments.length > 1 ? min(a.segments[1].end) - min(a.segments[0].start) : a.dutyMinutes);
    const rest = 1440 + min(b.segments[0].start) - end;
    best = best === null ? rest : Math.min(best, rest);
  });
  return best;
};
const statsOf = (body: Pick<T.PatternWrite, "stationCode" | "days" | "cycleDays">): T.PatternStats => {
  const shifts = shiftsAt(body.stationCode);
  const work = body.days.filter((d) => d.shiftCode);
  const net = work.reduce((a, d) => a + (shifts.find((s) => s.code === d.shiftCode)?.netMinutes ?? 0), 0);
  return { shiftsPerWeek: Math.round((work.length / body.cycleDays) * 70) / 10, netMinPerWeek: Math.round((net / body.cycleDays) * 7), shiftsPerYear: Math.round((work.length / body.cycleDays) * 365), minRestMin: restOf(body.days, shifts) };
};
const shiftsAt = (station: string) => codes.filter((c) => c.stationCode === station);

for (const station of Object.keys(STATION_PROFILES)) {
  const addCode = (code: string, name: string, type: T.ShiftKind, segments: T.ShiftSetupCode["segments"], extra: Partial<T.ShiftSetupCode> = {}) =>
    codes.push({ ...timed({ shiftCodeId: nextId(), code, stationCode: station, name, type, segments, breakMinutes: 60, dutyMinutes: 0, netMinutes: 0, crossesMidnight: false, handoverOverlapMin: 0, countsAsPosition: true, effectiveFrom: "2026-12-01", source: "HUMAN_OS", status: "ACTIVE", rowVersion: 1 }), ...extra });
  addCode("D", "Day", "DAY", [{ start: "07:00", end: "19:00" }]);
  addCode("N", "Night", "NIGHT", [{ start: "19:00", end: "07:00" }]);
  if (station === "HKT") addCode("S", "Split", "SPLIT", [{ start: "07:30", end: "10:30" }, { start: "15:30", end: "21:00" }], { source: "PLATFORM", status: "PENDING_HR", pendingNote: { code: "SPLIT_IDLE_TIME_PENDING_HR" }, effectiveFrom: "2027-01-01" });
  const cycle = ["D", "D", "N", "N", null, null, null, null];
  const base = { stationCode: station, cycleDays: 8, days: cycle.map((shiftCode, i) => ({ dayNo: i + 1, shiftCode })) };
  patterns.push({ ...base, patternId: nextId(), name: `${station} 2-2-4`, activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], stats: statsOf(base), usedByTeamIds: teamIds(station), rowVersion: 1 });
  if (station === "HKT") {
    const high = { stationCode: station, cycleDays: 7, days: ["D", "D", "N", "N", null, null, null].map((shiftCode, i) => ({ dayNo: i + 1, shiftCode })) };
    patterns.push({ ...high, patternId: nextId(), name: "HKT high season", activeMonths: [1, 2, 3, 4, 11, 12], stats: statsOf(high), usedByTeamIds: [], rowVersion: 1 });
  }
}
function teamIds(station: string) {
  return [1, 2, 3, 4].map((t) => (stationIndex(station) + 1) * 10 + t);
}

const shiftCheck = (body: T.ShiftWrite): T.ShiftSetupCheck => {
  const s = timed(body);
  return {
    items: [
      { code: "COVERS_24H", ok: shiftsAt(body.stationCode).length >= 2 },
      { code: "MAX_SHIFT_LENGTH", ok: s.dutyMinutes <= 720, severity: "BLOCK", params: { hours: s.dutyMinutes / 60, max: 12 } },
      { code: "AVG_WEEKLY_HOURS", ok: s.netMinutes <= 660, severity: "WARN", params: { hours: Math.round(s.netMinutes / 6) / 10 } },
      { code: "CODE_FREE", ok: !!body.code.trim(), severity: "BLOCK" },
    ],
    manpowerImpact: { shiftsPerPersonYear: { from: 182, to: 182 }, csRequired: { from: 16, to: 16 } },
  };
};
const badSegments = (b: T.ShiftWrite) => !b.segments.length || b.segments.some((s) => !/^\d\d:\d\d$/.test(s.start) || !/^\d\d:\d\d$/.test(s.end));
mockRoute("POST", "/roster/shift-codes/search", ({ body }) => mockOk({ items: shiftsAt(body.stationCode), syncedAt: synced() }));
mockRoute("POST", "/roster/shift-codes", ({ body }) => {
  if (badSegments(body)) return invalid("times");
  if (body.dryRun) return mockOk(shiftCheck(body));
  if (!body.code || shiftsAt(body.stationCode).some((c) => c.code === body.code)) return invalid("code");
  const { dryRun: _d, rowVersion: _r, ...b } = body;
  codes.push({ ...timed(b as T.ShiftWrite), shiftCodeId: nextId(), source: "PLATFORM", status: "PENDING_HR", rowVersion: 1 });
  return mockOk(codes[codes.length - 1]);
});
mockRoute("PUT", "/roster/shift-codes/:id", ({ params, body }) => {
  const c = codes.find((x) => x.shiftCodeId === Number(params.id));
  if (!c) return notFound();
  if (badSegments(body)) return invalid("times");
  if (body.dryRun) return mockOk(shiftCheck(body));
  if (c.source === "HUMAN_OS" && JSON.stringify(body.segments) !== JSON.stringify(c.segments)) return mockError(409, "READ_ONLY_SOURCE", "Change it in Human OS");
  if (body.rowVersion !== c.rowVersion) return conflict();
  const { dryRun: _d, ...b } = body;
  Object.assign(c, timed(b as T.ShiftWrite), { rowVersion: c.rowVersion + 1, ...(c.source === "PLATFORM" ? { status: "PENDING_HR" } : {}) });
  return mockOk(c);
});
mockRoute("POST", "/roster/shift-codes/:id/:action", ({ params }) => {
  const c = codes.find((x) => x.shiftCodeId === Number(params.id));
  if (!c || c.status !== "PENDING_HR") return invalidState();
  Object.assign(c, { status: params.action === "approve" ? "ACTIVE" : "REJECTED", pendingNote: null });
  return mockOk(null);
});
mockRoute("POST", "/roster/stations/:code/shift-setup/copy", ({ params, body }) => {
  const have = new Set(shiftsAt(params.code).map((c) => c.code));
  const draft: T.ShiftSetupDraft = {
    shiftCodes: shiftsAt(body.fromStationCode).filter((c) => !have.has(c.code)).map(({ code, name, type, segments, breakMinutes, handoverOverlapMin, countsAsPosition }) => ({ stationCode: params.code, code, name, type, segments, breakMinutes, handoverOverlapMin, countsAsPosition, effectiveFrom: addDays(todayAt("BKK"), 30) })),
    patterns: patterns.filter((x) => x.stationCode === body.fromStationCode).map(({ name, cycleDays, days, activeMonths }) => ({ stationCode: params.code, name, cycleDays, days, activeMonths })),
  };
  return mockOk(draft);
});

// ── Patterns ───────────────────────────────────────────────

const patternCheck = (b: T.PatternWrite): { stats: T.PatternStats; check: T.ShiftSetupCheck } => {
  const stats = statsOf(b);
  let run = 0;
  let nights = 0;
  for (const d of [...b.days, ...b.days]) {
    run = d.shiftCode === "N" ? run + 1 : 0;
    nights = Math.max(nights, Math.min(run, b.cycleDays));
  }
  return { stats, check: { items: [
    { code: "MIN_REST_BETWEEN", ok: stats.minRestMin === null || stats.minRestMin >= 540, severity: "BLOCK", params: { hours: 9 } },
    { code: "MAX_CONSECUTIVE_NIGHTS", ok: nights <= 4, severity: "BLOCK", params: { count: nights, max: 4 } },
    { code: "AVG_WEEKLY_HOURS", ok: stats.netMinPerWeek <= 2880, severity: "WARN", params: { hours: Math.round(stats.netMinPerWeek / 6) / 10 } },
    { code: "HAS_DAY_OFF", ok: b.days.some((d) => !d.shiftCode), severity: "BLOCK" },
  ] } };
};
const blocked = (b: T.PatternWrite) => patternCheck(b).check.items.some((i) => !i.ok && i.severity === "BLOCK");
mockRoute("POST", "/roster/rotation-patterns/search", ({ body }) => mockOk(patterns.filter((x) => x.stationCode === body.stationCode).map((x) => ({ ...x, stats: statsOf(x) }))));
mockRoute("POST", "/roster/rotation-patterns", ({ body }) => {
  if (body.dryRun) return mockOk(patternCheck(body));
  if (!body.name) return invalid("name");
  if (blocked(body)) return mockError(422, "RULE_BLOCKED", "A rule blocks this pattern");
  patterns.push({ ...body, patternId: nextId(), stats: statsOf(body), usedByTeamIds: [], rowVersion: 1 });
  return mockOk(patterns[patterns.length - 1]);
});
mockRoute("PUT", "/roster/rotation-patterns/:id", ({ params, body }) => {
  const x = patterns.find((y) => y.patternId === Number(params.id));
  if (!x) return notFound();
  if (body.dryRun) return mockOk(patternCheck(body));
  if (body.rowVersion !== x.rowVersion) return conflict();
  if (blocked(body)) return mockError(422, "RULE_BLOCKED", "A rule blocks this pattern");
  Object.assign(x, { name: body.name, cycleDays: body.cycleDays, days: body.days, activeMonths: body.activeMonths, stats: statsOf(body), rowVersion: x.rowVersion + 1 });
  return mockOk(x);
});
mockRoute("DELETE", "/roster/rotation-patterns/:id", ({ params }) => {
  const i = patterns.findIndex((y) => y.patternId === Number(params.id));
  if (i < 0) return notFound();
  if (patterns[i].usedByTeamIds.length) return mockError(409, "IN_USE", "Teams use it");
  patterns.splice(i, 1);
  return mockOk(null);
});
mockRoute("GET", "/roster/stations/:code/rotation-calendar", ({ params, query }) => {
  const days = datesBetween(query.from, query.to);
  const teams = teamsOf(params.code).teams.map((t) => {
    const pat = patterns.find((x) => x.patternId === t.rotationPatternId);
    return { teamId: t.teamId, name: t.name, patternStartDay: t.patternStartDay, cells: days.map((d) => (pat ? pat.days[(((dayNumber(d) + t.patternStartDay - 1) % pat.cycleDays) + pat.cycleDays) % pat.cycleDays].shiftCode : null)) };
  });
  const cal: T.RotationCalendar = {
    days,
    teams,
    teamsPerShift: days.map((date, i) => {
      const counts: Record<string, number> = { D: 0, N: 0 };
      teams.forEach((t) => t.cells[i] && (counts[t.cells[i]!] = (counts[t.cells[i]!] ?? 0) + 1));
      return { date, counts, gap: !counts.D || !counts.N };
    }),
  };
  return mockOk(cal);
});

// ── Exceptions ─────────────────────────────────────────────

const exceptions: T.ShiftException[] = [];
const person = (s: MockStaff) => ({ shortName: s.shortName, employeeNo: s.employeeNo });
const addEx = (s: MockStaff, e: Partial<T.ShiftException>) =>
  exceptions.push({ id: nextId(), staffId: s.staffId, staff: person(s), stationCode: s.stationCode, rule: { kind: "NO_NIGHT" }, from: "2027-01-01", to: "2027-06-30", reasonCode: "HEALTH", approverRole: "HR", status: "APPROVED", canApprove: false, rowVersion: 1, ...e });
for (const st of ["HKT", "BKK"]) {
  const s = staffOf(st);
  addEx(s[0], { rule: { kind: "ONLY_SHIFTS", shiftCodes: ["D"] } });
  addEx(s[1], { to: null, reviewEveryMonths: 6, nextReviewDate: "2027-03-01", reasonCode: "POSITION", approverRole: "STATION_MANAGER" });
  addEx(s[2], { rule: { kind: "WEEKDAYS_ONLY", shiftCodes: ["D"] }, from: "2027-02-01", to: "2027-05-31", reasonCode: "POSITION", approverRole: "STATION_MANAGER", status: "PENDING" });
  const ojt = s.find((x) => x.isOjt);
  if (ojt) addEx(ojt, { rule: { kind: "FOLLOW_MENTOR", mentorStaffId: ojt.mentorId, label: staffById(ojt.mentorId ?? 0)?.shortName }, reasonCode: "OJT", approverRole: "STATION_MANAGER" });
  addEx(s[5], { rule: { kind: "USE_PATTERN", label: `${st} 2-2-4` }, from: "2026-12-01", to: "2026-12-31", reasonCode: "ROTATE", approverRole: "PLANNING", status: "AUTO" });
}
const noNight = (k: T.ExceptionKind) => ["ONLY_SHIFTS", "NO_NIGHT", "WEEKDAYS_ONLY"].includes(k);
const summary = (station: string, extra = 0): T.ExceptionSummary => {
  const total = staffOf(station).length;
  const n = exceptions.filter((e) => e.stationCode === station && e.status !== "REJECTED" && noNight(e.rule.kind)).length + extra;
  const pct = total ? Math.round((n / total) * 100) : 0;
  return { noNightCount: n, rotatingNightCount: total - n, noNightPct: pct, thresholdPct: 8, exceedsThreshold: pct > 8 };
};
const exOut = (e: T.ShiftException): T.ShiftException => ({ ...e, canApprove: e.status === "PENDING" && e.approverRole === "STATION_MANAGER" && hasRole(MOCK_ME, "STATION_MANAGER", e.stationCode) });
mockRoute("POST", "/roster/shift-exceptions/search", ({ body }) => mockOk({ items: exceptions.filter((e) => e.stationCode === body.stationCode && body.statuses.includes(e.status)).map(exOut), summary: summary(body.stationCode) }));
mockRoute("POST", "/roster/shift-exceptions", ({ body }) => {
  const s = summary(body.stationCode, noNight(body.rule.kind) ? 1 : 0);
  if (body.dryRun) return mockOk({ summary: s });
  const staff = staffById(body.staffId);
  if (!staff) return invalid("staffId");
  if (!body.to && !body.nextReviewDate) return invalid("nextReviewDate");
  if (s.exceedsThreshold && !body.overrideReasons?.length) return mockError(422, "OVERRIDE_REASON_REQUIRED", "A reason is needed");
  addEx(staff, { rule: body.rule, from: body.from, to: body.to, reviewEveryMonths: body.reviewEveryMonths, nextReviewDate: body.nextReviewDate, reasonCode: body.reasonCode, approverRole: ["HEALTH", "PERSONAL"].includes(body.reasonCode) ? "HR" : "STATION_MANAGER", status: "PENDING" });
  return mockOk(exceptions[exceptions.length - 1]);
});
mockRoute("PUT", "/roster/shift-exceptions/:id", ({ params, body }) => {
  const e = exceptions.find((x) => x.id === Number(params.id));
  if (!e) return notFound();
  if (e.status === "AUTO") return mockError(409, "READ_ONLY_SOURCE", "Comes from a rotation plan");
  if (body.rowVersion !== e.rowVersion) return conflict();
  Object.assign(e, { to: body.to, nextReviewDate: body.nextReviewDate, rowVersion: e.rowVersion + 1 });
  return mockOk(e);
});
mockRoute("POST", "/roster/shift-exceptions/:id/:action", ({ params }) => {
  const e = exceptions.find((x) => x.id === Number(params.id));
  if (!e || e.status !== "PENDING") return invalidState();
  if (!exOut(e).canApprove) return mockError(403, "FORBIDDEN", "Not allowed");
  e.status = params.action === "approve" ? "APPROVED" : "REJECTED";
  return mockOk(null);
});

// ── Teams ──────────────────────────────────────────────────

const teamStore = new Map<string, T.TeamSetup>();
const CAPS = ["A320", "B737", "A350", "B787"];
const member = (s: MockStaff): T.TeamMember => ({
  staffId: s.staffId,
  shortName: s.shortName,
  role: s.isOjt ? "OJT" : staffOf(s.stationCode).some((x) => x.mentorId === s.staffId) ? "MENTOR" : "MEMBER",
  position: s.position === "CS" ? "CS" : "MECH",
  capabilities: [...s.licenseCategories, ...CAPS.filter((c) => s.typeRatings.includes(c))],
  isActive: s.staffId % 19 !== 0,
  mentorStaffId: s.mentorId ?? null,
});
const caps = (members: T.TeamMember[]) => [
  ...CAPS.map((key) => ({ key, ok: members.some((m) => m.isActive && m.capabilities.includes(key) && m.capabilities.includes("B1")) })),
  { key: "B2", ok: members.some((m) => m.isActive && m.capabilities.includes("B2")) },
  ...(members.some((m) => m.role === "OJT") ? [{ key: "OJT_WITH_MENTOR", ok: members.filter((m) => m.role === "OJT").every((m) => members.some((x) => x.staffId === m.mentorStaffId)) }] : []),
];
function teamsOf(station: string): T.TeamSetup {
  const cached = teamStore.get(station);
  if (cached) return cached;
  const pattern = patterns.find((x) => x.stationCode === station && x.usedByTeamIds.length);
  const setup: T.TeamSetup = {
    source: { phase: 1, source: "HUMAN_OS", syncedAt: synced() },
    effectiveFrom: "2027-01-01",
    rowVersion: 1,
    teams: teamIds(station).map((teamId, i) => {
      const members = staffOf(station).filter((s) => s.teamNo === i).map(member);
      return { teamId, name: TEAM_NAMES[i], shiftLeadStaffId: members[0]?.staffId ?? null, rotationPatternId: pattern?.patternId ?? null, patternStartDay: 1 + 2 * i, members, capabilitySummary: caps(members) };
    }),
  };
  teamStore.set(station, setup);
  return setup;
}
export const mockTeamsOf = teamsOf;
export const mockPatternsOf = (station: string) => patterns.filter((x) => x.stationCode === station);
const expand = (station: string, teams?: T.TeamSave["teams"]): T.SetupTeam[] =>
  !teams?.length
    ? teamsOf(station).teams
    : teams.map((t) => {
        const members = t.members.map((m) => member(staffById(m.staffId)!));
        return { ...t, members, capabilitySummary: caps(members) };
      });
function gapsOf(teams: T.SetupTeam[]): T.TeamGap[] {
  return teams.flatMap((t) => {
    const out: T.TeamGap[] = t.capabilitySummary.filter((c) => !c.ok && c.key !== "OJT_WITH_MENTOR").map((c, i) => ({ teamId: t.teamId, code: "MISSING_CAPABILITY", severity: "WARN" as const, params: { capability: c.key === "B2" ? "B2" : `B1 ${c.key}`, flights: 4 + i * 5 } }));
    for (const o of t.members.filter((m) => m.role === "OJT")) {
      const home = teams.find((x) => x.members.some((m) => m.staffId === o.mentorStaffId));
      if (home && home !== t) out.push({ teamId: t.teamId, code: "OJT_SEPARATED_FROM_MENTOR", severity: "BLOCK", params: { ojt: o.shortName, team: home.name } });
    }
    if (!t.members.some((m) => m.position === "CS" && m.isActive)) out.push({ teamId: t.teamId, code: "NO_CS", severity: "BLOCK", params: {} });
    return out;
  });
}
const gapKey = (g: T.TeamGap) => `${g.code}:${g.teamId}:${g.params.capability ?? ""}`;
mockRoute("POST", "/roster/teams/search", ({ body }) => mockOk(teamsOf(body.stationCode)));
mockRoute("POST", "/roster/stations/:code/teams/coverage-check", ({ params, body }) => {
  const teams = expand(params.code, body.teams);
  return mockOk({ gaps: gapsOf(teams), teams: teams.map((t) => ({ teamId: t.teamId, capabilitySummary: t.capabilitySummary })) });
});
mockRoute("POST", "/roster/stations/:code/teams/suggest-moves", ({ params, body }) => {
  const teams = expand(params.code, body.teams);
  const before = gapsOf(teams).map(gapKey);
  const found: T.TeamSuggestion[] = [];
  for (const from of teams) {
    for (const m of from.members) {
      if (m.role !== "MEMBER" || m.staffId === from.shiftLeadStaffId) continue;
      for (const to of teams) {
        if (to === from || found.length >= 3) continue;
        const next = teams.map((t) => {
          const members = t === from ? t.members.filter((x) => x !== m) : t === to ? [...t.members, m] : t.members;
          return { ...t, members, capabilitySummary: caps(members) };
        });
        const after = gapsOf(next).map(gapKey);
        const resolves = before.filter((k) => !after.includes(k));
        const creates = after.filter((k) => !before.includes(k));
        if (resolves.length && !creates.length && !found.some((f) => f.resolves.join() === resolves.join())) found.push({ suggestionId: `m${found.length + 1}`, moves: [{ staffId: m.staffId, fromTeamId: from.teamId, toTeamId: to.teamId }], resolves, creates });
      }
    }
  }
  return mockOk({ suggestions: found });
});
mockRoute("POST", "/roster/stations/:code/teams/auto-draft", ({ params, body }) => {
  const people = staffOf(params.code).map(member);
  const teams: T.SetupTeam[] = teamsOf(params.code).teams.slice(0, body.teamCount).map((t) => ({ ...t, members: [] }));
  people.filter((m) => m.role !== "OJT").forEach((m, i) => teams[i % teams.length].members.push(m));
  for (const o of people.filter((m) => m.role === "OJT")) (teams.find((t) => t.members.some((m) => m.staffId === o.mentorStaffId)) ?? teams[0]).members.push(o);
  return mockOk({ teams: teams.map((t) => ({ ...t, shiftLeadStaffId: t.members.find((m) => m.position === "CS")?.staffId ?? null, rotationPatternId: body.rotationPatternId, capabilitySummary: caps(t.members) })) });
});
mockRoute("PUT", "/roster/stations/:code/teams", ({ params, body }) => {
  const cur = teamsOf(params.code);
  if (body.rowVersion !== cur.rowVersion) return conflict();
  const teams = expand(params.code, body.teams);
  const gaps = gapsOf(teams);
  if (gaps.some((g) => g.severity === "BLOCK")) return mockError(422, "RULE_BLOCKED", "A rule blocks these teams");
  if (gaps.some((g) => !body.overrideReasons.some((o: { ruleCode: string }) => o.ruleCode === g.code))) return mockError(422, "OVERRIDE_REASON_REQUIRED", "A reason is needed");
  teamStore.set(params.code, { ...cur, teams, effectiveFrom: body.effectiveFrom, rowVersion: cur.rowVersion + 1 });
  return mockOk({ humanOsSync: "PROPOSED", rosterDraftsAffected: [{ periodId: 305, month: body.effectiveFrom.slice(0, 7) }] });
});

// ── Manning ────────────────────────────────────────────────

type MManning = T.ManningStandard & { history: T.ManningDetail["history"] };
const manning: MManning[] = [];
const addManning = (m: Partial<T.ManningStandard> & Pick<T.ManningStandard, "workType" | "b1" | "b2" | "mech">) => {
  const row: MManning = {
    id: nextId(), level: m.airlineCode ? (m.aircraftTypeCode ? "CUSTOMER_TYPE_WORK" : "CUSTOMER_WORK") : "ORG_DEFAULT", airlineCode: null, aircraftTypeCode: null, stationCode: null, extraQualifications: [], arriveBeforeStaMin: 15, contractRef: null, status: "APPROVED", effectiveFrom: "2026-07-01", pendingChange: null, canApprove: false, rowVersion: 1,
    ...m, airlineName: m.airlineCode ? (airlineByCode(m.airlineCode)?.name ?? null) : null,
    history: [{ version: 1, changes: "Created", by: "Siriporn P.", at: "2026-06-20T03:00:00Z", reason: "From the contract", approvedBy: "Narong T." }],
  };
  manning.push(row);
  return row;
};
addManning({ workType: "FULL_CRS", b1: 1, b2: 0, mech: 1 });
addManning({ workType: "NIGHTSTOP", b1: 1, b2: 1, mech: 1 });
addManning({ workType: "MARSHALLING", b1: 0, b2: 0, mech: 1 });
addManning({ workType: "TOWING", b1: 0, b2: 0, mech: 2 });
addManning({ workType: "ON_CALL", b1: 0, b2: 0, mech: 0 });
for (const st of Object.keys(STATION_PROFILES)) {
  addManning({ stationCode: st, airlineCode: "XRV", aircraftTypeCode: "A320", workType: "FULL_CRS", b1: 1, b2: 0, mech: 1, contractRef: "XRV-2025 §4.1" });
  addManning({ stationCode: st, airlineCode: "XRV", aircraftTypeCode: "A320", workType: "NIGHTSTOP", b1: 1, b2: 1, mech: 2, contractRef: "XRV-2025 §4.2" });
}
addManning({ stationCode: "BKK", airlineCode: "XDW", aircraftTypeCode: "A350", workType: "FULL_CRS", b1: 1, b2: 1, mech: 1, extraQualifications: ["ETOPS"], contractRef: "XDW-2026-02 §5" });
addManning({ stationCode: "BKK", airlineCode: "XTA", aircraftTypeCode: "A319", workType: "NIGHTSTOP", b1: 1, b2: 1, mech: 1, contractRef: "XTA-2026-07 §3" }).pendingChange = { id: nextId(), b1: 1, b2: 1, mech: 2, extraQualifications: [], arriveBeforeStaMin: 15, effectiveFrom: "2027-01-01", status: "PENDING_APPROVAL", proposedBy: { userId: 502, shortName: "Siriporn P." }, proposedAt: "2026-12-05T03:02:00Z", reason: "The daily check takes longer than the ground time" };
const contractOf = (m: T.ManningStandard): T.CommercialContract | null => (m.contractRef ? { contractRef: m.contractRef, airlineCode: m.airlineCode!, stationCode: m.stationCode ?? "BKK", scope: ["TRANSIT", "NIGHTSTOP", "DAILY_CHECK"], validFrom: "2026-07-01", validTo: null, sla: { code: "READY_BEFORE_ON_BLOCK" }, syncedAt: synced() } : null);
const out = (m: MManning): T.ManningStandard => {
  const { history: _h, ...row } = m;
  return { ...row, canApprove: !!m.pendingChange && m.pendingChange.status === "PENDING_APPROVAL" && m.pendingChange.proposedBy.userId !== ME.userId };
};
mockRoute("POST", "/roster/manning-standards/search", ({ body }) => {
  const items = manning.filter((m) => !m.stationCode || m.stationCode === body.stationCode).map(out);
  const res: T.ManningSearch = {
    summary: { ruleCount: items.length, customerCount: new Set(items.map((i) => i.airlineCode).filter(Boolean)).size },
    alerts: body.stationCode === "BKK" && !items.some((i) => i.airlineCode === "XEA") ? [{ code: "NEW_CONTRACT_NO_STANDARD", params: { airlineCode: "XEA", stationCode: "BKK", aircraftTypeCode: "A320", startDate: "2027-03-01", contractRef: "XEA-2027-01" } }] : [],
    items,
  };
  return mockOk(res);
});
const badCount = (b: T.ManningWrite) => [b.b1, b.b2, b.mech].some((n) => !Number.isInteger(n) || n < 0 || n > 20);
const change = (b: T.ManningWrite): T.ManningChange => ({ id: nextId(), b1: b.b1, b2: b.b2, mech: b.mech, extraQualifications: b.extraQualifications, arriveBeforeStaMin: b.arriveBeforeStaMin, effectiveFrom: b.effectiveFrom, status: "DRAFT", proposedBy: ME, proposedAt: nowIso(), reason: b.changeReason });
mockRoute("POST", "/roster/manning-standards", ({ body }) => {
  if (badCount(body)) return invalid("people");
  const m = addManning({ ...body, status: "DRAFT", dryRun: undefined });
  m.history = [];
  m.pendingChange = change(body);
  return mockOk(out(m));
});
const findManning = (id: string) => manning.find((m) => m.id === Number(id));
mockRoute("GET", "/roster/manning-standards/:id", ({ params }) => {
  const m = findManning(params.id);
  return m ? mockOk({ standard: out(m), history: m.history, contract: contractOf(m) }) : notFound();
});
mockRoute("PUT", "/roster/manning-standards/:id", ({ params, body }) => {
  const m = findManning(params.id);
  if (!m) return notFound();
  if (badCount(body)) return invalid("people");
  const c = contractOf(m);
  if (c && (body.b1 < 1 || (m.workType === "NIGHTSTOP" && body.b2 < 1))) return mockError(422, "RULE_LOOSER_THAN_SOURCE", "Below the contract", { param: body.b1 < 1 ? "b1" : "b2", value: 0, strictestRef: c.contractRef, strictestValue: 1 });
  if (body.dryRun) return mockOk({ impact: { flightsPerWeek: 14, shiftTypes: [m.workType === "NIGHTSTOP" ? "NIGHT" : "DAY"], manpowerDelta: { cs: 2 * (body.b1 + body.b2 - m.b1 - m.b2), mech: 2 * (body.mech - m.mech) } } });
  if (m.pendingChange?.status === "PENDING_APPROVAL") return invalidState();
  if (body.rowVersion !== m.rowVersion) return conflict();
  m.pendingChange = change(body);
  m.rowVersion++;
  return mockOk(out(m));
});
mockRoute("POST", "/roster/manning-standards/:id/:action", ({ params }) => {
  const m = findManning(params.id);
  const c = m?.pendingChange;
  if (!m || !c) return invalidState();
  if (params.action === "submit") {
    if (c.status !== "DRAFT") return invalidState();
    c.status = "PENDING_APPROVAL";
    if (m.status === "DRAFT") m.status = "PENDING_APPROVAL";
    return mockOk(null);
  }
  if (c.status !== "PENDING_APPROVAL") return invalidState();
  if (c.proposedBy.userId === ME.userId) return mockError(403, "SELF_APPROVAL_NOT_ALLOWED", "You proposed this");
  if (params.action === "approve") {
    m.history.unshift({ version: m.history.length + 1, changes: `B1 ${m.b1} → ${c.b1} · B2 ${m.b2} → ${c.b2} · Mech ${m.mech} → ${c.mech}`, by: c.proposedBy.shortName, at: c.proposedAt, reason: c.reason, approvedBy: ME.shortName });
    Object.assign(m, { b1: c.b1, b2: c.b2, mech: c.mech, extraQualifications: c.extraQualifications, arriveBeforeStaMin: c.arriveBeforeStaMin, effectiveFrom: c.effectiveFrom, status: "APPROVED" });
  } else if (m.status !== "APPROVED") m.status = "REJECTED";
  Object.assign(m, { pendingChange: null, rowVersion: m.rowVersion + 1 });
  return mockOk(null);
});
const reviews = new Map<string, T.ReviewStatus>([["BKK|XMB", "CONTRACT_CHANGED"], ["BKK|XPN", "REVIEWED_USE_DEFAULT"], ["BKK|XSG", "NEEDS_SPECIFIC"]]);
mockRoute("POST", "/roster/manning-standards/default-customers", ({ body }) => {
  const own = new Set(manning.filter((m) => m.stationCode === body.stationCode).map((m) => m.airlineCode));
  const list = (STATION_PROFILES[body.stationCode]?.airlines ?? []).filter((a) => !own.has(a)).map((a) => AIRLINES.find((x) => x.code === a)!).filter((a) => a.status === "CURRENT");
  return mockOk(list.map((a): T.DefaultCustomer => ({ airlineCode: a.code, airlineName: a.name, flightsPerWeek: a.weight * 7, reviewStatus: reviews.get(`${body.stationCode}|${a.code}`) ?? "NOT_REVIEWED" })).sort((a, b) => b.flightsPerWeek - a.flightsPerWeek));
});
mockRoute("PUT", "/roster/manning-standards/default-customers/:station/:airline", ({ params, body }) => {
  reviews.set(`${params.station}|${params.airline}`, body.reviewStatus);
  return mockOk(null);
});
