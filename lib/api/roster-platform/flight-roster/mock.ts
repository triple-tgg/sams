/**
 * Mock of every Flight Roster + Today / Ops endpoint (api-spec/01), mock mode only.
 * State lives in memory (mockData.store) so writes show up in later reads.
 *
 * IMPORTANT: the "rules" below are a few fixed, simple checks that only exist so every UI state
 * (PASS, WARN with reason, APPROVAL_REQUIRED, BLOCK) can be shown. The real rule engine runs on
 * the server; screens must never copy this logic.
 *
 * Writes honour dryRun (no state change, 200 with the CheckResult whatever the outcome). A real
 * write answers 422 RULE_BLOCKED / OVERRIDE_REASON_REQUIRED and 409 VERSION_CONFLICT per api-spec/00.
 */
import { mockError, mockOk, mockRoute, type MockResponse } from "../common/mockServer";
import type { CheckItem, CheckResult, CheckSeverity, OverrideReason, Reason } from "../common/types";
import { canDo, hasRole } from "@/lib/roster/access";
import { itemsNeedingReason } from "@/lib/roster/checkResult";
import { stationLocalToUtc, toStationDate } from "@/lib/roster/time";
import {
  AIRLINES,
  FORECAST_DAYS,
  MOCK_ME,
  MOCK_STATIONS,
  RULE_SET_VERSION,
  SHIFT_TIMES,
  STATION_PROFILES,
  TEAM_NAMES,
  activeAssignmentsOfSegment,
  activeAssignmentsOfStaff,
  addAssignmentToStore,
  addDays,
  addMin,
  airlineByCode,
  blockIdOf,
  blockStart,
  decodeBlockId,
  ensureDay,
  familyOf,
  flightsOfDay,
  getFlight,
  iso,
  makeAssignment,
  ms,
  nextId,
  nowIso,
  nowMs,
  rng,
  segmentsOfFlight,
  setAfterGenerate,
  setAssignmentStaff,
  shiftAt,
  shiftWindow,
  staffById,
  staffOf,
  stationByCode,
  store,
  teamOn,
  teamShift,
  todayAt,
  typeByCode,
  tzOf,
  type MockAssignment,
  type MockFlight,
  type MockSegment,
  type MockStaff,
} from "./mockData";
import type {
  AcknowledgeRequest,
  AddAssignmentRequest,
  AirlineStatus,
  AllStationsToday,
  Assignment,
  BoardGroup,
  CellCoverage,
  PeopleAssignment,
  PeopleDuty,
  PeopleStaffRow,
  PeopleUnstaffed,
  PeopleView,
  RealtimeBoard,
  StationSummary,
  SwapResponse,
  UrgentCandidatesResponse,
  WeekDay,
  WeekSummary,
  WeekView,
  ApplySolverProposalRequest,
  AssignConfirmationBlock,
  AssignConfirmationDetail,
  AssignmentChange,
  AssignmentRole,
  AssignmentLevel,
  AttachThfRequest,
  CandidateCheck,
  CandidateSource,
  CandidatesRequest,
  CandidatesResponse,
  ConfirmBlockRequest,
  ConfirmDay,
  ConfirmDayRow,
  ConfirmIssue,
  ConfirmServiceProposalRequest,
  CreateAdHocFlightRequest,
  DayExceptionRequest,
  DayView,
  DetachThfRequest,
  Drilldown,
  Facets,
  Flight,
  FlightAssignee,
  FlightDayException,
  FlightDetail,
  FlightExportRequest,
  FlightFilter,
  FlightFlags,
  FlightPhase,
  FlightRow,
  FlightSearchRequest,
  FlightSlot,
  GateSummaryItem,
  HourlyBucket,
  Impact,
  MarkNotifiedRequest,
  OnShiftStaff,
  OpsUpdateRequest,
  PeopleViewRequest,
  RealtimeBoardRequest,
  ReassignRequest,
  RejectServiceProposalRequest,
  RemoveAssignmentRequest,
  SavedViewInput,
  SegmentStatus,
  ServiceStatus,
  ServiceStatusProposal,
  ShareLinkRequest,
  ShortRole,
  SolverOperation,
  SolverProposal,
  SolverProposalsRequest,
  StaffRef,
  StaffingSummary,
  StationTodayRow,
  SwapRequest,
  TodayActionItem,
  TodayDashboard,
  UrgentCandidatesRequest,
  WeekSummaryRequest,
  WeekViewRequest,
  WorkType,
} from "./types";

// ════════════════════════════════════════════════════════════
// Effective flight (schedule + day exceptions + platform times + live phase)
// ════════════════════════════════════════════════════════════

interface Eff {
  f: MockFlight;
  airlineStatus: AirlineStatus;
  serviceStatus: ServiceStatus;
  workType: WorkType;
  aircraftTypeCodes: string[];
  registration?: string;
  stand?: string;
  sta: string;
  std: string;
  eta: string;
  ata?: string;
  etd: string;
  atd?: string;
  phase: FlightPhase;
  thfAttached: boolean;
  thfId?: number;
  exceptions: FlightDayException[];
  cancelled: boolean;
  notServiced: boolean;
  delayMin: number;
}

const exceptionsFor = (f: MockFlight) =>
  store.exceptions.filter(
    (e) =>
      e.stationCode === f.stationCode &&
      e.seriesKey.airlineCode === f.airlineCode &&
      e.seriesKey.arrivalFlightNo === f.arrivalFlightNo &&
      e.seriesKey.departureFlightNo === f.departureFlightNo &&
      f.date >= e.dateFrom &&
      f.date <= e.dateTo,
  );

function eff(f: MockFlight, now = nowMs()): Eff {
  const exceptions = exceptionsFor(f);
  const v: Record<string, unknown> = {
    airlineStatus: f.airlineStatus,
    serviceStatus: f.serviceStatus,
    workType: f.workType,
    aircraftTypeCodes: f.aircraftTypeCodes,
    registration: f.registration,
    stand: f.stand,
    sta: f.sta,
    std: f.std,
  };
  for (const e of exceptions) for (const c of e.changes) v[c.field] = c.newValue;
  const sta = v.sta as string;
  const std = v.std as string;
  const airlineStatus = v.airlineStatus as AirlineStatus;
  const serviceStatus = v.serviceStatus as ServiceStatus;
  const cancelled = airlineStatus === "CANCEL";
  const o = f.opsOverride ?? {};
  const eta = o.eta ?? addMin(sta, f.arrDelayMin);
  const ata = o.ata ?? (!cancelled && ms(eta) <= now ? eta : undefined);
  const etd = o.etd ?? addMin(std, f.depDelayMin);
  const atd = o.atd ?? (ata && !f.aog && ms(etd) <= now ? etd : undefined);
  let thfAttached = false;
  let thfId: number | undefined;
  if (f.thfManual) {
    thfAttached = true;
    thfId = f.thfManual.lineMaintenancesId;
  } else if (!f.thfDetached && atd && f.thfLagMin !== null && now >= ms(atd) + f.thfLagMin * 60000) {
    thfAttached = true;
    thfId = 880000 + (f.flightId % 100000);
  }
  const phase: FlightPhase = atd ? (thfAttached ? "COMPLETED" : "AWAITING_THF") : ata ? "ON_GROUND" : "INCOMING";
  const delayMin = Math.max(0, Math.round((ms(eta) - ms(sta)) / 60000), Math.round((ms(etd) - ms(std)) / 60000));
  return {
    f,
    airlineStatus,
    serviceStatus,
    workType: v.workType as WorkType,
    aircraftTypeCodes: v.aircraftTypeCodes as string[],
    registration: v.registration as string | undefined,
    stand: v.stand as string | undefined,
    sta,
    std,
    eta,
    ata,
    etd,
    atd,
    phase,
    thfAttached,
    thfId,
    exceptions,
    cancelled,
    notServiced: serviceStatus === "NOT_SERVICED",
    delayMin,
  };
}

const labelOf = (f: MockFlight) => f.arrivalFlightNo;
const serviced = (e: Eff) => !e.cancelled && !e.notServiced;

// ════════════════════════════════════════════════════════════
// Mock rule check — NOT the real rules (see file header)
// ════════════════════════════════════════════════════════════

const SEVERITY_RANK: Record<CheckSeverity, number> = { INFO: 0, WARN: 1, APPROVAL_REQUIRED: 2, BLOCK: 3 };
const OUTCOME_OF: Record<CheckSeverity, CheckResult["outcome"]> = {
  INFO: "PASS",
  WARN: "WARN",
  APPROVAL_REQUIRED: "APPROVAL_REQUIRED",
  BLOCK: "BLOCK",
};
/** Overlap allowed with a reason up to this many minutes (real value comes from the rule set) */
const OVERLAP_WARN_MAX = 15;

const resultOf = (items: CheckItem[]): CheckResult => {
  const worst = items.reduce<CheckSeverity>((w, i) => (SEVERITY_RANK[i.severity] > SEVERITY_RANK[w] ? i.severity : w), "INFO");
  return { outcome: OUTCOME_OF[worst], ruleSetVersion: RULE_SET_VERSION, checkedAt: nowIso(), items };
};

const combine = (results: CheckResult[]) => resultOf(results.flatMap((r) => r.items));

function onShift(staff: MockStaff, utc: string) {
  const s = shiftAt(staff.stationCode, utc);
  return teamShift(staff.teamNo, s.date) === s.code;
}

function overlapOf(staffId: number, seg: MockSegment, ignore: Set<number>) {
  let best = { minutes: 0, flightId: 0 };
  for (const a of activeAssignmentsOfStaff(staffId)) {
    if (ignore.has(a.assignmentId) || a.segmentId === seg.segmentId) continue;
    const other = store.segments.get(a.segmentId);
    if (!other) continue;
    const minutes = Math.round((Math.min(ms(other.endAt), ms(seg.endAt)) - Math.max(ms(other.startAt), ms(seg.startAt))) / 60000);
    if (minutes > best.minutes) best = { minutes, flightId: other.flightId };
  }
  return best;
}

interface CheckOpts {
  ignore?: Set<number>;
  /** Urgent sources (OT, off duty, nearby) are outside the published shift on purpose */
  skipShiftGate?: boolean;
  extra?: CheckItem[];
}

function checkStaff(staff: MockStaff, seg: MockSegment, f: MockFlight, role: AssignmentRole, opts: CheckOpts = {}) {
  const e = eff(f);
  const items: CheckItem[] = [];
  const base = { staffId: staff.staffId, date: f.date, ruleVersion: 1, source: "MOCK rule set" };
  const add = (gate: number | null, ruleCode: string, severity: CheckSeverity, params: Record<string, unknown> = {}, canOverride = false) =>
    items.push({ gate, ruleCode, severity, params, canOverrideWithReason: canOverride, ...base });

  const csRole = role === "B1" || role === "B2" || role === "CS_AS_MECH";
  // Gate 0: Mech cannot take a CS slot (and a CS fills a Mech slot only as CS_AS_MECH)
  if (csRole && staff.position !== "CS") add(0, "ROLE_NOT_ALLOWED", "BLOCK", { requiredPosition: "CS", position: staff.position });
  if (role === "MECH" && staff.position !== "MECH") add(0, "ROLE_NOT_ALLOWED", "BLOCK", { requiredPosition: "MECH", position: staff.position });
  // Gate 1: in the published shift
  if (!opts.skipShiftGate && !onShift(staff, seg.startAt)) {
    const s = shiftAt(staff.stationCode, seg.startAt);
    add(1, "NOT_ON_SHIFT", "BLOCK", { shiftCode: teamShift(staff.teamNo, s.date) });
  }
  // Gate 2: overlap with other work
  const overlap = overlapOf(staff.staffId, seg, opts.ignore ?? new Set());
  if (overlap.minutes > 0) {
    const other = store.flights.get(overlap.flightId);
    const params = { minutes: overlap.minutes, limit: OVERLAP_WARN_MAX, flight: other ? labelOf(other) : overlap.flightId };
    if (overlap.minutes <= OVERLAP_WARN_MAX) add(2, "OVERLAP", "WARN", params, true);
    else add(2, "OVERLAP", "APPROVAL_REQUIRED", params);
  }
  // Gate 3: organisation approval for the registration country (mock: Highland Air not approved)
  if (f.airlineCode === "XHA") add(3, "ORG_APPROVAL_MISSING", "BLOCK", { country: airlineByCode(f.airlineCode)?.countryName ?? "" });
  // Gate 4: licence category + type rating (CS roles that sign)
  if (role === "B1" || role === "B2") {
    if (staff.position === "CS" && !staff.licenseCategories.includes(role)) add(4, "LICENSE_CATEGORY_MISSING", "BLOCK", { category: role });
    const types = e.aircraftTypeCodes;
    if (!types.length) add(4, "AIRCRAFT_TYPE_UNKNOWN", "WARN", {}, true);
    else if (staff.position === "CS") {
      const rated = types.filter((t) => staff.typeRatings.includes(t));
      if (!rated.length) add(4, "TYPE_RATING_MISSING", "BLOCK", { aircraftTypeCode: types.join(" / ") });
      else if (rated.length < types.length)
        add(4, "TYPE_RATING_PARTIAL", "WARN", { rated: rated.join(", "), missing: types.filter((t) => !rated.includes(t)).join(", ") }, true);
    }
    // Gate 5: customer authorisation
    if (staff.customerAuths && !staff.customerAuths.includes(f.airlineCode))
      add(5, "CUSTOMER_AUTH_MISSING", "BLOCK", { airlineCode: f.airlineCode });
  }
  // Gate 6: rest between shifts (mock trigger)
  if (staff.restShort) add(6, "REST_BETWEEN_SHIFTS", "BLOCK", { required: 660, actual: 540 });
  if (opts.extra) items.push(...opts.extra);

  const result = resultOf(items);
  const gateSummary: GateSummaryItem[] = [0, 1, 2, 3, 4, 5, 6].map((gate) => {
    const worst = items
      .filter((i) => i.gate === gate)
      .reduce<CheckSeverity>((w, i) => (SEVERITY_RANK[i.severity] > SEVERITY_RANK[w] ? i.severity : w), "INFO");
    return { gate, outcome: OUTCOME_OF[worst] };
  });
  return { result, overlapMinutes: overlap.minutes, overlapFlightId: overlap.flightId, gateSummary };
}

/** The 422 a real (non-dryRun) write gets for a result, or null when it may be saved */
function ruleGate(result: CheckResult, overrideReasons: OverrideReason[] | undefined): MockResponse | null {
  if (result.outcome === "BLOCK") return mockError(422, "RULE_BLOCKED", "A rule blocks this change", result);
  const missing = itemsNeedingReason(result).filter(
    (i) => !(overrideReasons ?? []).some((r) => r.ruleCode === i.ruleCode && r.reasonCode?.trim()),
  );
  if (missing.length) return mockError(422, "OVERRIDE_REASON_REQUIRED", "A reason is needed for each warning", result);
  return null;
}

// ════════════════════════════════════════════════════════════
// Assignment generator (runs once per station date)
// ════════════════════════════════════════════════════════════

const positionFits = (s: MockStaff, role: AssignmentRole) =>
  role === "MECH" ? s.position === "MECH" : s.position === "CS" && (role === "CS_AS_MECH" || s.licenseCategories.includes(role));

function generateAssignments(stationCode: string, date: string) {
  const today = todayAt(stationCode);
  if (date > addDays(today, FORECAST_DAYS)) return;
  const r = rng(`assign|${stationCode}|${date}`);
  const people = staffOf(stationCode).filter((s) => !s.isOjt && !s.restShort);
  const load = new Map<number, number>();
  const flights = flightsOfDay(stationCode, date)
    .map((f) => eff(f))
    .filter((e) => serviced(e));
  const segs = flights.flatMap((e) => segmentsOfFlight(e.f.flightId)).sort((a, b) => a.startAt.localeCompare(b.startAt));
  const skip = date > today ? 0.06 : 0.03;

  for (const seg of segs) {
    const f = store.flights.get(seg.flightId)!;
    const roles: AssignmentRole[] = [
      ...Array<AssignmentRole>(seg.requirement.b1).fill("B1"),
      ...Array<AssignmentRole>(seg.requirement.b2).fill("B2"),
      ...Array<AssignmentRole>(seg.requirement.mech).fill("MECH"),
    ];
    const receivers =
      seg.kind === "RELEASE" ? activeAssignmentsOfSegment(seg.flightId * 10).map((a) => a.staffId) : ([] as number[]);
    roles.forEach((role, slot) => {
      if (r.chance(skip)) return;
      const onSeg = new Set(activeAssignmentsOfSegment(seg.segmentId).map((a) => a.staffId));
      const pool = people
        .filter((s) => positionFits(s, role) && !onSeg.has(s.staffId) && onShift(s, seg.startAt))
        .map((s) => ({ s, k: (receivers.includes(s.staffId) ? -100 : 0) + (load.get(s.staffId) ?? 0) * 3 + r.next() }))
        .sort((a, b) => a.k - b.k)
        .map((x) => x.s);
      let chosen: MockStaff | undefined = pool.find((s) => checkStaff(s, seg, f, role).result.outcome === "PASS");
      let finalRole = role;
      if (!chosen && role === "MECH" && r.chance(0.6)) {
        chosen = people.find(
          (s) => s.position === "CS" && !onSeg.has(s.staffId) && onShift(s, seg.startAt) && checkStaff(s, seg, f, "CS_AS_MECH").result.outcome === "PASS",
        );
        finalRole = "CS_AS_MECH";
      }
      if (!chosen) return;
      let level: AssignmentLevel = date < today ? "ACTUAL" : date === today ? "CONFIRMED" : "FORECAST";
      // The team starting its block today has not confirmed yet
      if (date === today && blockStart(chosen.teamNo, date) === date) level = "FORECAST";
      const a = makeAssignment(seg, chosen.staffId, finalRole, level, seg.segmentId * 10 + slot);
      if (level !== "FORECAST") a.acknowledgedAt = addMin(seg.startAt, -6 * 60);
      addAssignmentToStore(a);
      load.set(chosen.staffId, (load.get(chosen.staffId) ?? 0) + 1);
    });
  }
  if (date === today) seedToday(stationCode, date);
}

setAfterGenerate(generateAssignments);

// ════════════════════════════════════════════════════════════
// Seeds for "today": overlap with reason, forecast changes, proposals, exceptions, changes
// ════════════════════════════════════════════════════════════

function seedToday(stationCode: string, date: string) {
  const key = `${stationCode}|${date}`;
  if (store.seeded.has(key)) return;
  store.seeded.add(key);
  const r = rng(`seed|${key}`);
  const now = nowMs();
  const effs = flightsOfDay(stationCode, date).map((f) => eff(f));
  const plain = effs.filter((e) => serviced(e) && e.workType === "FULL_CRS" && !e.f.isOvernight && e.aircraftTypeCodes.length);
  const people = staffOf(stationCode).filter((s) => !s.isOjt);
  if (!plain.length) return seedConfirmed(stationCode, date);

  // An allowed overlap (≤ 15 min, saved with a reason)
  outer: for (const e of plain) {
    for (const seg of segmentsOfFlight(e.f.flightId)) {
      if (activeAssignmentsOfSegment(seg.segmentId).some((a) => a.role === "MECH")) continue;
      for (const s of people.filter((p) => p.position === "MECH")) {
        const c = checkStaff(s, seg, e.f, "MECH");
        if (c.result.outcome === "WARN" && c.overlapMinutes > 0) {
          const a = makeAssignment(seg, s.staffId, "MECH", "CONFIRMED", nextId(), c.result);
          a.overlapMinutes = c.overlapMinutes;
          a.reason = { code: "DELAY", text: "Previous turnaround delayed" };
          a.acknowledgedAt = addMin(seg.startAt, -120);
          addAssignmentToStore(a);
          break outer;
        }
      }
    }
  }

  // Changed from the forecast (confirmation screen "was: …")
  const todays = effs.flatMap((e) => segmentsOfFlight(e.f.flightId)).flatMap((s) => activeAssignmentsOfSegment(s.segmentId));
  todays.slice(2, 5).forEach((a) => {
    const other = people.find((p) => p.staffId !== a.staffId && p.position === staffById(a.staffId)?.position);
    if (other) a.forecastStaffId = other.staffId;
  });

  if (stationCode === "BKK" || stationCode === "HKT") {
    // Aircraft type changed outside the contract → pending "not serviced" proposal
    const incoming = plain.filter((e) => e.phase === "INCOMING" && ms(e.sta) > now + 2 * 3600000);
    const target = incoming.length ? incoming[Math.floor(r.next() * incoming.length)] : undefined;
    if (target) {
      const airline = airlineByCode(target.f.airlineCode)!;
      const newType = ["B787", "A350", "A330", "B738"].find((t) => !airline.fleet.includes(t))!;
      const ex: FlightDayException = {
        id: nextId(),
        stationCode,
        seriesKey: { airlineCode: target.f.airlineCode, arrivalFlightNo: target.f.arrivalFlightNo, departureFlightNo: target.f.departureFlightNo },
        dateFrom: date,
        dateTo: date,
        changes: [{ field: "aircraftTypeCodes", oldValue: target.aircraftTypeCodes, newValue: [newType] }],
        reason: { code: "AOG_SYNC", text: "Aircraft swap reported by the airline" },
        source: "PLATFORM",
        rowVersion: 1,
      };
      store.exceptions.push(ex);
      const proposal: ServiceStatusProposal = {
        proposalId: nextId(),
        flightId: target.f.flightId,
        date,
        detectedAt: iso(now - 25 * 60000),
        trigger: { field: "aircraftTypeCodes", oldValue: target.aircraftTypeCodes, newValue: [newType], source: "AOG" },
        contractCoversTypes: airline.fleet,
        proposed: "NOT_SERVICED",
        status: "PENDING",
        affectedAssignments: segmentsOfFlight(target.f.flightId)
          .flatMap((s) => activeAssignmentsOfSegment(s.segmentId))
          .map((a) => ({ assignmentId: a.assignmentId, staff: staffRef(staffById(a.staffId)!) })),
      };
      store.proposals.set(proposal.proposalId, proposal);
    }
  }

  if (stationCode === "BKK") {
    // "Changed for today": registration swap + one cancellation for the day
    const swap = plain.find((e) => e.phase === "INCOMING" && !exceptionsFor(e.f).length);
    if (swap) {
      store.exceptions.push({
        id: nextId(),
        stationCode,
        seriesKey: { airlineCode: swap.f.airlineCode, arrivalFlightNo: swap.f.arrivalFlightNo, departureFlightNo: swap.f.departureFlightNo },
        dateFrom: date,
        dateTo: date,
        changes: [{ field: "registration", oldValue: swap.registration, newValue: `${swap.registration?.slice(0, -1)}Z` }],
        reason: { code: "CUSTOMER_REQUEST", text: "Tail swap" },
        source: "PLATFORM",
        rowVersion: 1,
      });
    }
    const cancel = plain.filter((e) => e.phase === "INCOMING" && !exceptionsFor(e.f).length).at(-1);
    if (cancel) {
      store.exceptions.push({
        id: nextId(),
        stationCode,
        seriesKey: { airlineCode: cancel.f.airlineCode, arrivalFlightNo: cancel.f.arrivalFlightNo, departureFlightNo: cancel.f.departureFlightNo },
        dateFrom: date,
        dateTo: date,
        changes: [{ field: "airlineStatus", oldValue: cancel.airlineStatus, newValue: "CANCEL" }],
        reason: { code: "CUSTOMER_REQUEST", text: "Cancelled by the airline for today" },
        source: "PLATFORM",
        rowVersion: 1,
      });
      segmentsOfFlight(cancel.f.flightId)
        .flatMap((s) => activeAssignmentsOfSegment(s.segmentId))
        .forEach((a) => (a.active = false));
    }
  }

  // Changes waiting for acknowledgement: one overdue, one recent, one acknowledged (bigger stations)
  if (!["BKK", "HKT", "CNX"].includes(stationCode)) return seedConfirmed(stationCode, date);
  const live = todays.filter((a) => a.active && ms(store.segments.get(a.segmentId)!.startAt) > now);
  const [a1, a2, a3, a4] = [live[0], live[1], live[2], live[3]];
  const mkChange = (
    type: AssignmentChange["type"],
    as: MockAssignment[],
    recipients: AssignmentChange["recipients"],
    minutesAgo: number,
  ) => {
    const ch: AssignmentChange = {
      changeId: nextId(),
      stationCode,
      type,
      flightIds: [...new Set(as.map((a) => a.flightId))],
      assignmentIds: as.map((a) => a.assignmentId),
      reason: { code: type === "SWAP" ? "WORKLOAD" : "DELAY", text: "" },
      checkResult: resultOf([]),
      ruleSetVersion: RULE_SET_VERSION,
      recipients,
      createdAt: iso(now - minutesAgo * 60000),
      createdBy: MOCK_ME.user.userId,
    };
    store.changes.push(ch);
  };
  if (a1) {
    a1.acknowledgedAt = undefined;
    const released = people.find((p) => p.staffId !== a1.staffId && p.position === staffById(a1.staffId)?.position);
    mkChange(
      "REASSIGN",
      [a1],
      [
        ...(released
          ? [{ staffId: released.staffId, role: "RELEASED" as const, notificationIds: [nextId()], ackDueAt: iso(now - 20 * 60000), acknowledgedAt: iso(now - 40 * 60000), overdue: false }]
          : []),
        { staffId: a1.staffId, role: "ASSIGNED", notificationIds: [nextId()], ackDueAt: iso(now - 20 * 60000), overdue: true },
      ],
      50,
    );
  }
  if (a2) {
    a2.acknowledgedAt = undefined;
    mkChange("ASSIGN", [a2], [{ staffId: a2.staffId, role: "ASSIGNED", notificationIds: [nextId()], ackDueAt: iso(now + 20 * 60000), overdue: false }], 10);
  }
  if (a3 && a4) {
    mkChange(
      "SWAP",
      [a3, a4],
      [a3, a4].map((a) => ({
        staffId: a.staffId,
        role: "ASSIGNED" as const,
        notificationIds: [nextId()],
        ackDueAt: iso(now - 60 * 60000),
        acknowledgedAt: iso(now - 80 * 60000),
        overdue: false,
      })),
      95,
    );
  }

  seedConfirmed(stationCode, date);
}

/** Blocks that started before today are confirmed already */
function seedConfirmed(stationCode: string, date: string) {
  for (let t = 0; t < 4; t++) {
    const start = blockStart(t, date);
    if (start < date) store.confirmedBlocks.set(blockIdOf(stationCode, t, start), { at: iso(ms(stationLocalToUtc(start, "06:40", tzOf(stationCode)))), by: MOCK_ME.user.userId, dates: null });
  }
}

// ════════════════════════════════════════════════════════════
// View-model builders
// ════════════════════════════════════════════════════════════

function staffRef(s: MockStaff): StaffRef {
  return {
    staffId: s.staffId,
    shortName: s.shortName,
    nameTh: s.nameTh,
    nameEn: s.nameEn,
    position: s.position,
    licenseCategories: s.licenseCategories,
    employeeNo: s.employeeNo,
    teamId: s.teamId,
    isOjt: s.isOjt || undefined,
  };
}

const refOf = (staffId: number): StaffRef => {
  const s = staffById(staffId);
  return s ? staffRef(s) : { staffId, shortName: `#${staffId}`, position: "CS", licenseCategories: [] };
};

const meRef = (): StaffRef => ({
  staffId: MOCK_ME.user.staffId ?? 0,
  shortName: MOCK_ME.user.nameEn,
  nameEn: MOCK_ME.user.nameEn,
  nameTh: MOCK_ME.user.nameTh,
  position: "CS",
  licenseCategories: [],
});

/** Effective (non-pending) assignments count toward coverage */
const counted = (a: MockAssignment, exclude?: Set<number>) => a.approvalStatus !== "PENDING_APPROVAL" && !exclude?.has(a.assignmentId);

function segmentState(seg: MockSegment, exclude?: Set<number>) {
  const as = activeAssignmentsOfSegment(seg.segmentId).filter((a) => counted(a, exclude));
  const c = {
    b1: as.filter((a) => a.role === "B1").length,
    b2: as.filter((a) => a.role === "B2").length,
    mech: as.filter((a) => a.role === "MECH").length,
    csAsMech: as.filter((a) => a.role === "CS_AS_MECH").length,
  };
  const req = seg.requirement;
  let status: SegmentStatus;
  if (!req.b1 && !req.b2 && !req.mech) status = "NOT_REQUIRED";
  else {
    const csShort = c.b1 < req.b1 || c.b2 < req.b2;
    const mechShort = c.mech + c.csAsMech < req.mech;
    status = csShort && mechShort ? "SHORT_BOTH" : csShort ? "SHORT_CS" : mechShort ? "SHORT_MECH" : "COVERED";
  }
  return { coverage: c, status };
}

const STATUS_RANK: Record<SegmentStatus, number> = { NOT_REQUIRED: 0, COVERED: 1, SHORT_MECH: 2, SHORT_CS: 2, SHORT_BOTH: 3 };

function staffingOf(e: Eff, exclude?: Set<number>): StaffingSummary {
  const segs = segmentsOfFlight(e.f.flightId);
  const sum = { b1: [0, 0], b2: [0, 0], mech: [0, 0], csAsMech: 0 };
  let status: SegmentStatus = "NOT_REQUIRED";
  let csShort = false;
  let mechShort = false;
  for (const seg of segs) {
    const st = segmentState(seg, exclude);
    sum.b1[0] += seg.requirement.b1;
    sum.b1[1] += st.coverage.b1;
    sum.b2[0] += seg.requirement.b2;
    sum.b2[1] += st.coverage.b2;
    sum.mech[0] += seg.requirement.mech;
    sum.mech[1] += st.coverage.mech;
    sum.csAsMech += st.coverage.csAsMech;
    if (st.status === "SHORT_CS" || st.status === "SHORT_BOTH") csShort = true;
    if (st.status === "SHORT_MECH" || st.status === "SHORT_BOTH") mechShort = true;
    if (STATUS_RANK[st.status] > STATUS_RANK[status]) status = st.status;
  }
  if (csShort && mechShort) status = "SHORT_BOTH";
  const today = todayAt(e.f.stationCode);
  const notPlanned = e.f.date > addDays(today, FORECAST_DAYS);
  return {
    status: !serviced(e) ? "NOT_REQUIRED" : notPlanned ? "NOT_YET_PLANNED" : status,
    cs: { required: sum.b1[0] + sum.b2[0], assigned: sum.b1[1] + sum.b2[1] },
    mech: { required: sum.mech[0], assigned: sum.mech[1], csAsMech: sum.csAsMech },
    b1: { required: sum.b1[0], assigned: sum.b1[1] },
    b2: { required: sum.b2[0], assigned: sum.b2[1] },
  };
}

const isShort = (s: StaffingSummary) => s.status === "SHORT_CS" || s.status === "SHORT_MECH" || s.status === "SHORT_BOTH";
const shortCs = (s: StaffingSummary) => s.status === "SHORT_CS" || s.status === "SHORT_BOTH";
const shortMech = (s: StaffingSummary) => s.status === "SHORT_MECH" || s.status === "SHORT_BOTH";

/** Unacknowledged recipients per staff, to mark FlightAssignee.acknowledged */
function pendingAck(): Set<string> {
  const out = new Set<string>();
  for (const ch of store.changes)
    for (const rc of ch.recipients)
      if (rc.role === "ASSIGNED" && !rc.acknowledgedAt) ch.assignmentIds.forEach((id) => out.add(`${id}:${rc.staffId}`));
  return out;
}

function flightEntity(e: Eff): Flight {
  const f = e.f;
  return {
    flightId: f.flightId,
    stationCode: f.stationCode,
    airlineCode: f.airlineCode,
    arrivalFlightNo: f.arrivalFlightNo,
    departureFlightNo: f.departureFlightNo,
    aircraftTypeCodes: e.aircraftTypeCodes,
    engineCode: f.engineCode,
    registration: e.registration,
    sta: e.sta,
    eta: e.eta,
    ata: e.ata,
    std: e.std,
    etd: e.etd,
    atd: e.atd,
    airlineStatus: e.airlineStatus,
    serviceStatus: e.serviceStatus,
    workType: e.workType,
    opsStatus: e.phase,
    flags: { delayed: e.delayMin >= 15, aog: f.aog, cancelled: e.cancelled, carriedOver: false },
    isOvernight: f.isOvernight,
    thfAttached: e.thfAttached,
    thfId: e.thfId,
    stand: e.stand,
    routeFrom: f.routeFrom,
    routeTo: f.routeTo,
    contractRef: `${f.airlineCode}-LINE-${f.stationCode}`,
    opsOverride: f.opsOverride ?? undefined,
    source: f.source,
    syncedAt: f.syncedAt,
  };
}

function buildRow(f: MockFlight, viewDate?: string, acks = pendingAck()): FlightRow {
  const e = eff(f);
  const now = nowMs();
  const staffing = staffingOf(e);
  const carriedOver = !!viewDate && f.date < viewDate;
  const flight = flightEntity(e);
  flight.flags.carriedOver = carriedOver;
  const assignees: FlightAssignee[] = segmentsOfFlight(f.flightId).flatMap((seg) =>
    activeAssignmentsOfSegment(seg.segmentId).map((a) => ({
      segmentId: seg.segmentId,
      segmentKind: seg.kind,
      assignmentId: a.assignmentId,
      role: a.role,
      level: a.level,
      staff: refOf(a.staffId),
      acknowledged: !acks.has(`${a.assignmentId}:${a.staffId}`),
      checkSeverity: a.checkResult.outcome === "BLOCK" ? "BLOCK" : a.checkResult.outcome === "PASS" ? "PASS" : "WARN",
    })),
  );
  const proposalPending = [...store.proposals.values()].some((p) => p.flightId === f.flightId && p.status === "PENDING");
  const flags: FlightFlags = {
    isDelayed: e.delayMin >= 15,
    delayMin: e.delayMin || undefined,
    isAog: f.aog,
    aogEventId: f.aogEventId,
    isOvernight: f.isOvernight,
    isOvernightOnGround: f.isOvernight && e.phase === "ON_GROUND",
    carriedOver,
    isCancelled: e.cancelled,
    isNotServiced: e.notServiced,
    isPlanning: e.airlineStatus !== "CURRENT" && e.airlineStatus !== "CANCEL",
    hasDayException: e.exceptions.length > 0,
    hasPendingServiceProposal: proposalPending,
    dataIncomplete: !e.aircraftTypeCodes.length,
    dataIssueCodes: !e.aircraftTypeCodes.length ? ["MISSING_AIRCRAFT_TYPE"] : undefined,
    isPast: !!e.atd && ms(e.atd) < now,
  };
  const next = !e.ata ? e.eta : !e.atd ? e.etd : null;
  return {
    flight,
    stand: e.stand,
    routeFrom: f.routeFrom,
    routeTo: f.routeTo,
    airlineName: airlineByCode(f.airlineCode)?.name,
    aircraftFamilyCode: familyOf(e.aircraftTypeCodes[0]),
    phase: e.phase,
    flags,
    staffing,
    assignees,
    timeToGoMin: next ? Math.round((ms(next) - now) / 60000) : undefined,
    lastSyncedAt: f.syncedAt,
  };
}

// ── Filter ──────────────────────────────────────────────────

const DEFAULT_FILTER: Omit<FlightFilter, "dateFrom" | "dateTo"> = {
  stationCodes: [],
  timeBasis: "LT",
  airlineCodes: [],
  aircraftTypeCodes: [],
  aircraftFamilyCodes: [],
  airlineStatuses: ["CURRENT", "PLANNING", "DISCUSSING", "CANCEL"],
  serviceStatuses: ["SERVICED", "NOT_SERVICED", "AD_HOC", "ON_CALL"],
  workTypes: [],
  shortStaffedOnly: false,
  shortRoles: [],
  phases: [],
  flags: [],
  q: "",
};

function normalize(filter: Partial<FlightFilter> | undefined): FlightFilter {
  const station = filter?.stationCodes?.[0] ?? "BKK";
  const today = todayAt(stationByCode(station) ? station : "BKK");
  return { ...DEFAULT_FILTER, dateFrom: today, dateTo: filter?.dateFrom ?? today, ...(filter ?? {}) } as FlightFilter;
}

type Dim = "airline" | "type" | "astatus" | "svc" | "work" | "short" | "phase" | "flags" | "q";

function matches(row: FlightRow, f: FlightFilter, skip?: Dim): boolean {
  const fl = row.flight;
  if (skip !== "airline" && f.airlineCodes.length && !f.airlineCodes.includes(fl.airlineCode)) return false;
  if (skip !== "type") {
    if (f.aircraftTypeCodes.length && !fl.aircraftTypeCodes.some((t) => f.aircraftTypeCodes.includes(t))) return false;
    if (f.aircraftFamilyCodes.length && !f.aircraftFamilyCodes.includes(row.aircraftFamilyCode ?? "")) return false;
  }
  // Empty status lists mean "all", like workTypes in the spec
  if (skip !== "astatus" && f.airlineStatuses.length && !f.airlineStatuses.includes(fl.airlineStatus)) return false;
  if (skip !== "svc" && f.serviceStatuses.length && !f.serviceStatuses.includes(fl.serviceStatus)) return false;
  if (skip !== "work" && f.workTypes.length && !f.workTypes.includes(fl.workType)) return false;
  if (skip !== "short") {
    if (f.shortStaffedOnly && !isShort(row.staffing)) return false;
    if (f.shortRoles.includes("CS") && !shortCs(row.staffing)) return false;
    if (f.shortRoles.includes("MECH") && !shortMech(row.staffing)) return false;
  }
  if (skip !== "phase" && f.phases.length && !f.phases.includes(row.phase)) return false;
  if (skip !== "flags") {
    for (const flag of f.flags) {
      if (flag === "DELAYED" && !row.flags.isDelayed) return false;
      if (flag === "AOG" && !row.flags.isAog) return false;
      if (flag === "OVERNIGHT_ON_GROUND" && !row.flags.isOvernightOnGround) return false;
      if (flag === "DATA_INCOMPLETE" && !row.flags.dataIncomplete) return false;
      if (flag === "CS_AS_MECH" && !row.staffing.mech.csAsMech) return false;
    }
  }
  if (skip !== "q" && f.q.trim()) {
    const q = f.q.trim().toLowerCase();
    const hay = `${fl.arrivalFlightNo} ${fl.departureFlightNo} ${fl.registration ?? ""} ${fl.airlineCode}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

const activeStations = () => MOCK_STATIONS.filter((s) => s.status === "ACTIVE").map((s) => s.code);

function datesBetween(from: string, to: string) {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 62; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Rows of a station date: flights with STA that day + overnight aircraft carried over from the day before */
function rowsOfDay(stationCode: string, date: string, acks = pendingAck()): FlightRow[] {
  const own = flightsOfDay(stationCode, date).map((f) => buildRow(f, date, acks));
  const carried = flightsOfDay(stationCode, addDays(date, -1))
    .filter((f) => {
      if (!f.isOvernight) return false;
      const e = eff(f);
      return toStationDate(e.atd ?? e.etd, tzOf(stationCode)) >= date;
    })
    .map((f) => buildRow(f, date, acks));
  return [...carried, ...own];
}

/** Rows for the filter's stations and dates, before the other filter dimensions */
function baseRows(filter: FlightFilter): FlightRow[] {
  const stations = filter.stationCodes.length ? filter.stationCodes : activeStations();
  const acks = pendingAck();
  const out: FlightRow[] = [];
  for (const st of stations) {
    if (!STATION_PROFILES[st]) continue;
    datesBetween(filter.dateFrom, filter.dateTo).forEach((d, i) => {
      // Carried-over aircraft only at the start of a range (no double rows inside it)
      out.push(...rowsOfDay(st, d, acks).filter((r) => i === 0 || !r.flags.carriedOver));
    });
  }
  return out;
}

const unknownStations = (filter: Partial<FlightFilter> | undefined) =>
  (filter?.stationCodes ?? []).filter((c) => !stationByCode(c));

function facetsOf(rows: FlightRow[], filter: FlightFilter): Facets {
  const by = (skip: Dim) => rows.filter((r) => matches(r, filter, skip));
  const airlines = new Map<string, { flights: number; shortFlights: number }>();
  for (const r of by("airline")) {
    const a = airlines.get(r.flight.airlineCode) ?? { flights: 0, shortFlights: 0 };
    a.flights++;
    if (isShort(r.staffing)) a.shortFlights++;
    airlines.set(r.flight.airlineCode, a);
  }
  const types = new Map<string, { familyCode: string; flights: number; shortFlights: number }>();
  for (const r of by("type")) {
    for (const t of r.flight.aircraftTypeCodes) {
      const a = types.get(t) ?? { familyCode: familyOf(t) ?? "", flights: 0, shortFlights: 0 };
      a.flights++;
      if (isShort(r.staffing)) a.shortFlights++;
      types.set(t, a);
    }
  }
  const count = <K extends string>(list: FlightRow[], keys: K[], get: (r: FlightRow) => K) =>
    Object.fromEntries(keys.map((k) => [k, list.filter((r) => get(r) === k).length])) as Record<K, number>;
  const shortRows = by("short");
  return {
    airlines: [...airlines.entries()]
      .map(([code, v]) => ({ code, name: airlineByCode(code)?.name ?? code, ...v, isMine: code === "XLA" || code === "XMB" }))
      .sort((a, b) => b.flights - a.flights),
    aircraftTypes: [...types.entries()].map(([code, v]) => ({ code, ...v })).sort((a, b) => b.flights - a.flights),
    airlineStatuses: count(by("astatus"), ["CURRENT", "PLANNING", "DISCUSSING", "ON_HOLD", "SUSPENDED", "CANCEL"], (r) => r.flight.airlineStatus),
    serviceStatuses: count(by("svc"), ["SERVICED", "NOT_SERVICED", "AD_HOC", "ON_CALL"], (r) => r.flight.serviceStatus),
    workTypes: count(by("work"), ["FULL_CRS", "NIGHTSTOP", "MARSHALLING", "TOWING", "ON_CALL"], (r) => r.flight.workType),
    short: {
      cs: shortRows.filter((r) => shortCs(r.staffing)).length,
      mech: shortRows.filter((r) => shortMech(r.staffing)).length,
      both: shortRows.filter((r) => r.staffing.status === "SHORT_BOTH").length,
    },
  };
}

// ── Hourly on ground ───────────────────────────────────────

const countsOnGround = (r: FlightRow) => !r.flags.isCancelled && !r.flags.isNotServiced;

function groundInterval(r: FlightRow): [number, number] {
  const f = r.flight;
  return [ms(f.ata ?? f.eta ?? f.sta), ms(f.atd ?? f.etd ?? f.std)];
}

function hourStart(date: string, hour: number, tz: string, basis: "LT" | "UTC") {
  const hh = `${String(hour).padStart(2, "0")}:00`;
  return basis === "UTC" ? ms(`${date}T${hh}:00Z`) : ms(stationLocalToUtc(date, hh, tz));
}

function hourly(rows: FlightRow[], date: string, tz: string, basis: "LT" | "UTC"): HourlyBucket[] {
  return Array.from({ length: 24 }, (_, hour) => {
    const h0 = hourStart(date, hour, tz, basis);
    const h1 = h0 + 3600000;
    const byFamily: Record<string, number> = {};
    let total = 0;
    for (const r of rows) {
      if (!countsOnGround(r)) continue;
      const [a, b] = groundInterval(r);
      if (a < h1 && b > h0) {
        total++;
        const fam = r.aircraftFamilyCode ?? "UNKNOWN";
        byFamily[fam] = (byFamily[fam] ?? 0) + 1;
      }
    }
    return { hour, total, byFamily };
  });
}

const tzOfFilter = (filter: FlightFilter) => tzOf(filter.stationCodes[0] ?? "BKK");

// ── Day view (#5) ──────────────────────────────────────────

function dayView(filter: FlightFilter): DayView {
  const date = filter.dateFrom;
  const tz = tzOfFilter(filter);
  const all = baseRows({ ...filter, dateTo: date });
  const rows = all.filter((r) => matches(r, filter));
  const own = rows.filter((r) => !r.flags.carriedOver);
  const statusCounts = (list: FlightRow[]) => {
    const out: Partial<Record<AirlineStatus, number>> = {};
    list.forEach((r) => (out[r.flight.airlineStatus] = (out[r.flight.airlineStatus] ?? 0) + 1));
    return out;
  };
  const wk = (() => {
    const d = new Date(`${date}T00:00:00Z`);
    const offset = (d.getUTCDay() + 6) % 7;
    const from = addDays(date, -offset);
    return { from, to: addDays(from, 6) };
  })();
  const weekRows = baseRows({ ...filter, dateFrom: wk.from, dateTo: wk.to }).filter((r) => !r.flags.carriedOver && matches(r, filter));
  const buckets = hourly(rows, date, tz, filter.timeBasis);
  const peak = buckets.reduce((p, b) => (b.total > p.total ? b : p), buckets[0]);

  const families = new Map<string, FlightRow[]>();
  own.forEach((r) => {
    const k = r.aircraftFamilyCode ?? "UNKNOWN";
    families.set(k, [...(families.get(k) ?? []), r]);
  });
  const byAircraftFamily = [...families.entries()]
    .map(([familyCode, list]) => {
      const hb = hourly(list, date, tz, filter.timeBasis);
      const p = hb.reduce((m, b) => (b.total > m.total ? b : m), hb[0]);
      return {
        familyCode,
        flights: list.length,
        aircraft: new Set(list.map((r) => r.flight.registration ?? r.flight.flightId)).size,
        peak: p.total ? { hourStart: `${String(p.hour).padStart(2, "0")}:00`, aircraftOnGround: p.total } : null,
        shortFlights: list.filter((r) => isShort(r.staffing)).length,
      };
    })
    .sort((a, b) => b.flights - a.flights);

  const rowsByReg = new Map<string, FlightRow[]>();
  rows.forEach((r) => {
    const k = r.flight.registration ?? `F${r.flight.flightId}`;
    rowsByReg.set(k, [...(rowsByReg.get(k) ?? []), r]);
  });
  const aircraftRows = [...rowsByReg.entries()]
    .map(([rowKey, list]) => ({
      rowKey,
      registration: list[0].flight.registration ?? null,
      familyCode: list[0].aircraftFamilyCode ?? null,
      flights: list.sort((a, b) => a.flight.sta.localeCompare(b.flight.sta)),
    }))
    .sort((a, b) => a.flights[0].flight.sta.localeCompare(b.flights[0].flight.sta));

  const short = own.filter((r) => isShort(r.staffing));
  return {
    stationCodes: filter.stationCodes,
    date,
    timeBasis: filter.timeBasis,
    aogSyncedAt: rows[0]?.lastSyncedAt ?? null,
    cards: {
      today: { total: own.length, byAirlineStatus: statusCounts(own) },
      thisWeek: { dateFrom: wk.from, dateTo: wk.to, total: weekRows.length, byAirlineStatus: statusCounts(weekRows) },
      customers: {
        airlines: new Set(own.map((r) => r.flight.airlineCode)).size,
        aircraft: new Set(own.map((r) => r.flight.registration)).size,
        airlinesWithIssues: new Set(short.map((r) => r.flight.airlineCode)).size,
      },
      short: { flights: short.length, partial: short.filter((r) => r.staffing.status !== "SHORT_BOTH").length, both: short.filter((r) => r.staffing.status === "SHORT_BOTH").length },
    },
    byAircraftFamily,
    hourly: { buckets, peak: peak.total ? { hour: peak.hour, total: peak.total } : null },
    aircraftRows,
    facets: facetsOf(all, filter),
  };
}

// ── Week view (#6) ─────────────────────────────────────────

function weekView(body: WeekViewRequest): WeekView {
  const filter = normalize(body.filter);
  const tz = tzOfFilter(filter);
  const station = filter.stationCodes[0] ?? "BKK";
  const today = todayAt(station);
  const metric = body.cellMetric ?? "AIRCRAFT_ON_GROUND";
  const days = datesBetween(filter.dateFrom, filter.dateTo).slice(0, 7);
  const now = nowMs();
  const allOwn: FlightRow[] = [];

  const dayOut = days.map((date) => {
    const raw = baseRows({ ...filter, dateFrom: date, dateTo: date });
    allOwn.push(...raw.filter((r) => !r.flags.carriedOver));
    const rows = raw.filter((r) => matches(r, filter));
    const own = rows.filter((r) => !r.flags.carriedOver);
    const notPlanned = date > addDays(today, FORECAST_DAYS);
    const buckets = hourly(rows, date, tz, filter.timeBasis);
    const cells = buckets.map((b) => {
      const h0 = hourStart(date, b.hour, tz, filter.timeBasis);
      const onGround = rows.filter((r) => {
        if (!countsOnGround(r)) return false;
        const [a, z] = groundInterval(r);
        return a < h0 + 3600000 && z > h0;
      });
      const shorts = onGround.filter((r) => isShort(r.staffing)).length;
      const value =
        metric === "CS_REQUIRED"
          ? onGround.reduce((s, r) => s + r.staffing.cs.required, 0)
          : metric === "MECH_REQUIRED"
            ? onGround.reduce((s, r) => s + r.staffing.mech.required, 0)
            : b.total;
      // TODO(roster): PARTIAL / SEVERE thresholds are not defined (01 §10 Q14); mock uses 1–2 / 3+ short aircraft
      const coverage: CellCoverage = notPlanned ? "NOT_YET_PLANNED" : shorts === 0 ? "COVERED" : shorts < 3 ? "PARTIAL" : "SEVERE";
      return { hour: b.hour, value, coverage, csRequired: onGround.reduce((s, r) => s + r.staffing.cs.required, 0) };
    });
    const peak = buckets.reduce((p, b) => (b.total > p.total ? b : p), buckets[0]);
    const sCs = own.filter((r) => shortCs(r.staffing)).length;
    const sMech = own.filter((r) => shortMech(r.staffing)).length;
    return {
      date,
      isToday: date === today,
      flights: own.length,
      staffingState: (notPlanned ? "NOT_YET_PLANNED" : sCs || sMech ? "SHORT" : "ALL_COVERED") as WeekDay["staffingState"],
      short: { cs: sCs, mech: sMech },
      peak: peak.total ? { hour: peak.hour, aircraftOnGround: peak.total } : null,
      cells,
      hourlyByFamily: buckets.map((b) => ({ hour: b.hour, byFamily: b.byFamily })),
      rows,
    };
  });

  const in48 = dayOut.flatMap((d) => d.rows).filter((r) => {
    const t = ms(r.flight.eta ?? r.flight.sta);
    return t >= now && t <= now + 48 * 3600000;
  });
  // Weekly dense period: the 3-hour window with the highest average over the week
  let best = { hour: 0, avg: 0 };
  for (let h = 0; h <= 21; h++) {
    const avg = dayOut.reduce((s, d) => s + d.cells[h].value + d.cells[h + 1].value + d.cells[h + 2].value, 0) / (3 * (dayOut.length || 1));
    if (avg > best.avg) best = { hour: h, avg };
  }
  let maxCell = { date: days[0], hour: 0, value: 0, cs: 0 };
  dayOut.forEach((d) =>
    d.cells.forEach((c) => {
      if (c.value > maxCell.value) maxCell = { date: d.date, hour: c.hour, value: c.value, cs: c.csRequired };
    }),
  );
  const nightCs = STATION_PROFILES[station]?.cs ?? 0;
  const nightPeaks = dayOut.map((d) => Math.max(0, ...d.cells.filter((c) => c.hour >= 19 || c.hour < 7).map((c) => c.csRequired)));

  return {
    dateFrom: days[0],
    dateTo: days[days.length - 1],
    cards: {
      flights: { total: allOwn.filter((r) => matches(r, filter)).length, airlines: new Set(allOwn.map((r) => r.flight.airlineCode)).size },
      shortCs48h: {
        count: in48.filter((r) => shortCs(r.staffing)).length,
        notYetPlanned: in48.filter((r) => r.staffing.status === "NOT_YET_PLANNED").length,
        drilldown: { view: "TABLE", filter: { shortRoles: ["CS"] } },
      },
      shortMech48h: {
        count: in48.filter((r) => shortMech(r.staffing)).length,
        notYetPlanned: in48.filter((r) => r.staffing.status === "NOT_YET_PLANNED").length,
        drilldown: { view: "TABLE", filter: { shortRoles: ["MECH"] } },
      },
      dataIncomplete: { count: allOwn.filter((r) => r.flags.dataIncomplete).length, drilldown: { view: "DATA_ISSUES" } },
    },
    days: dayOut.map((d) => ({
      date: d.date,
      isToday: d.isToday,
      flights: d.flights,
      staffingState: d.staffingState,
      short: d.short,
      peak: d.peak,
      cells: d.cells.map(({ hour, value, coverage }) => ({ hour, value, coverage })),
      hourlyByFamily: d.hourlyByFamily,
      rows: body.mode === "TIMELINE" ? d.rows : [],
    })),
    insights: {
      weeklyPeak: maxCell.value
        ? { hourFrom: best.hour, hourTo: best.hour + 3, maxAircraft: maxCell.value, at: { date: maxCell.date, hour: maxCell.hour }, csRequiredAtMax: maxCell.cs }
        : null,
      mustStaffFirst: dayOut
        .filter((d) => {
          // "Staff first" only looks 48 hours ahead
          const today = todayAt(filter.stationCodes[0] ?? "BKK");
          return d.short.cs + d.short.mech > 0 && d.date >= today && d.date <= addDays(today, 2);
        })
        .sort((a, b) => b.short.cs + b.short.mech - (a.short.cs + a.short.mech))
        .slice(0, 3)
        .map((d) => {
          const worst = d.cells.reduce((m, c) => (c.coverage === "SEVERE" || (c.coverage === "PARTIAL" && m.coverage === "COVERED") ? c : m), d.cells[0]);
          return { date: d.date, hourFrom: worst.hour, hourTo: Math.min(24, worst.hour + 4), shortCs: d.short.cs, shortMech: d.short.mech };
        }),
      shiftCapacity: [
        {
          shiftCode: "N",
          cs: nightCs,
          shortfallAtPeak: Math.max(0, Math.max(0, ...nightPeaks) - nightCs),
          nightsAffected: nightPeaks.filter((n) => n > nightCs).length,
          nightsTotal: nightPeaks.length,
        },
      ],
    },
    facets: facetsOf(allOwn, filter),
  };
}

// ── Realtime board (#7) ────────────────────────────────────

function realtimeBoard(body: RealtimeBoardRequest): RealtimeBoard {
  const filter = normalize(body.filter);
  const dateTo = body.range === "TODAY_TOMORROW" ? addDays(filter.dateFrom, 1) : body.range === "CUSTOM" ? filter.dateTo : filter.dateFrom;
  const all = baseRows({ ...filter, dateTo });
  const rows = all.filter((r) => matches(r, filter));
  const live = rows.filter((r) => r.phase !== "COMPLETED");
  const t = (s?: string) => (s ? ms(s) : 0);
  const group = (phase: BoardGroup["phase"], sortedBy: BoardGroup["sortedBy"], key: (r: FlightRow) => number): BoardGroup => ({
    phase,
    sortedBy,
    rows: live.filter((r) => r.phase === phase).sort((a, b) => key(a) - key(b)),
  });
  const completed = rows.filter((r) => r.phase === "COMPLETED");
  const nextDate = addDays(dateTo, 1);
  const next = body.includeNextDaySummary ? baseRows({ ...filter, dateFrom: nextDate, dateTo: nextDate }).filter((r) => !r.flags.carriedOver && matches(r, filter)) : null;
  const svc = live.filter((r) => !r.flags.isCancelled && !r.flags.isNotServiced);
  return {
    serverNow: nowIso(),
    dataVersion: dataVersion("BOARD"),
    aogSyncedAt: rows[0]?.lastSyncedAt ?? null,
    etaLive: true,
    chips: {
      shortCs: svc.filter((r) => shortCs(r.staffing)).length,
      shortMech: svc.filter((r) => shortMech(r.staffing)).length,
      awaitingThf: live.filter((r) => r.phase === "AWAITING_THF").length,
    },
    completed: { count: completed.length, rows: body.includeCompleted ? completed : [] },
    groups: [
      group("AWAITING_THF", "atd", (r) => t(r.flight.atd)),
      group("ON_GROUND", "etd_or_std", (r) => t(r.flight.etd ?? r.flight.std)),
      group("INCOMING", "eta_or_sta", (r) => t(r.flight.eta ?? r.flight.sta)),
    ],
    nextDay: next
      ? { date: nextDate, flights: next.length, shortCs: next.filter((r) => shortCs(r.staffing)).length, shortMech: next.filter((r) => shortMech(r.staffing)).length }
      : null,
    facets: facetsOf(all, filter),
  };
}

// ── Station summary (#8) ───────────────────────────────────

function stationSummary(filter: FlightFilter): StationSummary {
  const stations = MOCK_STATIONS.map((s) => {
    if (s.status !== "ACTIVE") {
      return { stationCode: s.code, name: s.name, status: s.status, goLiveDate: s.goLiveDate ?? null, timezone: s.timezone, flights: null, shortCs: null, shortMech: null };
    }
    const rows = baseRows({ ...filter, stationCodes: [s.code] }).filter((r) => !r.flags.carriedOver && matches(r, filter));
    return {
      stationCode: s.code,
      name: s.name,
      status: s.status,
      goLiveDate: s.goLiveDate ?? null,
      timezone: s.timezone,
      flights: rows.length,
      shortCs: rows.filter((r) => shortCs(r.staffing)).length,
      shortMech: rows.filter((r) => shortMech(r.staffing)).length,
    };
  });
  const sum = (k: "flights" | "shortCs" | "shortMech") => stations.reduce((s, x) => s + (x[k] ?? 0), 0);
  return { all: { flights: sum("flights"), shortCs: sum("shortCs"), shortMech: sum("shortMech") }, stations };
}

// ── People view (#9) ───────────────────────────────────────

const DUTY: Record<AssignmentRole, PeopleDuty> = { B1: "CRS", B2: "B2", MECH: "MECH", CS_AS_MECH: "CS_AS_MECH" };

const positionLabel = (s: MockStaff) =>
  s.isOjt ? "OJT" : s.position === "MECH" ? "MECH" : `CS_${s.licenseCategories.join("_")}`;

function peopleView(body: PeopleViewRequest): PeopleView {
  const stations = (body.stationCodes.length ? body.stationCodes : activeStations()).filter((c) => STATION_PROFILES[c]);
  const typeFilter = (types: string[], family?: string) =>
    (!body.aircraftTypeCodes.length || types.some((t) => body.aircraftTypeCodes.includes(t))) &&
    (!body.aircraftFamilyCodes.length || body.aircraftFamilyCodes.includes(family ?? ""));
  const hasTypeFilter = body.aircraftTypeCodes.length > 0 || body.aircraftFamilyCodes.length > 0;
  const acks = pendingAck();

  const out = stations.map((stationCode) => {
    const date = body.date;
    const rows = rowsOfDay(stationCode, date, acks).filter((r) => !r.flags.isCancelled && !r.flags.isNotServiced);
    const byStaff = new Map<number, PeopleAssignment[]>();
    for (const r of rows) {
      const inFilter = typeFilter(r.flight.aircraftTypeCodes, r.aircraftFamilyCode);
      for (const a of r.assignees) {
        const entry: PeopleAssignment = {
          flightId: r.flight.flightId,
          label: r.flight.arrivalFlightNo,
          registration: r.flight.registration ?? null,
          aircraftTypeCode: r.flight.aircraftTypeCodes[0] ?? null,
          start: store.segments.get(a.segmentId)?.startAt ?? r.flight.sta,
          duty: DUTY[a.role],
          segmentKind: a.segmentKind,
          isOvernight: r.flight.isOvernight,
          outsideFilter: !inFilter,
        };
        byStaff.set(a.staff.staffId, [...(byStaff.get(a.staff.staffId) ?? []), entry]);
      }
    }
    const staffRows: PeopleStaffRow[] = staffOf(stationCode)
      .filter((s) => body.positions.length === 0 || body.positions.includes(s.position))
      .map((s) => {
        let assignments = (byStaff.get(s.staffId) ?? []).sort((a, b) => a.start.localeCompare(b.start));
        if (body.restrictAssignmentsToFilter) assignments = assignments.filter((a) => !a.outsideFilter);
        const code = teamShift(s.teamNo, date);
        return {
          staff: staffRef(s),
          licenseNo: canDo(MOCK_ME, "LICENSE_NO_VIEW", stationCode) ? s.licenseNo : null,
          positionLabel: positionLabel(s),
          shift: code === "O" ? null : { code, ...SHIFT_TIMES[code] },
          assignments,
        };
      })
      .filter((r) => r.assignments.length > 0 && (!hasTypeFilter || r.assignments.some((a) => !a.outsideFilter)));

    const unstaffed: PeopleUnstaffed[] = rows
      .filter((r) => isShort(r.staffing) && typeFilter(r.flight.aircraftTypeCodes, r.aircraftFamilyCode))
      .map((r) => {
        const role: AssignmentRole = shortCs(r.staffing) ? (r.staffing.b1.assigned < r.staffing.b1.required ? "B1" : "B2") : "MECH";
        const f = store.flights.get(r.flight.flightId)!;
        const seg = segmentsOfFlight(f.flightId)[0];
        const blocked = staffOf(stationCode)
          .filter((s) => !s.isOjt && positionFits(s, role) && onShift(s, seg.startAt))
          .map((s) => ({ s, c: checkStaff(s, seg, f, role) }))
          .filter((x) => x.c.result.outcome === "BLOCK")
          .slice(0, 2)
          .map((x) => {
            const first = x.c.result.items.find((i) => i.severity === "BLOCK")!;
            return { staff: staffRef(x.s), reasonRuleCode: first.ruleCode, params: first.params };
          });
        return {
          flightId: r.flight.flightId,
          label: r.flight.arrivalFlightNo,
          aircraftTypeCode: r.flight.aircraftTypeCodes[0] ?? null,
          start: seg.startAt,
          missingRequirement: { role, aircraftTypeCode: r.flight.aircraftTypeCodes[0] ?? null },
          blockedCandidates: blocked,
        };
      });

    const flightIds = new Set(staffRows.flatMap((s) => s.assignments.filter((a) => !a.outsideFilter).map((a) => a.flightId)));
    return { stationCode, staffCount: staffRows.length, flightCount: flightIds.size, staff: staffRows, unstaffed };
  });

  return {
    summary: {
      staff: out.reduce((s, x) => s + x.staffCount, 0),
      flights: out.reduce((s, x) => s + x.flightCount, 0),
      stations: out.filter((x) => x.staffCount > 0).length,
      unstaffedFlights: out.reduce((s, x) => s + x.unstaffed.length, 0),
    },
    stations: out,
  };
}

// ── Today (#1), actions (#2), all stations (#3), changes (#41) ──

function dataVersion(scope: string, stationCode?: string) {
  return `${scope.toLowerCase()}-${stationCode ?? "all"}-${store.version}-${Math.floor(nowMs() / 60000)}`;
}

const drill = (view: Drilldown["view"], filter?: Partial<FlightFilter>, params?: Record<string, unknown>): Drilldown => ({
  view,
  ...(filter ? { filter } : {}),
  ...(params ? { params } : {}),
});

function currentTeam(stationCode: string) {
  const s = shiftAt(stationCode, nowIso());
  return { ...s, teamNo: teamOn(s.date, s.code) };
}

function todayDashboard(stationCode: string, date: string): TodayDashboard {
  const tz = tzOf(stationCode);
  const now = nowMs();
  const rows = rowsOfDay(stationCode, date);
  const svc = rows.filter((r) => !r.flags.isCancelled && !r.flags.isNotServiced);
  const phase = (p: FlightPhase) => svc.filter((r) => r.phase === p).length;
  const ph = (p: FlightPhase) => ({ count: phase(p), drilldown: drill("TABLE", { phases: [p] }) });
  const short = svc.filter((r) => r.phase !== "COMPLETED" && isShort(r.staffing));
  const cur = currentTeam(stationCode);
  const team = staffOf(stationCode).filter((s) => s.teamNo === cur.teamNo);
  const nextShift = cur.code === "D" ? { date: cur.date, code: "N" as const } : { date: addDays(cur.date, 1), code: "D" as const };
  const nextTeamNo = teamOn(nextShift.date, nextShift.code);
  const nextTeam = staffOf(stationCode).filter((s) => s.teamNo === nextTeamNo);
  const todaysAssignments = rows.flatMap((r) => r.assignees);
  const overlapAssignments = todaysAssignments.map((a) => store.assignments.get(a.assignmentId)!).filter((a) => (a.overlapMinutes ?? 0) > 0);
  const unack = unacknowledgedRecipients(stationCode);
  const lead = team.find((s) => s.position === "CS" && s.licenseCategories.includes("B1"));
  const window = 180;

  const onShiftStaff: OnShiftStaff[] = team.map((s) => {
    const mine = activeAssignmentsOfStaff(s.staffId).map((a) => ({ a, seg: store.segments.get(a.segmentId)! }));
    const busy = mine.find((x) => ms(x.seg.startAt) <= now && ms(x.seg.endAt) > now);
    const nextA = mine.filter((x) => ms(x.seg.startAt) > now).sort((x, y) => x.seg.startAt.localeCompare(y.seg.startAt))[0];
    const labels: OnShiftStaff["roleLabelCodes"] = [];
    if (lead && s.staffId === lead.staffId) labels.push("SHIFT_LEAD");
    if (team.some((o) => o.mentorId === s.staffId)) labels.push("MENTOR");
    if (s.isOjt) labels.push("OJT");
    return {
      staff: staffRef(s),
      roleLabelCodes: labels,
      qualificationSummary: s.position === "CS" ? [`${s.licenseCategories.join("/")} ${s.typeRatings.slice(0, 2).join(" ")}`.trim()] : ["Mech"],
      state: s.isOjt ? "FOLLOWING" : busy ? "BUSY" : "FREE",
      currentFlightId: busy?.a.flightId ?? null,
      nextAssignmentAt: nextA?.seg.startAt ?? null,
      followingStaffId: s.isOjt ? (s.mentorId ?? null) : null,
      shiftRestriction: s.shiftRestriction ?? null,
    };
  });

  // Next-shift gap (mock: no B1 rated on a wide-body type flying in the next shift)
  const nextWin = shiftWindow(stationCode, nextShift.date, nextShift.code);
  const wideNext = rowsOfDay(stationCode, nextShift.date)
    .filter((r) => ms(r.flight.sta) >= ms(nextWin.start) && ms(r.flight.sta) < ms(nextWin.end))
    .flatMap((r) => r.flight.aircraftTypeCodes)
    .filter((t) => typeByCode(t)?.wide);
  const gapType = wideNext.find((t) => !nextTeam.some((s) => s.licenseCategories.includes("B1") && s.typeRatings.includes(t)));
  const offDuty = staffOf(stationCode).find((s) => teamShift(s.teamNo, nextShift.date) === "O" && s.licenseCategories.includes("B1") && gapType && s.typeRatings.includes(gapType));

  return {
    stationCode,
    timezone: tz,
    date,
    asOf: nowIso(),
    dataVersion: dataVersion("TODAY", stationCode),
    currentShift: team.length
      ? {
          shiftCode: cur.code,
          start: SHIFT_TIMES[cur.code].start,
          end: SHIFT_TIMES[cur.code].end,
          teamId: team[0].teamId,
          teamName: TEAM_NAMES[cur.teamNo],
          shiftLead: lead ? staffRef(lead) : null,
        }
      : null,
    sync: syncStates(stationCode),
    openDataIssues: { count: rows.filter((r) => r.flags.dataIncomplete).length, drilldown: drill("DATA_ISSUES", undefined, { stationCode }) },
    progress: {
      total: rows.length,
      serviced: svc.length,
      completed: ph("COMPLETED"),
      awaitingThf: ph("AWAITING_THF"),
      onGround: ph("ON_GROUND"),
      incoming: ph("INCOMING"),
      remaining: phase("AWAITING_THF") + phase("ON_GROUND") + phase("INCOMING"),
      badges: {
        delayed: { count: svc.filter((r) => r.flags.isDelayed).length, drilldown: drill("TABLE", { flags: ["DELAYED"] }) },
        overnightOnGround: { count: svc.filter((r) => r.flags.isOvernightOnGround).length, drilldown: drill("TABLE", { flags: ["OVERNIGHT_ON_GROUND"] }) },
        aog: { count: svc.filter((r) => r.flags.isAog).length, drilldown: drill("TABLE", { flags: ["AOG"] }) },
        cancelled: { count: rows.filter((r) => r.flags.isCancelled).length, drilldown: drill("TABLE", { airlineStatuses: ["CANCEL"] }) },
        notServiced: { count: rows.filter((r) => r.flags.isNotServiced).length, drilldown: drill("TABLE", { serviceStatuses: ["NOT_SERVICED"] }) },
      },
    },
    kpis: {
      staffOnShift: {
        present: team.length - (stationCode === "BKK" ? 1 : 0),
        planned: team.length,
        sickLeave: stationCode === "BKK" ? 1 : 0,
        sickLeaveCovered: true,
        infoRef: "STAFF_ON_SHIFT",
        drilldown: drill("PEOPLE", undefined, { stationCode }),
      },
      shortFlights: {
        count: short.length,
        items: short.slice(0, 5).map((r) => ({
          flightId: r.flight.flightId,
          label: r.flight.arrivalFlightNo,
          shortRoles: [...(shortCs(r.staffing) ? ["CS" as const] : []), ...(shortMech(r.staffing) ? ["MECH" as const] : [])],
        })),
        infoRef: "SHORT_FLIGHT",
        drilldown: drill("TABLE", { shortStaffedOnly: true }),
      },
      aog: {
        count: svc.filter((r) => r.flags.isAog).length,
        items: svc.filter((r) => r.flags.isAog).map((r) => ({ aogEventId: r.flags.aogEventId ?? 0, registration: r.flight.registration ?? "", status: "IN_PROGRESS" })),
        drilldown: drill("REQUESTS", undefined, { type: "CALLOUT" }),
      },
      unacknowledged: { count: unack.length, infoRef: "UNACKNOWLEDGED", drilldown: drill("TODAY", undefined, { stationCode, panel: "acknowledgements" }) },
      csAsMech: { count: todaysAssignments.filter((a) => a.role === "CS_AS_MECH").length, infoRef: "CS_AS_MECH", drilldown: drill("TABLE", { flags: ["CS_AS_MECH"] }) },
      allowedOverlap: {
        count: overlapAssignments.length,
        maxMinutes: Math.max(0, ...overlapAssignments.map((a) => a.overlapMinutes ?? 0)),
        allWithReason: overlapAssignments.every((a) => !!a.reason),
        infoRef: "OVERLAP",
        drilldown: drill("TABLE"),
      },
    },
    upcoming: {
      windowMinutes: window,
      rows: svc
        .filter((r) => r.phase === "ON_GROUND" || (r.phase === "INCOMING" && ms(r.flight.eta ?? r.flight.sta) <= now + window * 60000))
        .sort((a, b) => (a.flight.eta ?? a.flight.sta).localeCompare(b.flight.eta ?? b.flight.sta)),
    },
    onShiftStaff: {
      counts: {
        cs: team.filter((s) => s.position === "CS").length,
        mech: team.filter((s) => s.position === "MECH" && !s.isOjt).length,
        ojt: team.filter((s) => s.isOjt).length,
      },
      staff: onShiftStaff,
    },
    nextShift: nextTeam.length
      ? {
          shiftCode: nextShift.code,
          start: SHIFT_TIMES[nextShift.code].start,
          teamName: TEAM_NAMES[nextTeamNo],
          staff: nextTeam.map(staffRef),
          gaps: gapType
            ? [
                {
                  requirementCode: "B1",
                  aircraftTypeCode: gapType,
                  suggestion: offDuty ? { staff: staffRef(offDuty), source: "OFF_DUTY_AVAILABLE", restOk: true } : undefined,
                  action: "OPEN_SHIFT_URGENT",
                },
              ]
            : [],
        }
      : null,
  };
}

function syncStates(stationCode: string): TodayDashboard["sync"] {
  const tz = tzOf(stationCode);
  const now = nowMs();
  const sixAm = ms(stationLocalToUtc(todayAt(stationCode), "06:00", tz));
  const lastSix = sixAm <= now ? sixAm : sixAm - 86400000;
  // CNX shows a stale QA sync (orange badge)
  const qa = stationCode === "CNX" ? lastSix - 2 * 86400000 : lastSix;
  return [
    { source: "AOG", syncedAt: iso(now - 12 * 60000), stale: false },
    { source: "HUMAN_OS", syncedAt: iso(lastSix), stale: false },
    { source: "QA", syncedAt: iso(qa), stale: now - qa > 24 * 3600000 },
  ];
}

function unacknowledgedRecipients(stationCode: string) {
  const now = nowMs();
  return store.changes
    .filter((c) => c.stationCode === stationCode)
    .flatMap((c) => c.recipients.map((r) => ({ c, r })))
    .filter(({ r }) => !r.acknowledgedAt && r.role !== "INFORMED")
    .map(({ c, r }) => ({ c, r: { ...r, overdue: !!r.ackDueAt && ms(r.ackDueAt) < now } }));
}

const thfAllowed = (stationCode: string) =>
  canDo(MOCK_ME, "THF_ATTACH", stationCode) || hasRole(MOCK_ME, "STATION_MANAGER", stationCode) || hasRole(MOCK_ME, "SHIFT_LEAD", stationCode);
// TODO(roster): spec 01 §6.6 leaves open whether a Planner may confirm "not serviced"; the mock allows PL / SM / SL
const proposalAllowed = (stationCode: string) =>
  hasRole(MOCK_ME, "SHIFT_LEAD", stationCode) || hasRole(MOCK_ME, "STATION_MANAGER", stationCode) || hasRole(MOCK_ME, "PLANNER", stationCode);
const assignAllowed = (stationCode: string) => canDo(MOCK_ME, "ASSIGNMENT_EDIT", stationCode);
const opsAllowed = (stationCode: string) => canDo(MOCK_ME, "FLIGHT_STATUS_EDIT", stationCode);
// TODO(roster): 01 §7.9 / Q2 — may PL / SM confirm for the shift lead? The mock allows them
const confirmAllowed = (stationCode: string) =>
  canDo(MOCK_ME, "ASSIGNMENT_CONFIRM", stationCode) ||
  hasRole(MOCK_ME, "SHIFT_LEAD", stationCode) ||
  hasRole(MOCK_ME, "STATION_MANAGER", stationCode) ||
  hasRole(MOCK_ME, "PLANNER", stationCode);
const notifyAllowed = (stationCode: string) =>
  canDo(MOCK_ME, "NOTIFICATION_MANUAL_RECORD", stationCode) ||
  hasRole(MOCK_ME, "SHIFT_LEAD", stationCode) ||
  hasRole(MOCK_ME, "STATION_MANAGER", stationCode) ||
  hasRole(MOCK_ME, "PLANNER", stationCode);

function todayActions(stationCode: string): TodayActionItem[] {
  const now = nowMs();
  const date = todayAt(stationCode);
  const rows = rowsOfDay(stationCode, date);
  const items: TodayActionItem[] = [];
  const subject = (p: Partial<TodayActionItem["subject"]>): TodayActionItem["subject"] => ({
    flightId: null,
    label: null,
    staffId: null,
    changeId: null,
    blockId: null,
    proposalId: null,
    requestId: null,
    ...p,
  });
  const btn = (code: string, endpoint: string, allowed: boolean) => ({ code, endpoint, allowed });
  const age = (at?: string) => (at ? Math.max(0, Math.round((now - ms(at)) / 60000)) : null);

  for (const r of rows.filter((x) => x.phase === "AWAITING_THF")) {
    items.push({
      actionId: `thf:${r.flight.flightId}`,
      type: "AWAITING_THF",
      priority: 0,
      dueAt: r.flight.atd ?? null,
      ageMinutes: age(r.flight.atd),
      subject: subject({ flightId: r.flight.flightId, label: r.flight.arrivalFlightNo }),
      params: { atd: r.flight.atd, registration: r.flight.registration },
      primaryAction: btn("ATTACH_THF", `POST /roster/flights/${r.flight.flightId}/attach-thf`, thfAllowed(stationCode)),
      secondaryActions: [],
    });
  }
  for (const p of store.proposals.values()) {
    const f = store.flights.get(p.flightId);
    if (!f || f.stationCode !== stationCode || p.status !== "PENDING") continue;
    items.push({
      actionId: `proposal:${p.proposalId}`,
      type: "SERVICE_STATUS_PROPOSAL",
      priority: 0,
      dueAt: eff(f).eta,
      ageMinutes: age(p.detectedAt),
      subject: subject({ flightId: f.flightId, label: f.arrivalFlightNo, proposalId: p.proposalId }),
      params: { oldType: p.trigger.oldValue.join("/"), newType: p.trigger.newValue.join("/"), contractCoversTypes: p.contractCoversTypes },
      primaryAction: btn("CONFIRM_SERVICE_STATUS", `POST /roster/service-status-proposals/${p.proposalId}/confirm`, proposalAllowed(stationCode)),
      secondaryActions: [btn("REJECT_SERVICE_STATUS", `POST /roster/service-status-proposals/${p.proposalId}/reject`, proposalAllowed(stationCode))],
    });
  }
  for (const { c, r } of unacknowledgedRecipients(stationCode).filter((x) => x.r.overdue)) {
    items.push({
      actionId: `ack:${c.changeId}:${r.staffId}`,
      type: "UNACKNOWLEDGED_OVERDUE",
      priority: 0,
      dueAt: r.ackDueAt ?? null,
      ageMinutes: age(c.createdAt),
      subject: subject({ staffId: r.staffId, changeId: c.changeId, flightId: c.flightIds[0] ?? null }),
      params: { staffId: r.staffId, changeType: c.type, sentAt: c.createdAt, overdueMin: age(r.ackDueAt) },
      primaryAction: btn("COPY_LINE_MESSAGE", `POST /roster/assignment-changes/${c.changeId}/mark-notified`, notifyAllowed(stationCode)),
      secondaryActions: [],
    });
  }
  for (const b of confirmationBlocks(stationCode).filter((x) => x.status === "OVERDUE")) {
    items.push({
      actionId: `confirm:${b.blockId}`,
      type: "ASSIGN_CONFIRM_OVERDUE",
      priority: 0,
      dueAt: b.dueAt,
      ageMinutes: age(b.dueAt),
      subject: subject({ blockId: b.blockId }),
      params: { blockId: b.blockId, briefingAt: b.dueAt, openIssues: b.openIssues, teamName: b.teamName },
      primaryAction: btn("OPEN_CONFIRMATION", "GET /roster/assign-confirmations/" + b.blockId, confirmAllowed(stationCode)),
      secondaryActions: [],
    });
  }
  for (const r of rows.filter((x) => x.phase !== "COMPLETED" && !x.flags.isCancelled && !x.flags.isNotServiced && isShort(x.staffing))) {
    const start = ms(r.flight.eta ?? r.flight.sta);
    if (start > now + 6 * 3600000) continue;
    items.push({
      actionId: `short:${r.flight.flightId}`,
      type: "SHORT_FLIGHT",
      priority: 0,
      dueAt: r.flight.eta ?? r.flight.sta,
      ageMinutes: null,
      subject: subject({ flightId: r.flight.flightId, label: r.flight.arrivalFlightNo }),
      params: {
        shortRoles: [...(shortCs(r.staffing) ? ["CS"] : []), ...(shortMech(r.staffing) ? ["MECH"] : [])],
        hoursUntil: Math.max(0, Math.round(((start - now) / 3600000) * 10) / 10),
      },
      primaryAction: btn("APPLY_PROPOSAL", `POST /roster/flights/${r.flight.flightId}/solver-proposals`, assignAllowed(stationCode)),
      secondaryActions: [],
    });
  }
  for (const r of rows.filter((x) => x.flags.isAog)) {
    items.push({
      actionId: `aog:${r.flags.aogEventId}`,
      type: "AOG_OPEN",
      priority: 0,
      dueAt: null,
      ageMinutes: age(r.flight.ata),
      subject: subject({ flightId: r.flight.flightId, label: r.flight.arrivalFlightNo }),
      params: { registration: r.flight.registration, startedAt: r.flight.ata, handledBy: r.assignees[0]?.staff.shortName ?? null },
      primaryAction: btn("VIEW_EVENT", "GET /roster/requests?type=CALLOUT", true),
      secondaryActions: [],
    });
  }
  if (stationCode === "BKK") {
    const s = staffOf(stationCode).find((x) => x.position === "CS" && x.typeRatings.includes("A320"));
    if (s) {
      const affected = rows.filter((r) => r.assignees.some((a) => a.staff.staffId === s.staffId)).map((r) => r.flight.flightId);
      items.push({
        actionId: `qual:${s.staffId}`,
        type: "QUALIFICATION_EXPIRING",
        priority: 0,
        dueAt: addDays(date, 3) + "T00:00:00Z",
        ageMinutes: null,
        subject: subject({ staffId: s.staffId, flightId: affected[0] ?? null }),
        params: { staffId: s.staffId, qualificationKind: "TYPE_RATING", aircraftTypeCode: "A320", validTo: addDays(date, 3), affectedFlights: affected.slice(0, 3) },
        primaryAction: btn("VIEW_FIX", affected[0] ? `POST /roster/segments/${affected[0] * 10}/candidates` : "", assignAllowed(stationCode)),
        secondaryActions: [],
      });
    }
    items.push({
      actionId: "ot:pending",
      type: "OT_ACTUAL_PENDING",
      priority: 0,
      dueAt: null,
      ageMinutes: null,
      subject: subject({}),
      params: { count: 2, dateFrom: addDays(date, -2), dateTo: addDays(date, -1) },
      primaryAction: btn("CONFIRM_OT", "GET /roster/requests?type=OT", true),
      secondaryActions: [],
    });
  }
  // TODO(roster): the priority order is not defined (01 §10 Q14); the mock uses the order of the type list in §4.2
  const ORDER: TodayActionItem["type"][] = [
    "AWAITING_THF",
    "SERVICE_STATUS_PROPOSAL",
    "UNACKNOWLEDGED_OVERDUE",
    "ASSIGN_CONFIRM_OVERDUE",
    "SHORT_FLIGHT",
    "AOG_OPEN",
    "QUALIFICATION_EXPIRING",
    "OT_ACTUAL_PENDING",
  ];
  return items
    .sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type) || (a.dueAt ?? "").localeCompare(b.dueAt ?? ""))
    .map((it, i) => ({ ...it, priority: i + 1 }));
}

function allStations(date?: string): AllStationsToday {
  const stations: StationTodayRow[] = MOCK_STATIONS.filter((s) => s.status !== "INACTIVE").map((s) => {
    const localDate = date ?? todayAt(s.code);
    const localNow = (() => {
      const d = new Date();
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: s.timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }).formatToParts(d);
      const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
      const offMin = Math.round((Date.parse(`${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}:${g("second")}Z`) - d.getTime()) / 60000);
      const sign = offMin < 0 ? "-" : "+";
      const abs = Math.abs(offMin);
      return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}:${g("second")}${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
    })();
    const empty: StationTodayRow = {
      stationCode: s.code,
      timezone: s.timezone,
      localNow,
      localDate,
      status: s.status,
      progress: null,
      remaining: null,
      shortCs: null,
      shortMech: null,
      aog: null,
      delayed: null,
      cancelled: null,
      notServiced: null,
      staffOnShift: null,
      unacknowledged: null,
      csAsMech: null,
      drilldown: drill("TODAY", undefined, { stationCode: s.code }),
    };
    if (s.status !== "ACTIVE" || !STATION_PROFILES[s.code]) return empty;
    const d = todayDashboard(s.code, localDate);
    const rows = rowsOfDay(s.code, localDate).filter((r) => !r.flags.isCancelled && !r.flags.isNotServiced && r.phase !== "COMPLETED");
    return {
      ...empty,
      progress: {
        completed: d.progress.completed.count,
        awaitingThf: d.progress.awaitingThf.count,
        onGround: d.progress.onGround.count,
        incoming: d.progress.incoming.count,
      },
      remaining: d.progress.remaining,
      shortCs: rows.filter((r) => shortCs(r.staffing)).length,
      shortMech: rows.filter((r) => shortMech(r.staffing)).length,
      aog: d.kpis.aog.count,
      delayed: d.progress.badges.delayed.count,
      cancelled: d.progress.badges.cancelled.count,
      notServiced: d.progress.badges.notServiced.count,
      staffOnShift: d.kpis.staffOnShift.present,
      unacknowledged: d.kpis.unacknowledged.count,
      csAsMech: d.kpis.csAsMech.count,
    };
  });
  const live = stations.filter((s) => s.progress);
  const sum = (get: (s: StationTodayRow) => number | null | undefined) => live.reduce((t, s) => t + (get(s) ?? 0), 0);
  const top = live
    .flatMap((s) => [
      { stationCode: s.stationCode, role: "CS" as ShortRole, count: s.shortCs ?? 0 },
      { stationCode: s.stationCode, role: "MECH" as ShortRole, count: s.shortMech ?? 0 },
    ])
    .sort((a, b) => b.count - a.count)[0];
  const aogItems = live.flatMap((s) =>
    rowsOfDay(s.stationCode, s.localDate)
      .filter((r) => r.flags.isAog)
      .map((r) => ({ stationCode: s.stationCode, registration: r.flight.registration ?? "" })),
  );
  const completed = sum((s) => s.progress?.completed);
  const remaining = sum((s) => s.remaining);
  return {
    asOf: nowIso(),
    dataVersion: dataVersion("ALL_STATIONS"),
    totals: {
      servicedFlights: completed + remaining,
      allFlights: completed + remaining + sum((s) => s.cancelled) + sum((s) => s.notServiced),
      completed,
      remaining,
      onGround: sum((s) => s.progress?.onGround),
      incoming: sum((s) => s.progress?.incoming),
      awaitingThf: sum((s) => s.progress?.awaitingThf),
      shortFlights: { count: sum((s) => (s.shortCs ?? 0) + (s.shortMech ?? 0)), topNote: top && top.count ? top : null },
      aog: { count: aogItems.length, items: aogItems },
      unacknowledged: { count: sum((s) => s.unacknowledged), stations: live.filter((s) => s.unacknowledged).map((s) => s.stationCode) },
    },
    stations,
  };
}

// ── Week summary (#12) ─────────────────────────────────────

function weekSummary(body: WeekSummaryRequest): WeekSummary {
  const filter = normalize({ stationCodes: [body.stationCode], dateFrom: body.dateFrom, dateTo: body.dateTo });
  const tz = tzOf(body.stationCode);
  const days = datesBetween(body.dateFrom, body.dateTo);
  const perDay = days.map((date) => {
    const rows = baseRows({ ...filter, dateFrom: date, dateTo: date });
    return { date, own: rows.filter((r) => !r.flags.carriedOver && countsOnGround(r)), values: hourly(rows, date, tz, "LT").map((b) => b.total) };
  });
  const totals = new Map<string, number>();
  perDay.forEach((d) => d.own.forEach((r) => totals.set(r.flight.airlineCode, (totals.get(r.flight.airlineCode) ?? 0) + 1)));
  const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1]);
  const top = ranked.slice(0, body.topAirlines ?? 6).map(([c]) => c);
  const flights = perDay.reduce((s, d) => s + d.own.length, 0);
  let max = { aircraft: 0, date: days[0], hour: 0 };
  perDay.forEach((d) => d.values.forEach((v, hour) => v > max.aircraft && (max = { aircraft: v, date: d.date, hour })));
  const average = Array.from({ length: 24 }, (_, h) => Math.round((perDay.reduce((s, d) => s + d.values[h], 0) / (perDay.length || 1)) * 10) / 10);
  let dense = { hourFrom: 0, avg: 0 };
  for (let h = 0; h <= 20; h++) {
    const avg = (average[h] + average[h + 1] + average[h + 2] + average[h + 3]) / 4;
    if (avg > dense.avg) dense = { hourFrom: h, avg };
  }
  const prof = STATION_PROFILES[body.stationCode];
  return {
    totals: {
      flights,
      avgPerDay: Math.round(flights / (days.length || 1)),
      airlines: totals.size,
      topAirlinesShare: flights ? Math.round((top.reduce((s, c) => s + (totals.get(c) ?? 0), 0) / flights) * 100) / 100 : 0,
    },
    maxOnGround: max.aircraft ? max : null,
    densePeriod: dense.avg ? { hourFrom: dense.hourFrom, hourTo: dense.hourFrom + 4, avgAircraft: Math.round(dense.avg * 10) / 10 } : null,
    dailyByAirline: perDay.map((d) => {
      const byAirline: Record<string, number> = {};
      d.own.forEach((r) => {
        const k = top.includes(r.flight.airlineCode) ? r.flight.airlineCode : "OTHER";
        byAirline[k] = (byAirline[k] ?? 0) + 1;
      });
      return { date: d.date, total: d.own.length, byAirline };
    }),
    airlineTotals: [
      ...top.map((code) => ({ code, flights: totals.get(code) ?? 0 })),
      { code: "OTHER", flights: ranked.slice(top.length).reduce((s, [, n]) => s + n, 0) },
    ],
    hourlyOnGround: { perDay: perDay.map((d) => ({ date: d.date, values: d.values })), average },
    insights: [
      ...(dense.avg ? [{ code: "DENSE_PERIOD_DAILY", params: { hourFrom: dense.hourFrom, hourTo: dense.hourFrom + 4 } }] : []),
      ...(max.aircraft ? [{ code: "HEAVIEST_DAY", params: { date: max.date, aircraft: max.aircraft, hour: max.hour } }] : []),
      ...(prof
        ? [{ code: "SHIFT_CAPACITY_VS_PEAK", params: { shiftCode: "N", cs: prof.cs, mech: prof.mech, csRequiredAtPeak: Math.ceil(max.aircraft * 0.8), mechRequiredAtPeak: max.aircraft } }]
        : []),
    ],
  };
}

// ── Flight detail (#14) ────────────────────────────────────

const SCOPE_LABEL: Record<WorkType, string> = {
  FULL_CRS: "Transit check",
  NIGHTSTOP: "Night-stop daily check",
  MARSHALLING: "Marshalling",
  TOWING: "Towing",
  ON_CALL: "On call",
};

function flightDetail(f: MockFlight): FlightDetail {
  const e = eff(f);
  const row = buildRow(f);
  const airline = airlineByCode(f.airlineCode)!;
  const now = nowMs();
  const segs = segmentsOfFlight(f.flightId);
  const receive = segs.find((s) => s.kind === "RECEIVE");
  const shiftKey = (s: MockSegment) => {
    const x = shiftAt(f.stationCode, s.startAt);
    return `${x.date}|${x.code}`;
  };
  const segments = segs.map((seg) => {
    const as = activeAssignmentsOfSegment(seg.segmentId);
    const slots: FlightSlot[] = [];
    const fill = (role: AssignmentRole, count: number, accepts: AssignmentRole[]) => {
      const mine = as.filter((a) => accepts.includes(a.role));
      for (let i = 0; i < Math.max(count, mine.length); i++) {
        const a = mine[i] ?? null;
        slots.push({
          role: a?.role ?? role,
          requirementLabel: {
            aircraftTypeCode: e.aircraftTypeCodes[0] ?? null,
            customerAuthAirline: role === "MECH" ? null : f.airlineCode,
          },
          assignment: a ? stripActive(a) : null,
          staff: a ? refOf(a.staffId) : null,
          warnings: a ? a.checkResult.items.filter((i) => i.severity !== "INFO") : [],
        });
      }
    };
    fill("B1", seg.requirement.b1, ["B1"]);
    fill("B2", seg.requirement.b2, ["B2"]);
    fill("MECH", seg.requirement.mech, ["MECH", "CS_AS_MECH"]);
    const st = segmentState(seg);
    return {
      segment: { ...seg, coverage: st.coverage, status: st.status },
      shiftCode: shiftAt(f.stationCode, seg.startAt).code,
      sameShiftAsReceive: seg.kind === "RELEASE" && !!receive && shiftKey(seg) === shiftKey(receive),
      slots,
    };
  });
  const firstShort = segments.find((s) => ["SHORT_CS", "SHORT_MECH", "SHORT_BOTH"].includes(s.segment.status));
  const shortRolesOf = (s: SegmentStatus): ShortRole[] => (s === "SHORT_BOTH" ? ["CS", "MECH"] : s === "SHORT_CS" ? ["CS"] : s === "SHORT_MECH" ? ["MECH"] : []);
  const isOrgDefault = airline.status !== "CURRENT";
  return {
    row,
    aircraft: {
      registration: e.registration ?? null,
      aircraftTypeCode: e.aircraftTypeCodes[0] ?? null,
      engineCode: f.engineCode ?? null,
      registrationCountry: { prefix: airline.regPrefix, countryName: airline.countryName, approvalRequired: airline.approvalRequired, orgApprovalValid: airline.code !== "XHA" },
      stand: e.stand ?? null,
      flightCategory: "INTERNATIONAL",
    },
    times: {
      arrival: { scheduled: e.sta, estimated: e.eta, actual: e.ata ?? null, estimatedSource: f.opsOverride?.eta ? "PLATFORM" : "AOG" },
      departure: { scheduled: e.std, estimated: e.etd, actual: e.atd ?? null, estimatedSource: f.opsOverride?.etd ? "PLATFORM" : "AOG" },
      groundMinutes: Math.round((ms(e.atd ?? e.etd) - ms(e.ata ?? e.eta)) / 60000),
      shiftsCovered: [...new Set(segs.map(shiftKey))].map((k) => ({ date: k.split("|")[0], shiftCode: k.split("|")[1] })),
    },
    manning: {
      standard: {
        id: 300 + AIRLINES.indexOf(airline),
        level: isOrgDefault ? "ORG_DEFAULT" : "CUSTOMER_TYPE_WORK",
        airlineCode: isOrgDefault ? undefined : f.airlineCode,
        aircraftTypeCode: isOrgDefault ? undefined : e.aircraftTypeCodes[0],
        workType: e.workType,
        b1: segs[0]?.requirement.b1 ?? 0,
        b2: segs[0]?.requirement.b2 ?? 0,
        mech: segs[0]?.requirement.mech ?? 0,
        receiveWindow: { beforeMin: 10, afterMin: f.isOvernight ? 50 : 10 },
        releaseWindow: { beforeMin: f.isOvernight ? 80 : 10 },
        contractRef: isOrgDefault ? undefined : `${f.airlineCode}-LINE-${f.stationCode}`,
        status: "APPROVED",
      },
      contract: isOrgDefault
        ? null
        : {
            contractRef: `${f.airlineCode}-LINE-${f.stationCode}`,
            airlineCode: f.airlineCode,
            scopeLabel: SCOPE_LABEL[e.workType],
            estimatedManHours: f.isOvernight ? 3.5 : typeByCode(e.aircraftTypeCodes[0] ?? "")?.wide ? 2.5 : 1.5,
            coversAircraftTypes: airline.fleet,
          },
      isOrgDefault,
    },
    segments,
    staffingDeadline:
      firstShort && serviced(e)
        ? { shortRoles: shortRolesOf(firstShort.segment.status), minutesUntilStart: Math.max(0, Math.round((ms(firstShort.segment.startAt) - now) / 60000)) }
        : null,
    dayExceptions: e.exceptions,
    serviceStatusProposal: [...store.proposals.values()].find((p) => p.flightId === f.flightId && p.status === "PENDING") ?? null,
    thf: {
      attached: e.thfAttached,
      lineMaintenancesId: e.thfId ?? null,
      thfNo: e.thfAttached ? (f.thfManual?.thfNo ?? `${f.stationCode}-26-${String(e.thfId).slice(-5)}`) : null,
      attachedAt: f.thfManual?.attachedAt ?? (e.thfAttached && e.atd && f.thfLagMin !== null ? addMin(e.atd, f.thfLagMin) : null),
      attachedBy: f.thfManual ? meRef() : null,
    },
    mroTasks: null,
    sourceInfo: {
      source: f.source,
      sourceLabel: `${airline.name} schedule`,
      syncedAt: f.syncedAt,
      lastEditedBy: f.lastEditedBy ? meRef() : null,
      lastEditedAt: f.lastEditedAt ?? null,
    },
    permissions: {
      canAssign: assignAllowed(f.stationCode),
      canEditOps: opsAllowed(f.stationCode),
      canAttachThf: thfAllowed(f.stationCode),
      canConfirmServiceStatus: proposalAllowed(f.stationCode),
      withinEditWindow: true,
    },
    rowVersion: f.rowVersion,
  };
}

function stripActive(a: MockAssignment): Assignment {
  const { active: _active, ...rest } = a;
  return structuredClone(rest);
}

// ════════════════════════════════════════════════════════════
// Candidates (#23, #24) and solver (#25, #26)
// ════════════════════════════════════════════════════════════

function segmentAndFlight(segmentId: number) {
  const f = getFlight(Math.floor(segmentId / 10));
  const seg = store.segments.get(segmentId);
  return f && seg ? { f, seg } : null;
}

function candidateOf(
  s: MockStaff,
  seg: MockSegment,
  f: MockFlight,
  role: AssignmentRole,
  source: CandidateSource,
  opts: CheckOpts = {},
): CandidateCheck {
  const c = checkStaff(s, seg, f, role, opts);
  const sh = shiftAt(s.stationCode, seg.startAt);
  const code = teamShift(s.teamNo, sh.date);
  const win = code === "O" ? null : shiftWindow(s.stationCode, sh.date, code);
  const next = activeAssignmentsOfStaff(s.staffId)
    .map((a) => ({ a, sg: store.segments.get(a.segmentId)! }))
    .filter((x) => ms(x.sg.startAt) > ms(seg.startAt))
    .sort((x, y) => x.sg.startAt.localeCompare(y.sg.startAt))[0];
  const loadToday = activeAssignmentsOfStaff(s.staffId).length;
  return {
    staff: staffRef(s),
    role,
    source,
    shiftCode: code === "O" ? undefined : code,
    availableFrom: win?.start,
    availableTo: win?.end,
    nextAssignment: next
      ? { flightId: next.a.flightId, label: labelOf(store.flights.get(next.a.flightId)!), startAt: next.sg.startAt }
      : undefined,
    restMinutes: s.restShort ? 540 : 660 + (s.staffId % 5) * 30,
    overlapMinutes: c.overlapMinutes || undefined,
    checkResult: c.result,
    gateSummary: c.gateSummary,
    eligible: c.result.outcome !== "BLOCK",
    // Gate 7 (mock): prefer no overlap and a lighter day
    score: Math.max(0, 100 - c.overlapMinutes * 2 - loadToday * 4 - (c.result.outcome === "PASS" ? 0 : 15)),
    rank: 0,
    recommended: false,
  };
}

const rankList = (list: CandidateCheck[]) => {
  list.sort((a, b) => b.score - a.score);
  list.forEach((c, i) => {
    c.rank = i + 1;
    c.recommended = i === 0 && c.checkResult.outcome === "PASS";
  });
  return list;
};

function candidates(segmentId: number, body: CandidatesRequest): MockResponse {
  const found = segmentAndFlight(segmentId);
  if (!found) return mockError(404, "NOT_FOUND", "Segment not found");
  const { f, seg } = found;
  const req = seg.requirement;
  const roleOk = body.role === "CS_AS_MECH" ? req.mech > 0 : body.role === "MECH" ? req.mech > 0 : body.role === "B1" ? req.b1 > 0 : req.b2 > 0;
  if (!roleOk) return mockError(400, "VALIDATION_FAILED", "Role is not required by this segment", { fields: { role: "NOT_REQUIRED" } });
  const ignore = new Set(body.replacingAssignmentId ? [body.replacingAssignmentId] : []);
  const replacing = body.replacingAssignmentId ? store.assignments.get(body.replacingAssignmentId) : undefined;
  const onSeg = new Set(activeAssignmentsOfSegment(seg.segmentId).filter((a) => a.assignmentId !== replacing?.assignmentId).map((a) => a.staffId));
  if (replacing) onSeg.add(replacing.staffId);
  const people = staffOf(f.stationCode).filter((s) => !s.isOjt && !onSeg.has(s.staffId) && onShift(s, seg.startAt));
  const checks = people.filter((s) => positionFits(s, body.role)).map((s) => candidateOf(s, seg, f, body.role, "IN_SHIFT", { ignore }));
  // Show up to two people of the other position as "not allowed in this slot" (gate 0)
  if (body.includeIneligible && body.role !== "MECH")
    checks.push(...people.filter((s) => s.position === "MECH").slice(0, 2).map((s) => candidateOf(s, seg, f, body.role, "IN_SHIFT", { ignore })));
  const eligible = rankList(checks.filter((c) => c.eligible));
  const ineligible = checks.filter((c) => !c.eligible);
  let fallback: CandidatesResponse["csAsMechFallback"] = null;
  if (body.role === "MECH" && !eligible.length) {
    const cs = rankList(
      people.filter((s) => s.position === "CS").map((s) => candidateOf(s, seg, f, "CS_AS_MECH", "IN_SHIFT", { ignore })).filter((c) => c.eligible),
    );
    fallback = { available: cs.length, staff: cs, csStillEnoughForCrs: true };
  }
  const limit = body.limit ?? 20;
  return mockOk<CandidatesResponse>({
    eligible: eligible.slice(0, limit),
    ineligible: body.includeIneligible ? ineligible.slice(0, limit) : [],
    counts: {
      eligible: eligible.length,
      eligibleWithOverlapWarn: eligible.filter((c) => (c.overlapMinutes ?? 0) > 0).length,
      ineligible: ineligible.length,
    },
    csAsMechFallback: fallback,
    noEligible: eligible.length === 0 && !(fallback && fallback.available),
  });
}

const NEARBY: Record<string, string[]> = { BKK: ["DMK"], DMK: ["BKK"], HKT: ["KBV", "HDY"], KBV: ["HKT"], HDY: ["HKT"], CNX: ["CEI"], CEI: ["CNX"] };

function urgentCandidates(segmentId: number, body: UrgentCandidatesRequest): MockResponse {
  const found = segmentAndFlight(segmentId);
  if (!found) return mockError(404, "NOT_FOUND", "Segment not found");
  const { f, seg } = found;
  const role = body.role;
  const sources = body.sources ?? ["IN_SHIFT", "EXTEND_SHIFT_OT", "OFF_DUTY_AVAILABLE", "NEARBY_STATION"];
  const onSeg = new Set(activeAssignmentsOfSegment(seg.segmentId).map((a) => a.staffId));
  const fit = (s: MockStaff) => !s.isOjt && !onSeg.has(s.staffId) && positionFits(s, role);
  const sh = shiftAt(f.stationCode, seg.startAt);
  const curWin = shiftWindow(f.stationCode, sh.date, sh.code);
  const tiers: UrgentCandidatesResponse["tiers"] = [];

  for (const source of sources) {
    let list: CandidateCheck[] = [];
    let emptyReason: string | null = null;
    if (source === "IN_SHIFT") {
      list = staffOf(f.stationCode)
        .filter((s) => fit(s) && onShift(s, seg.startAt))
        .map((s) => candidateOf(s, seg, f, role, source))
        .filter((c) => c.eligible);
      if (!list.length) emptyReason = "NO_ONE_FREE_IN_SHIFT";
    } else if (source === "EXTEND_SHIFT_OT") {
      // The shift that ended when this one started can stay on (needs approval past 12 h)
      const sinceStart = (ms(seg.startAt) - ms(curWin.start)) / 60000;
      if (sinceStart > 4 * 60) emptyReason = "NO_SHIFT_ENDING_NEARBY";
      else {
        const prev = sh.code === "D" ? { date: addDays(sh.date, -1), code: "N" as const } : { date: sh.date, code: "D" as const };
        const extendTo = Math.round((ms(seg.endAt) - ms(curWin.start)) / 60000);
        list = staffOf(f.stationCode)
          .filter((s) => fit(s) && teamShift(s.teamNo, prev.date) === prev.code)
          .map((s) =>
            candidateOf(s, seg, f, role, source, {
              skipShiftGate: true,
              extra: [
                {
                  gate: 6,
                  ruleCode: "SHIFT_EXTENSION",
                  severity: "APPROVAL_REQUIRED",
                  staffId: s.staffId,
                  params: { totalMinutes: 720 + extendTo, limit: 720, approverRole: "SENIOR_MANAGER" },
                  canOverrideWithReason: false,
                },
              ],
            }),
          )
          .filter((c) => c.eligible);
        if (!list.length) emptyReason = "NO_SHIFT_ENDING_NEARBY";
      }
    } else if (source === "OFF_DUTY_AVAILABLE") {
      list = staffOf(f.stationCode)
        .filter((s) => fit(s) && teamShift(s.teamNo, sh.date) === "O")
        .slice(0, 6)
        .map((s) => {
          const c = candidateOf(s, seg, f, role, source, { skipShiftGate: true });
          if (teamShift(s.teamNo, addDays(sh.date, 1)) === "D")
            c.sideEffects = [{ staffId: s.staffId, effect: "NEXT_SHIFT_REST_SHORT", params: { restMinutes: 540, requiredMinutes: 660 } }];
          return c;
        })
        .filter((c) => c.eligible);
      if (!list.length) emptyReason = "NO_ONE_OFF_DUTY";
    } else {
      // TODO(roster): "nearby station" and travel time are not defined (01 §10 Q10)
      list = (NEARBY[f.stationCode] ?? [])
        .flatMap((code) => staffOf(code))
        .filter((s) => fit(s) && onShift(s, seg.startAt))
        .slice(0, 4)
        .map((s) =>
          candidateOf(s, seg, f, role, source, {
            skipShiftGate: true,
            extra: [
              {
                gate: null,
                ruleCode: "TRAVEL_REQUIRED",
                severity: "INFO",
                staffId: s.staffId,
                params: { fromStation: s.stationCode, travelMinutes: 90 },
                canOverrideWithReason: false,
              },
            ],
          }),
        )
        .filter((c) => c.eligible);
      if (!list.length) emptyReason = "NO_NEARBY_STATION";
    }
    tiers.push({ source, candidates: rankList(list), emptyReason });
  }
  return mockOk<UrgentCandidatesResponse>({ tiers, responseTargetMinutes: 45 });
}

const PROPOSAL_TTL_MS = 10 * 60 * 1000;

function makeSolverProposals(f: MockFlight, body: SolverProposalsRequest): SolverProposal[] {
  const segs = segmentsOfFlight(f.flightId).filter((s) => !body.segmentIds?.length || body.segmentIds.includes(s.segmentId));
  const slots: { seg: MockSegment; role: AssignmentRole }[] = [];
  for (const seg of segs) {
    const st = segmentState(seg).coverage;
    for (let i = st.b1; i < seg.requirement.b1; i++) slots.push({ seg, role: "B1" });
    for (let i = st.b2; i < seg.requirement.b2; i++) slots.push({ seg, role: "B2" });
    for (let i = st.mech + st.csAsMech; i < seg.requirement.mech; i++) slots.push({ seg, role: "MECH" });
  }
  if (!slots.length) return [];
  const options = slots.map(({ seg, role }) =>
    rankList(
      staffOf(f.stationCode)
        .filter((s) => !s.isOjt && positionFits(s, role) && onShift(s, seg.startAt) && !activeAssignmentsOfSegment(seg.segmentId).some((a) => a.staffId === s.staffId))
        .map((s) => candidateOf(s, seg, f, role, "IN_SHIFT"))
        .filter((c) => c.checkResult.outcome === "PASS" || c.checkResult.outcome === "WARN"),
    ),
  );
  const proposals: SolverProposal[] = [];
  for (let variant = 0; variant < Math.min(body.maxProposals ?? 3, 3); variant++) {
    const used = new Set<number>();
    const ops: SolverOperation[] = [];
    const checks: CheckResult[] = [];
    const impacts: Impact[] = [];
    slots.forEach(({ seg, role }, i) => {
      const pick = options[i].filter((c) => !used.has(c.staff.staffId))[variant] ?? options[i].find((c) => !used.has(c.staff.staffId));
      if (!pick) return;
      used.add(pick.staff.staffId);
      ops.push({ op: "ASSIGN", segmentId: seg.segmentId, flightId: f.flightId, role, staffId: pick.staff.staffId });
      checks.push(pick.checkResult);
      impacts.push({ staffId: pick.staff.staffId, flightId: f.flightId, segmentId: seg.segmentId, effect: "STILL_OK" });
    });
    if (!ops.length) break;
    const key = ops.map((o) => `${o.segmentId}:${o.staffId}`).join(",");
    if (proposals.some((p) => p.operations.map((o) => `${o.segmentId}:${o.staffId}`).join(",") === key)) continue;
    const proposalId = nextId();
    const proposal: SolverProposal = {
      proposalId,
      proposalToken: `${proposalId}.${store.version}`,
      forFlightId: f.flightId,
      summary: { fillsAll: ops.length === slots.length, flightsTouched: 1 },
      operations: ops,
      checkResult: combine(checks),
      impacts,
      score: Math.round(checks.reduce((s, c) => s + (c.outcome === "PASS" ? 30 : 15), 0) / ops.length) + (ops.length === slots.length ? 50 : 0),
    };
    store.solver.set(proposalId, { proposal, version: store.version, createdAt: nowMs() });
    proposals.push(proposal);
  }
  return proposals;
}

// ════════════════════════════════════════════════════════════
// Writes
// ════════════════════════════════════════════════════════════

const forbidden = (what: string) => mockError(403, "FORBIDDEN", `You may not ${what} at this station`);

function newChange(
  type: AssignmentChange["type"],
  stationCode: string,
  as: { assignmentId: number; flightId: number }[],
  recipients: { staffId: number; role: "RELEASED" | "ASSIGNED" | "INFORMED" }[],
  checkResult: CheckResult,
  reason?: Reason,
  note?: string,
  handover?: AssignmentChange["handover"],
): AssignmentChange {
  const now = nowMs();
  const ch: AssignmentChange = {
    changeId: nextId(),
    stationCode,
    type,
    flightIds: [...new Set(as.map((a) => a.flightId))],
    assignmentIds: as.map((a) => a.assignmentId),
    reason,
    note,
    checkResult,
    ruleSetVersion: RULE_SET_VERSION,
    handover,
    recipients: recipients.map((r) => ({
      staffId: r.staffId,
      role: r.role,
      notificationIds: [nextId()],
      ackDueAt: r.role === "INFORMED" ? undefined : iso(now + 30 * 60000),
      overdue: false,
    })),
    createdAt: iso(now),
    createdBy: MOCK_ME.user.userId,
  };
  store.changes.push(ch);
  return ch;
}

const bump = () => {
  store.version++;
};

/** A short slot the released person could take (for "suggestion" on RELEASED impacts) */
function suggestionFor(staff: MockStaff, notFlightId: number): Impact["suggestion"] {
  const today = todayAt(staff.stationCode);
  const now = nowMs();
  for (const f of flightsOfDay(staff.stationCode, today)) {
    if (f.flightId === notFlightId) continue;
    for (const seg of segmentsOfFlight(f.flightId)) {
      if (ms(seg.startAt) < now) continue;
      const st = segmentState(seg);
      const role: AssignmentRole | null =
        staff.position === "MECH"
          ? st.coverage.mech + st.coverage.csAsMech < seg.requirement.mech
            ? "MECH"
            : null
          : st.coverage.b1 < seg.requirement.b1 && staff.licenseCategories.includes("B1")
            ? "B1"
            : st.coverage.b2 < seg.requirement.b2 && staff.licenseCategories.includes("B2")
              ? "B2"
              : null;
      if (role && checkStaff(staff, seg, f, role).result.outcome === "PASS")
        return { action: "ASSIGN", segmentId: seg.segmentId, flightId: f.flightId, role };
    }
  }
  return undefined;
}

function addAssignment(body: AddAssignmentRequest): MockResponse {
  const found = segmentAndFlight(body.segmentId);
  if (!found) return mockError(404, "NOT_FOUND", "Segment not found");
  const { f, seg } = found;
  if (!assignAllowed(f.stationCode)) return forbidden("assign people");
  const staff = staffById(body.staffId);
  if (!staff) return mockError(400, "VALIDATION_FAILED", "Unknown staff", { fields: { staffId: "NOT_FOUND" } });
  if (activeAssignmentsOfSegment(seg.segmentId).some((a) => a.staffId === staff.staffId))
    return mockError(409, "INVALID_STATE", "This person is already on the segment", { reason: "ALREADY_ASSIGNED" });
  const c = checkStaff(staff, seg, f, body.role);
  if (!body.dryRun) {
    const blocked = ruleGate(c.result, body.overrideReasons);
    if (blocked) return blocked;
  }
  const a = makeAssignment(seg, staff.staffId, body.role, body.level, body.dryRun ? 0 : nextId(), c.result);
  a.overlapMinutes = c.overlapMinutes || undefined;
  a.reason = body.reason;
  let approvalRequestId: number | null = null;
  if (c.result.outcome === "APPROVAL_REQUIRED") {
    a.approvalStatus = "PENDING_APPROVAL";
    approvalRequestId = body.dryRun ? null : nextId();
  }
  const impacts: Impact[] = [
    c.overlapMinutes
      ? { staffId: staff.staffId, flightId: c.overlapFlightId, effect: "NEW_CONFLICT", params: { minutes: c.overlapMinutes } }
      : { staffId: staff.staffId, flightId: f.flightId, segmentId: seg.segmentId, effect: "STILL_OK" },
  ];
  let change: AssignmentChange | null = null;
  if (!body.dryRun) {
    addAssignmentToStore(a);
    change = newChange("ASSIGN", f.stationCode, [a], [{ staffId: staff.staffId, role: "ASSIGNED" }], c.result, body.reason, body.note);
    bump();
  }
  return mockOk({ assignment: stripActive(a), checkResult: c.result, impacts, change, approvalRequestId });
}

function assignmentWithFlight(assignmentId: number) {
  const a = store.assignments.get(assignmentId);
  if (!a) {
    // Generated ids are segmentId * 10 + slot: load the day first
    getFlight(Math.floor(assignmentId / 100));
  }
  const found = store.assignments.get(assignmentId);
  if (!found) return null;
  const f = getFlight(found.flightId)!;
  const seg = store.segments.get(found.segmentId)!;
  return { a: found, f, seg };
}

function reassign(assignmentId: number, body: ReassignRequest): MockResponse {
  const found = assignmentWithFlight(assignmentId);
  if (!found) return mockError(404, "NOT_FOUND", "Assignment not found");
  const { a, f, seg } = found;
  if (!assignAllowed(f.stationCode)) return forbidden("change people");
  if (!a.active) return mockError(409, "INVALID_STATE", "The assignment was removed", { reason: "ASSIGNMENT_REMOVED" });
  if (body.rowVersion !== a.rowVersion) return mockError(409, "VERSION_CONFLICT", "Someone changed this assignment", stripActive(a));
  const newStaff = staffById(body.newStaffId);
  if (!newStaff) return mockError(400, "VALIDATION_FAILED", "Unknown staff", { fields: { newStaffId: "NOT_FOUND" } });
  if (newStaff.staffId === a.staffId) return mockError(400, "VALIDATION_FAILED", "Same person", { fields: { newStaffId: "SAME_PERSON" } });
  const started = nowMs() >= ms(seg.startAt);
  if (started && !body.handover?.note?.trim() && !body.dryRun)
    return mockError(400, "VALIDATION_FAILED", "A handover note is required once work has started", { fields: { handover: "REQUIRED" } });
  const c = checkStaff(newStaff, seg, f, a.role, { ignore: new Set([a.assignmentId]) });
  if (!body.dryRun) {
    const blocked = ruleGate(c.result, body.overrideReasons);
    if (blocked) return blocked;
  }
  const oldStaff = staffById(a.staffId)!;
  const suggestion = suggestionFor(oldStaff, f.flightId);
  const impacts: Impact[] = [
    c.overlapMinutes
      ? { staffId: newStaff.staffId, flightId: c.overlapFlightId, effect: "NEW_CONFLICT", params: { minutes: c.overlapMinutes } }
      : { staffId: newStaff.staffId, flightId: f.flightId, effect: "STILL_OK", params: { gapMin: 30 } },
    { staffId: oldStaff.staffId, flightId: f.flightId, effect: "RELEASED", suggestion },
  ];
  if (started) impacts.push({ staffId: oldStaff.staffId, flightId: f.flightId, segmentId: seg.segmentId, effect: "HANDOVER_REQUIRED" });
  const before = stripActive(a);
  const after: Assignment = {
    ...before,
    staffId: newStaff.staffId,
    checkResult: c.result,
    overlapMinutes: c.overlapMinutes || undefined,
    reason: body.reason,
    rowVersion: a.rowVersion + 1,
    acknowledgedAt: undefined,
    approvalStatus: c.result.outcome === "APPROVAL_REQUIRED" ? "PENDING_APPROVAL" : undefined,
    handover: started ? { fromStaffId: oldStaff.staffId, toStaffId: newStaff.staffId, segmentId: seg.segmentId, note: body.handover?.note, at: nowIso() } : undefined,
  };
  let change: AssignmentChange | null = null;
  if (!body.dryRun) {
    setAssignmentStaff(a, newStaff.staffId);
    Object.assign(a, { ...after, active: true });
    if (body.applySuggestionsForReleased && suggestion) {
      const sf = getFlight(suggestion.flightId)!;
      const sseg = store.segments.get(suggestion.segmentId)!;
      addAssignmentToStore(makeAssignment(sseg, oldStaff.staffId, suggestion.role, a.level, nextId(), checkStaff(oldStaff, sseg, sf, suggestion.role).result));
    }
    change = newChange(
      "REASSIGN",
      f.stationCode,
      [a],
      [
        { staffId: oldStaff.staffId, role: "RELEASED" },
        { staffId: newStaff.staffId, role: "ASSIGNED" },
      ],
      c.result,
      body.reason,
      body.note,
      after.handover,
    );
    bump();
  }
  return mockOk({
    before,
    after,
    checkResult: c.result,
    impacts,
    noOtherFlightBecomesShort: true,
    handoverRecorded: !body.dryRun && !!after.handover,
    change,
  });
}

function swap(body: SwapRequest): MockResponse {
  const fa = getFlight(body.flightIdA);
  const fb = getFlight(body.flightIdB);
  if (!fa || !fb) return mockError(404, "NOT_FOUND", "Flight not found");
  if (fa.stationCode !== fb.stationCode)
    return mockError(400, "VALIDATION_FAILED", "Both flights must be at the same station", { fields: { flightIdB: "OTHER_STATION" } });
  if (!assignAllowed(fa.stationCode)) return forbidden("swap people");
  const ofFlight = (f: MockFlight) => segmentsOfFlight(f.flightId).flatMap((s) => activeAssignmentsOfSegment(s.segmentId));
  const asA = ofFlight(fa);
  const asB = ofFlight(fb);

  let pairs = body.pairs;
  const unswappable: SwapResponse["unswappableRoles"] = [];
  if (!pairs.length) {
    if (!body.dryRun) return mockError(400, "VALIDATION_FAILED", "Choose at least one pair", { fields: { pairs: "REQUIRED" } });
    // dryRun without pairs: propose one pair per role found on both sides
    pairs = [];
    for (const role of ["B1", "B2", "MECH", "CS_AS_MECH"] as AssignmentRole[]) {
      const a = asA.find((x) => x.role === role);
      const b = asB.find((x) => x.role === role);
      if (a && b) pairs.push({ assignmentIdA: a.assignmentId, assignmentIdB: b.assignmentId, rowVersionA: a.rowVersion, rowVersionB: b.rowVersion });
      else if (a || b) unswappable.push({ role, reasonCodes: ["NO_COUNTERPART"], checkResult: null });
    }
  }

  const results: SwapResponse["pairs"] = [];
  const impacts: Impact[] = [];
  for (const p of pairs) {
    const a = store.assignments.get(p.assignmentIdA);
    const b = store.assignments.get(p.assignmentIdB);
    if (!a || !b || !a.active || !b.active) return mockError(404, "NOT_FOUND", "Assignment not found");
    if (a.flightId !== fa.flightId || b.flightId !== fb.flightId)
      return mockError(400, "VALIDATION_FAILED", "Assignment is not on that flight", { fields: { pairs: "WRONG_FLIGHT" } });
    if (a.rowVersion !== p.rowVersionA || b.rowVersion !== p.rowVersionB)
      return mockError(409, "VERSION_CONFLICT", "Someone changed one of these assignments", { a: stripActive(a), b: stripActive(b) });
    if (a.role !== b.role) return mockError(400, "VALIDATION_FAILED", "Roles differ", { fields: { pairs: "ROLE_MISMATCH" } });
    const sA = staffById(a.staffId)!;
    const sB = staffById(b.staffId)!;
    const ignore = new Set([a.assignmentId, b.assignmentId]);
    const aToB = checkStaff(sA, store.segments.get(b.segmentId)!, fb, b.role, { ignore });
    const bToA = checkStaff(sB, store.segments.get(a.segmentId)!, fa, a.role, { ignore });
    results.push({
      assignmentIdA: a.assignmentId,
      assignmentIdB: b.assignmentId,
      role: a.role,
      aToB: { staff: staffRef(sA), checkResult: aToB.result },
      bToA: { staff: staffRef(sB), checkResult: bToA.result },
      swappable: aToB.result.outcome !== "BLOCK" && bToA.result.outcome !== "BLOCK",
    });
    impacts.push(
      { staffId: sA.staffId, flightId: fb.flightId, effect: aToB.overlapMinutes ? "NEW_CONFLICT" : "STILL_OK", params: aToB.overlapMinutes ? { minutes: aToB.overlapMinutes } : undefined },
      { staffId: sB.staffId, flightId: fa.flightId, effect: bToA.overlapMinutes ? "NEW_CONFLICT" : "STILL_OK", params: bToA.overlapMinutes ? { minutes: bToA.overlapMinutes } : undefined },
    );
  }
  const all = combine(results.flatMap((r) => [r.aToB.checkResult, r.bToA.checkResult]));
  let change: AssignmentChange | null = null;
  if (!body.dryRun) {
    // All pairs or none
    const blocked = ruleGate(all, body.overrideReasons);
    if (blocked) return blocked;
    const touched: MockAssignment[] = [];
    for (const r of results) {
      const a = store.assignments.get(r.assignmentIdA)!;
      const b = store.assignments.get(r.assignmentIdB)!;
      const sA = a.staffId;
      const sB = b.staffId;
      setAssignmentStaff(a, sB);
      setAssignmentStaff(b, sA);
      a.checkResult = r.bToA.checkResult;
      b.checkResult = r.aToB.checkResult;
      a.rowVersion++;
      b.rowVersion++;
      a.acknowledgedAt = undefined;
      b.acknowledgedAt = undefined;
      a.reason = body.reason;
      b.reason = body.reason;
      touched.push(a, b);
    }
    change = newChange(
      "SWAP",
      fa.stationCode,
      touched,
      touched.map((t) => ({ staffId: t.staffId, role: "ASSIGNED" as const })),
      all,
      body.reason,
      body.note,
    );
    bump();
  }
  return mockOk<SwapResponse>({ pairs: results, unswappableRoles: unswappable, impacts, noOtherFlightBecomesShort: true, change });
}

function removeAssignment(assignmentId: number, body: RemoveAssignmentRequest): MockResponse {
  const found = assignmentWithFlight(assignmentId);
  if (!found) return mockError(404, "NOT_FOUND", "Assignment not found");
  const { a, f, seg } = found;
  if (!assignAllowed(f.stationCode)) return forbidden("remove people");
  if (!a.active) return mockError(409, "INVALID_STATE", "Already removed", { reason: "ASSIGNMENT_REMOVED" });
  if (body.rowVersion !== a.rowVersion) return mockError(409, "VERSION_CONFLICT", "Someone changed this assignment", stripActive(a));
  if (!body.reason?.code) return mockError(400, "VALIDATION_FAILED", "Reason is required", { fields: { reason: "REQUIRED" } });
  const started = nowMs() >= ms(seg.startAt);
  if (started && !body.handover?.note?.trim() && !body.dryRun)
    return mockError(400, "VALIDATION_FAILED", "A handover note is required once work has started", { fields: { handover: "REQUIRED" } });
  const e = eff(f);
  const after = staffingOf(e, new Set([a.assignmentId]));
  const becomesShort = isShort(after) && !isShort(staffingOf(e));
  const check = resultOf(
    becomesShort
      ? [{ gate: null, ruleCode: "FLIGHT_BECOMES_SHORT", severity: "WARN", staffId: a.staffId, date: f.date, params: { role: a.role, flight: labelOf(f) }, canOverrideWithReason: true }]
      : [],
  );
  if (!body.dryRun) {
    const blocked = ruleGate(check, body.overrideReasons);
    if (blocked) return blocked;
  }
  const impacts: Impact[] = [
    { staffId: a.staffId, flightId: f.flightId, effect: "RELEASED", suggestion: suggestionFor(staffById(a.staffId)!, f.flightId) },
    ...(becomesShort ? [{ staffId: a.staffId, flightId: f.flightId, segmentId: seg.segmentId, effect: "FLIGHT_BECOMES_SHORT" as const }] : []),
  ];
  let change: AssignmentChange | null = null;
  if (!body.dryRun) {
    a.active = false;
    a.rowVersion++;
    change = newChange("REMOVE", f.stationCode, [a], [{ staffId: a.staffId, role: "RELEASED" }], check, body.reason);
    bump();
  }
  return mockOk({ segmentStaffingAfter: after, impacts, change, checkResult: check });
}

/** Runs a mutation and puts the flight back when it was only a dryRun */
function withDryRun<T>(dryRun: boolean | undefined, flightIds: number[], run: () => T): T {
  if (!dryRun) return run();
  const flights = flightIds.map((id) => structuredClone(store.flights.get(id)!));
  const segs = flightIds.flatMap((id) => segmentsOfFlight(id)).map((s) => structuredClone(s));
  const assigns = flightIds
    .flatMap((id) => segmentsOfFlight(id))
    .flatMap((s) => (store.bySegment.get(s.segmentId) ?? []).map((aid) => store.assignments.get(aid)!))
    .map((a) => structuredClone(a));
  const exceptions = [...store.exceptions];
  const proposals = new Map([...store.proposals.entries()].map(([k, v]) => [k, structuredClone(v)]));
  const changes = store.changes.length;
  const version = store.version;
  const seq = store.seq;
  try {
    return run();
  } finally {
    flights.forEach((f) => store.flights.set(f.flightId, f));
    segs.forEach((s) => store.segments.set(s.segmentId, s));
    assigns.forEach((a) => store.assignments.set(a.assignmentId, a));
    store.exceptions = exceptions;
    store.proposals = proposals;
    store.changes.length = changes;
    store.version = version;
    store.seq = seq;
  }
}

function resegment(f: MockFlight) {
  const e = eff(f);
  return segmentsOfFlight(f.flightId).map((s) => {
    if (s.kind === "FULL") {
      s.startAt = addMin(e.ata ?? e.eta, -10);
      s.endAt = addMin(e.atd ?? e.etd, 10);
    } else if (s.kind === "RECEIVE") {
      s.startAt = addMin(e.ata ?? e.eta, -10);
      s.endAt = addMin(e.ata ?? e.eta, 50);
    } else {
      s.startAt = addMin(e.atd ?? e.etd, -80);
      s.endAt = addMin(e.atd ?? e.etd, 10);
    }
    return { segmentId: s.segmentId, startAt: s.startAt, endAt: s.endAt };
  });
}

/** Re-checks everyone on the flight after a time / day change (gates 1, 2, 6) */
function recheckFlight(f: MockFlight) {
  const results: CheckResult[] = [];
  const impacts: Impact[] = [];
  for (const seg of segmentsOfFlight(f.flightId)) {
    for (const a of activeAssignmentsOfSegment(seg.segmentId)) {
      const s = staffById(a.staffId)!;
      const c = checkStaff(s, seg, f, a.role, { ignore: new Set([a.assignmentId]) });
      a.checkResult = c.result;
      a.overlapMinutes = c.overlapMinutes || undefined;
      results.push(c.result);
      impacts.push(
        c.overlapMinutes
          ? { staffId: s.staffId, flightId: c.overlapFlightId, effect: "NEW_CONFLICT", params: { minutes: c.overlapMinutes } }
          : { staffId: s.staffId, flightId: f.flightId, effect: "STILL_OK" },
      );
    }
  }
  return { checkResult: combine(results), impacts };
}

function releaseFlight(f: MockFlight, type: AssignmentChange["type"], reason: Reason | undefined) {
  const released = segmentsOfFlight(f.flightId).flatMap((s) => activeAssignmentsOfSegment(s.segmentId));
  released.forEach((a) => {
    a.active = false;
    a.rowVersion++;
  });
  const change = newChange(
    type,
    f.stationCode,
    released,
    released.map((a) => ({ staffId: a.staffId, role: "RELEASED" as const })),
    resultOf([]),
    reason,
  );
  return { released, change };
}

function updateOps(flightId: number, body: OpsUpdateRequest): MockResponse {
  const f = getFlight(flightId);
  if (!f) return mockError(404, "NOT_FOUND", "Flight not found");
  if (!opsAllowed(f.stationCode)) return forbidden("edit flight times");
  if (body.rowVersion !== f.rowVersion) return mockError(409, "VERSION_CONFLICT", "Someone changed this flight", buildRow(f));
  const cur = eff(f);
  const pick = (k: "eta" | "ata" | "etd" | "atd") => (k in body ? (body[k] ?? null) : undefined);
  const next = { ata: pick("ata") === undefined ? cur.ata : (pick("ata") ?? undefined), atd: pick("atd") === undefined ? cur.atd : (pick("atd") ?? undefined) };
  if (next.ata && next.atd && ms(next.atd) < ms(next.ata))
    return mockError(400, "VALIDATION_FAILED", "ATD is before ATA", { fields: { atd: "BEFORE_ATA" } });
  if (next.ata && ms(next.ata) > nowMs() + 15 * 60000)
    return mockError(400, "VALIDATION_FAILED", "ATA is in the future", { fields: { ata: "IN_FUTURE" } });
  if (body.airlineStatusForDay && body.airlineStatusForDay !== cur.airlineStatus && !body.reason?.code)
    return mockError(400, "VALIDATION_FAILED", "A reason is needed to change the status", { fields: { reason: "REQUIRED" } });

  return withDryRun(body.dryRun, [flightId], () => {
    const o = { ...(f.opsOverride ?? {}) };
    (["eta", "ata", "etd", "atd"] as const).forEach((k) => {
      if (!(k in body)) return;
      if (body[k] === null) delete o[k];
      else o[k] = body[k];
    });
    o.updatedBy = MOCK_ME.user.userId;
    o.updatedAt = nowIso();
    f.opsOverride = o;
    if (body.note !== undefined) f.note = body.note;
    if (body.airlineStatusForDay && body.airlineStatusForDay !== cur.airlineStatus) {
      store.exceptions.push({
        id: nextId(),
        stationCode: f.stationCode,
        seriesKey: { airlineCode: f.airlineCode, arrivalFlightNo: f.arrivalFlightNo, departureFlightNo: f.departureFlightNo },
        dateFrom: f.date,
        dateTo: f.date,
        changes: [{ field: "airlineStatus", oldValue: cur.airlineStatus, newValue: body.airlineStatusForDay }],
        reason: body.reason ?? { code: "OPS_UPDATE" },
        source: "PLATFORM",
        rowVersion: 1,
      });
      if (body.airlineStatusForDay === "CANCEL") releaseFlight(f, "REMOVE", body.reason);
    }
    const segmentsShifted = resegment(f);
    // Times are facts: a BLOCK on a person does not stop the save, it flags the assignment (01 §6.2)
    const recheck = recheckFlight(f);
    f.rowVersion++;
    f.lastEditedBy = MOCK_ME.user.userId;
    f.lastEditedAt = nowIso();
    bump();
    return mockOk({ row: buildRow(f), recheck, segmentsShifted, rowVersion: f.rowVersion });
  });
}

function createDayException(body: DayExceptionRequest): MockResponse {
  const f = getFlight(body.flightId);
  if (!f) return mockError(404, "NOT_FOUND", "Flight not found");
  if (!opsAllowed(f.stationCode)) return forbidden("change flights");
  if (!body.changes?.length) return mockError(400, "VALIDATION_FAILED", "No change given", { fields: { changes: "REQUIRED" } });
  if (!body.reason?.code) return mockError(400, "VALIDATION_FAILED", "Reason is required", { fields: { reason: "REQUIRED" } });
  if (body.dateTo < body.dateFrom) return mockError(400, "VALIDATION_FAILED", "Date range is reversed", { fields: { dateTo: "BEFORE_FROM" } });
  const affected = datesBetween(body.dateFrom, body.dateTo)
    .map((date) => flightsOfDay(f.stationCode, date).find((x) => x.idx === f.idx))
    .filter((x): x is MockFlight => !!x);
  return withDryRun(body.dryRun, affected.map((x) => x.flightId), () => {
    const cur = eff(f);
    const ex: FlightDayException = {
      id: nextId(),
      stationCode: f.stationCode,
      seriesKey: { airlineCode: f.airlineCode, arrivalFlightNo: f.arrivalFlightNo, departureFlightNo: f.departureFlightNo },
      dateFrom: body.dateFrom,
      dateTo: body.dateTo,
      changes: body.changes.map((c) => ({ field: c.field, oldValue: (cur as unknown as Record<string, unknown>)[c.field] ?? null, newValue: c.newValue })),
      reason: body.reason,
      source: "PLATFORM",
      rowVersion: 1,
    };
    store.exceptions.push(ex);
    const airline = airlineByCode(f.airlineCode)!;
    const typeChange = body.changes.find((c) => c.field === "aircraftTypeCodes");
    const results: CheckResult[] = [];
    const impacts: Impact[] = [];
    for (const x of affected) {
      // Aircraft type outside the contract: propose "not serviced" instead of changing it now (01 §6.3)
      if (typeChange && (typeChange.newValue as string[]).some((t) => !airline.fleet.includes(t))) {
        const p: ServiceStatusProposal = {
          proposalId: nextId(),
          flightId: x.flightId,
          date: x.date,
          detectedAt: nowIso(),
          trigger: { field: "aircraftTypeCodes", oldValue: x.aircraftTypeCodes, newValue: typeChange.newValue as string[], source: "PLATFORM" },
          contractCoversTypes: airline.fleet,
          proposed: "NOT_SERVICED",
          status: "PENDING",
          affectedAssignments: segmentsOfFlight(x.flightId)
            .flatMap((s) => activeAssignmentsOfSegment(s.segmentId))
            .map((a) => ({ assignmentId: a.assignmentId, staff: refOf(a.staffId) })),
        };
        store.proposals.set(p.proposalId, p);
      }
      const r = recheckFlight(x);
      results.push(r.checkResult);
      impacts.push(...r.impacts);
    }
    bump();
    return mockOk({
      exception: ex,
      affectedFlights: affected.map((x) => ({ flightId: x.flightId, date: x.date })),
      recheck: { checkResult: combine(results), impacts },
    });
  });
}

function thfCandidates(flightId: number): MockResponse {
  const f = getFlight(flightId);
  if (!f) return mockError(404, "NOT_FOUND", "Flight not found");
  const e = eff(f);
  if (e.phase === "INCOMING") return mockOk({ candidates: [] });
  const base = 8800 + (f.flightId % 1000) * 10;
  return mockOk({
    candidates: [
      { lineMaintenancesId: base + 1, thfNo: `${f.stationCode}-26-${String(base + 1).slice(-5)}`, registration: e.registration ?? null, createdAt: addMin(e.atd ?? e.etd, 5), thfState: "DONE", mappingStatus: "NONE", matchScore: 0.95 },
      { lineMaintenancesId: base + 2, thfNo: `${f.stationCode}-26-${String(base + 2).slice(-5)}`, registration: e.registration ?? null, createdAt: addMin(e.eta, -60 * 24), thfState: "DONE", mappingStatus: "NONE", matchScore: 0.55 },
      // Already mapped to another flight: attaching it answers 409 INVALID_STATE
      { lineMaintenancesId: base + 3, thfNo: `${f.stationCode}-26-${String(base + 3).slice(-5)}`, registration: e.registration ?? null, createdAt: addMin(e.eta, -30), thfState: "DONE", mappingStatus: "MAPPED", matchScore: 0.4 },
    ],
  });
}

function attachThf(flightId: number, body: AttachThfRequest): MockResponse {
  const f = getFlight(flightId);
  if (!f) return mockError(404, "NOT_FOUND", "Flight not found");
  if (!thfAllowed(f.stationCode)) return forbidden("attach a THF");
  if (body.rowVersion !== f.rowVersion) return mockError(409, "VERSION_CONFLICT", "Someone changed this flight", buildRow(f));
  const e = eff(f);
  if (e.phase === "INCOMING") return mockError(409, "INVALID_STATE", "The aircraft has not arrived", { reason: "NOT_ARRIVED" });
  if (e.thfAttached) return mockError(409, "INVALID_STATE", "A THF is attached already", { reason: "THF_ALREADY_ATTACHED" });
  if (!body.lineMaintenancesId && !body.thfNo?.trim())
    return mockError(400, "VALIDATION_FAILED", "Choose a THF or type its number", { fields: { thfNo: "REQUIRED" } });
  if (body.lineMaintenancesId && body.lineMaintenancesId % 10 === 3)
    return mockError(409, "INVALID_STATE", "This THF is mapped to another flight", { reason: "THF_ALREADY_MAPPED" });
  const id = body.lineMaintenancesId ?? 9900 + (f.flightId % 1000);
  f.thfManual = { lineMaintenancesId: id, thfNo: body.thfNo?.trim() || `${f.stationCode}-26-${String(id).slice(-5)}`, attachedAt: nowIso(), attachedBy: MOCK_ME.user.userId };
  f.thfDetached = false;
  f.rowVersion++;
  bump();
  return mockOk({ row: buildRow(f), rowVersion: f.rowVersion });
}

function detachThf(flightId: number, body: DetachThfRequest): MockResponse {
  const f = getFlight(flightId);
  if (!f) return mockError(404, "NOT_FOUND", "Flight not found");
  // Assumption in 01 §6.4: only the station manager may detach
  if (!hasRole(MOCK_ME, "STATION_MANAGER", f.stationCode)) return forbidden("detach a THF");
  if (body.rowVersion !== f.rowVersion) return mockError(409, "VERSION_CONFLICT", "Someone changed this flight", buildRow(f));
  if (!eff(f).thfAttached) return mockError(409, "INVALID_STATE", "No THF is attached", { reason: "NO_THF" });
  if (!body.reason?.code) return mockError(400, "VALIDATION_FAILED", "Reason is required", { fields: { reason: "REQUIRED" } });
  f.thfManual = null;
  f.thfDetached = true;
  f.rowVersion++;
  bump();
  return mockOk({ row: buildRow(f), rowVersion: f.rowVersion });
}

function confirmProposal(proposalId: number, body: ConfirmServiceProposalRequest): MockResponse {
  const p = store.proposals.get(proposalId);
  if (!p) return mockError(404, "NOT_FOUND", "Proposal not found");
  const f = getFlight(p.flightId)!;
  if (!proposalAllowed(f.stationCode)) return forbidden("confirm not serviced");
  if (p.status !== "PENDING") return mockError(409, "INVALID_STATE", "The proposal is closed", { reason: `PROPOSAL_${p.status}` });
  p.status = "CONFIRMED";
  store.exceptions.push({
    id: nextId(),
    stationCode: f.stationCode,
    seriesKey: { airlineCode: f.airlineCode, arrivalFlightNo: f.arrivalFlightNo, departureFlightNo: f.departureFlightNo },
    dateFrom: p.date,
    dateTo: p.date,
    changes: [{ field: "serviceStatus", oldValue: eff(f).serviceStatus, newValue: "NOT_SERVICED" }],
    reason: body.reason,
    source: "PLATFORM",
    rowVersion: 1,
  });
  const { released, change } = releaseFlight(f, "NOT_SERVICED_RELEASE", body.reason);
  f.rowVersion++;
  bump();
  return mockOk({
    row: buildRow(f),
    change,
    releasedStaff: released.map((a) => ({ staffId: a.staffId, suggestion: suggestionFor(staffById(a.staffId)!, f.flightId) })),
  });
}

function rejectProposal(proposalId: number, body: RejectServiceProposalRequest): MockResponse {
  const p = store.proposals.get(proposalId);
  if (!p) return mockError(404, "NOT_FOUND", "Proposal not found");
  const f = getFlight(p.flightId)!;
  if (!proposalAllowed(f.stationCode)) return forbidden("reject this proposal");
  if (p.status !== "PENDING") return mockError(409, "INVALID_STATE", "The proposal is closed", { reason: `PROPOSAL_${p.status}` });
  if (!body.reason?.code) return mockError(400, "VALIDATION_FAILED", "Reason is required", { fields: { reason: "REQUIRED" } });
  p.status = "REJECTED";
  bump();
  return mockOk({ row: buildRow(f), proposal: p });
}

function applyProposal(proposalId: number, body: ApplySolverProposalRequest): MockResponse {
  const entry = store.solver.get(proposalId);
  if (!entry) return mockError(404, "NOT_FOUND", "Proposal not found");
  const f = getFlight(entry.proposal.forFlightId)!;
  if (!assignAllowed(f.stationCode)) return forbidden("assign people");
  if (nowMs() - entry.createdAt > PROPOSAL_TTL_MS) return mockError(410, "SUGGESTION_EXPIRED", "The proposal expired", null);
  if (body.proposalToken !== entry.proposal.proposalToken || entry.version !== store.version)
    return mockError(409, "VERSION_CONFLICT", "Assignments changed since the proposal was made", { proposals: makeSolverProposals(f, {}) });
  const checks = entry.proposal.operations.map((op) => {
    const seg = store.segments.get(op.segmentId)!;
    return checkStaff(staffById(op.staffId!)!, seg, getFlight(op.flightId)!, op.role).result;
  });
  const all = combine(checks);
  if (body.dryRun) return mockOk({ changes: [], rows: [buildRow(f)], checkResult: all });
  const blocked = ruleGate(all, body.overrideReasons);
  if (blocked) return blocked;
  const changes = entry.proposal.operations.map((op, i) => {
    const seg = store.segments.get(op.segmentId)!;
    const a = makeAssignment(seg, op.staffId!, op.role, f.date === todayAt(f.stationCode) ? "ACTUAL" : "CONFIRMED", nextId(), checks[i]);
    addAssignmentToStore(a);
    return newChange("ASSIGN", f.stationCode, [a], [{ staffId: a.staffId, role: "ASSIGNED" }], checks[i], body.reason);
  });
  store.solver.delete(proposalId);
  bump();
  return mockOk({ changes, rows: [...new Set(entry.proposal.operations.map((o) => o.flightId))].map((id) => buildRow(getFlight(id)!)), checkResult: all });
}

// ════════════════════════════════════════════════════════════
// Assign confirmations (#33–#35)
// ════════════════════════════════════════════════════════════

const PATTERN = ["D", "D", "N", "N"] as const;

function blockOf(stationCode: string, teamNo: number, start: string): AssignConfirmationBlock {
  const blockId = blockIdOf(stationCode, teamNo, start);
  const today = todayAt(stationCode);
  const confirmed = store.confirmedBlocks.get(blockId);
  // TODO(roster): briefing time per station / shift is not defined; mock = 15 min before the first D shift
  const dueAt = addMin(shiftWindow(stationCode, start, "D").start, -15);
  const lead = staffOf(stationCode).find((s) => s.teamNo === teamNo && s.licenseCategories.includes("B1"));
  let status: AssignConfirmationBlock["status"];
  if (confirmed) status = confirmed.dates ? "PARTIAL" : "CONFIRMED";
  else if (start > addDays(today, 1)) status = "NOT_DUE";
  else status = nowMs() > ms(dueAt) ? "OVERDUE" : "PENDING";
  return {
    blockId,
    teamId: (stationByCode(stationCode) ? (MOCK_STATIONS.findIndex((s) => s.code === stationCode) + 1) * 10 : 0) + teamNo + 1,
    teamName: TEAM_NAMES[teamNo],
    dateFrom: start,
    dateTo: addDays(start, 3),
    pattern: [...PATTERN],
    status,
    dueAt,
    openIssues: status === "CONFIRMED" ? 0 : confirmationDetail(stationCode, teamNo, start, true).issues.length,
    confirmedAt: confirmed?.at ?? null,
    confirmedBy: confirmed && lead ? staffRef(lead) : null,
  };
}

function confirmationBlocks(stationCode: string, teamId?: number): AssignConfirmationBlock[] {
  if (!STATION_PROFILES[stationCode]) return [];
  const today = todayAt(stationCode);
  ensureDay(stationCode, today);
  return [0, 1, 2, 3]
    .map((t) => blockOf(stationCode, t, blockStart(t, today)))
    .filter((b) => !teamId || b.teamId === teamId)
    .sort((a, b) => a.dateFrom.localeCompare(b.dateFrom));
}

function confirmationDetail(stationCode: string, teamNo: number, start: string, issuesOnly = false): AssignConfirmationDetail {
  const team = staffOf(stationCode).filter((s) => s.teamNo === teamNo);
  const teamIds = new Set(team.map((s) => s.staffId));
  const confirmed = store.confirmedBlocks.get(blockIdOf(stationCode, teamNo, start));
  const acks = pendingAck();
  const issues: ConfirmIssue[] = [];
  const perPerson = new Map<number, Record<string, number>>();
  const days: ConfirmDay[] = PATTERN.map((code, i) => {
    const date = addDays(start, i);
    const win = shiftWindow(stationCode, date, code);
    const flights = [...flightsOfDay(stationCode, addDays(date, -1)), ...flightsOfDay(stationCode, date), ...flightsOfDay(stationCode, addDays(date, 1))];
    const rows: ConfirmDayRow[] = [];
    for (const f of flights) {
      const segs = segmentsOfFlight(f.flightId).filter((s) => ms(s.startAt) >= ms(win.start) && ms(s.startAt) < ms(win.end));
      if (!segs.length) continue;
      const e = eff(f);
      if (!serviced(e)) continue;
      const row = issuesOnly ? null : buildRow(f, date, acks);
      const staffing = staffingOf(e);
      const slots = segs.flatMap((seg) => {
        const as = activeAssignmentsOfSegment(seg.segmentId);
        const st = segmentState(seg).coverage;
        const open: ConfirmDayRow["slots"] = [];
        for (let k = st.b1; k < seg.requirement.b1; k++) open.push({ role: "B1", assignmentId: null, staff: null, forecastStaff: null, changedFromForecast: false });
        for (let k = st.b2; k < seg.requirement.b2; k++) open.push({ role: "B2", assignmentId: null, staff: null, forecastStaff: null, changedFromForecast: false });
        for (let k = st.mech + st.csAsMech; k < seg.requirement.mech; k++) open.push({ role: "MECH", assignmentId: null, staff: null, forecastStaff: null, changedFromForecast: false });
        return [
          ...as.map((a) => {
            if (teamIds.has(a.staffId)) {
              const m = perPerson.get(a.staffId) ?? {};
              m[date] = (m[date] ?? 0) + 1;
              perPerson.set(a.staffId, m);
            }
            return {
              role: a.role,
              assignmentId: a.assignmentId,
              staff: refOf(a.staffId),
              forecastStaff: a.forecastStaffId ? refOf(a.forecastStaffId) : null,
              changedFromForecast: !!a.forecastStaffId && a.forecastStaffId !== a.staffId,
            };
          }),
          ...open,
        ];
      });
      const warn = segs.some((s) => activeAssignmentsOfSegment(s.segmentId).some((a) => a.checkResult.outcome !== "PASS"));
      const changed = slots.some((s) => s.changedFromForecast);
      const short = isShort(staffing);
      if (short) {
        const role: ShortRole = shortCs(staffing) ? "CS" : "MECH";
        issues.push({ issueId: `short:${f.flightId}:${role}`, date, type: "SHORT_FLIGHT", params: { flightId: f.flightId, label: labelOf(f), role }, suggestion: { kind: "SOLVER" } });
      } else if (warn) {
        issues.push({ issueId: `warn:${f.flightId}`, date, type: "RULE_WARN", params: { flightId: f.flightId, label: labelOf(f) }, suggestion: null });
      }
      if (row)
        rows.push({
          row,
          slots,
          statusCode: short ? "SHORT" : warn ? "WARN" : changed ? "ADJUSTED" : e.delayMin >= 15 ? "TIME_CHANGED" : "READY",
          params: e.delayMin >= 15 ? { oldSta: e.sta, newSta: e.eta, etdDelayMin: Math.round((ms(e.etd) - ms(e.std)) / 60000) } : {},
          ojtFollowing: team.filter((o) => o.isOjt && slots.some((s) => s.staff?.staffId === o.mentorId)).map(staffRef),
        });
    }
    rows.sort((a, b) => a.row.flight.sta.localeCompare(b.row.flight.sta));
    const dayIssues = issues.filter((x) => x.date === date).length;
    const dayConfirmed = !!confirmed && (!confirmed.dates || confirmed.dates.includes(date));
    return {
      date,
      shiftCode: code,
      shiftStart: SHIFT_TIMES[code].start,
      shiftEnd: SHIFT_TIMES[code].end,
      flights: rows.length,
      assignedFlights: rows.filter((r) => r.slots.some((s) => s.staff)).length,
      issues: dayIssues,
      changedFromForecast: rows.filter((r) => r.slots.some((s) => s.changedFromForecast)).length,
      dayStatus: dayConfirmed ? "CONFIRMED" : dayIssues ? "ISSUES" : "READY",
      rows,
    };
  });
  const lead = team.find((s) => s.licenseCategories.includes("B1"));
  const blockId = blockIdOf(stationCode, teamNo, start);
  return {
    block: issuesOnly ? ({ blockId } as AssignConfirmationBlock) : blockOf(stationCode, teamNo, start),
    shiftLead: lead ? staffRef(lead) : null,
    days,
    issues,
    perPersonCounts: team.map((s) => ({
      staff: staffRef(s),
      noteCodes: [...(lead?.staffId === s.staffId ? ["SHIFT_LEAD"] : []), ...(s.isOjt ? ["OJT"] : []), ...(s.shiftRestriction ? [s.shiftRestriction] : [])],
      byDate: perPerson.get(s.staffId) ?? {},
    })),
  };
}

function confirmBlock(blockId: number, body: ConfirmBlockRequest): MockResponse {
  const d = decodeBlockId(blockId);
  if (!d || !STATION_PROFILES[d.stationCode]) return mockError(404, "NOT_FOUND", "Block not found");
  if (!confirmAllowed(d.stationCode)) return forbidden("confirm assignments");
  const block = blockOf(d.stationCode, d.teamNo, d.start);
  if (block.status === "CONFIRMED") return mockError(409, "INVALID_STATE", "Already confirmed", { reason: "ALREADY_CONFIRMED" });
  if (block.status === "NOT_DUE") return mockError(409, "INVALID_STATE", "Not due yet", { reason: "NOT_DUE" });
  if (body.scope === "DAY" && (!body.date || body.date < block.dateFrom || body.date > block.dateTo))
    return mockError(400, "VALIDATION_FAILED", "Date is outside the block", { fields: { date: "OUT_OF_BLOCK" } });
  const detail = confirmationDetail(d.stationCode, d.teamNo, d.start);
  const dates = body.scope === "DAY" ? [body.date!] : detail.days.map((x) => x.date);
  const shortIssues = detail.issues.filter((i) => i.type === "SHORT_FLIGHT" && dates.includes(i.date));
  // Assumption (01 §7.9): unresolved short flights may be confirmed with a reason
  const check = resultOf(
    shortIssues.length
      ? [{ gate: 8, ruleCode: "UNRESOLVED_SHORT_FLIGHT", severity: "WARN", params: { count: shortIssues.length }, canOverrideWithReason: true }]
      : [],
  );
  const blocked = ruleGate(check, body.overrideReasons);
  if (blocked) return blocked;
  const team = new Set(staffOf(d.stationCode).filter((s) => s.teamNo === d.teamNo).map((s) => s.staffId));
  let count = 0;
  const touched: MockAssignment[] = [];
  for (const day of detail.days.filter((x) => dates.includes(x.date)))
    for (const r of day.rows)
      for (const s of r.slots) {
        const a = s.assignmentId ? store.assignments.get(s.assignmentId) : undefined;
        if (a && a.active && team.has(a.staffId) && a.level === "FORECAST") {
          a.level = "CONFIRMED";
          a.rowVersion++;
          count++;
          touched.push(a);
        }
      }
  const prev = store.confirmedBlocks.get(blockId);
  const allDates = body.scope === "DAY" ? [...new Set([...(prev?.dates ?? []), ...dates])] : null;
  store.confirmedBlocks.set(blockId, {
    at: nowIso(),
    by: MOCK_ME.user.userId,
    dates: allDates && allDates.length < 4 ? allDates : null,
  });
  const change = newChange(
    "CONFIRM_BLOCK",
    d.stationCode,
    touched,
    [...team].map((staffId) => ({ staffId, role: "INFORMED" as const })),
    check,
    undefined,
    body.note,
  );
  bump();
  return mockOk({ block: blockOf(d.stationCode, d.teamNo, d.start), confirmedAssignments: count, change });
}

// ════════════════════════════════════════════════════════════
// Routes
// ════════════════════════════════════════════════════════════

const num = (v: string) => Number(v);

mockRoute("GET", "/roster/ops/today", ({ query }) => {
  const code = query.stationCode;
  if (!code || !stationByCode(code)) return mockError(404, "NOT_FOUND", "Station not found");
  if (!canDo(MOCK_ME, "ROSTER_VIEW", code)) return forbidden("view this station");
  return mockOk(todayDashboard(code, query.date || todayAt(code)));
});

mockRoute("GET", "/roster/ops/today/actions", ({ query }) => {
  const code = query.stationCode;
  if (!code || !stationByCode(code)) return mockError(404, "NOT_FOUND", "Station not found");
  return mockOk({ items: STATION_PROFILES[code] ? todayActions(code) : [] });
});

mockRoute("GET", "/roster/ops/all-stations", ({ query }) => mockOk(allStations(query.date || undefined)));

mockRoute("GET", "/roster/ops/changes", ({ query }) => {
  const current = dataVersion(query.scope ?? "TODAY", query.scope === "ALL_STATIONS" ? undefined : query.stationCode);
  return mockOk({ changed: query.since !== current, dataVersion: current, changedFlightIds: [] });
});

mockRoute("POST", "/roster/flights/search", ({ body }) => {
  const req = body as FlightSearchRequest;
  if (unknownStations(req.filter).length) return forbidden("view these stations");
  const filter = normalize(req.filter);
  if (datesBetween(filter.dateFrom, filter.dateTo).length > 31)
    return mockError(400, "VALIDATION_FAILED", "The date range is longer than 31 days", { fields: { dateTo: "RANGE_TOO_LONG" } });
  const all = baseRows(filter);
  const rows = all.filter((r) => matches(r, filter));
  const sort = req.sort?.[0] ?? { field: "sta", dir: "asc" };
  const get = (r: FlightRow) =>
    sort.field === "stationCode" ? r.flight.stationCode : sort.field === "airlineCode" ? r.flight.airlineCode : ((r.flight as unknown as Record<string, string | undefined>)[sort.field] ?? r.flight.sta);
  rows.sort((a, b) => (sort.dir === "desc" ? -1 : 1) * get(a).localeCompare(get(b)));
  const page = req.page ?? 1;
  const perPage = Math.min(req.perPage ?? 100, 500);
  const pageRows = rows.slice((page - 1) * perPage, page * perPage);
  const tz = tzOfFilter(filter);
  const keyOf = (r: FlightRow) =>
    req.groupBy === "STATION" ? r.flight.stationCode : req.groupBy === "TIME" ? `${toStationDate(r.flight.sta, tzOf(r.flight.stationCode) ?? tz)}` : "ALL";
  const groups = new Map<string, FlightRow[]>();
  pageRows.forEach((r) => groups.set(keyOf(r), [...(groups.get(keyOf(r)) ?? []), r]));
  return mockOk(
    {
      groups: [...groups.entries()].map(([key, list]) => ({
        key,
        count: rows.filter((r) => keyOf(r) === key).length,
        short: { cs: list.filter((r) => shortCs(r.staffing)).length, mech: list.filter((r) => shortMech(r.staffing)).length },
        rows: list,
      })),
      facets: facetsOf(all, filter),
    },
    { page, perPage, total: rows.length },
  );
});

mockRoute("POST", "/roster/flights/day-view", ({ body }) => {
  if (unknownStations(body?.filter).length) return forbidden("view these stations");
  return mockOk(dayView(normalize(body?.filter)));
});

mockRoute("POST", "/roster/flights/week-view", ({ body }) => {
  if (unknownStations(body?.filter).length) return forbidden("view these stations");
  return mockOk(weekView(body as WeekViewRequest));
});

mockRoute("POST", "/roster/flights/realtime-board", ({ body }) => {
  if (unknownStations(body?.filter).length) return forbidden("view these stations");
  return mockOk(realtimeBoard(body as RealtimeBoardRequest));
});

mockRoute("POST", "/roster/flights/station-summary", ({ body }) => mockOk(stationSummary(normalize(body?.filter))));

mockRoute("POST", "/roster/flights/people-view", ({ body }) => {
  const req = { stationCodes: [], aircraftTypeCodes: [], aircraftFamilyCodes: [], positions: [], restrictAssignmentsToFilter: true, ...body } as PeopleViewRequest;
  if (req.stationCodes.some((c) => !stationByCode(c))) return forbidden("view these stations");
  return mockOk(peopleView(req));
});

mockRoute("POST", "/roster/flights/facets", ({ body }) => {
  const filter = normalize(body?.filter);
  const all = baseRows(filter);
  return mockOk({ ...facetsOf(all, filter), matchingFlights: all.filter((r) => !r.flags.carriedOver && matches(r, filter)).length });
});

mockRoute("POST", "/roster/flights/export", ({ body }) => {
  const req = body as FlightExportRequest;
  return mockOk({ fileUrl: `/mock-files/flights-${req.view.toLowerCase()}-${normalize(req.filter).dateFrom}.xlsx`, expiresAt: iso(nowMs() + 3600000) });
});

mockRoute("POST", "/roster/flights/week-summary", ({ body }) => {
  const req = body as WeekSummaryRequest;
  if (!stationByCode(req.stationCode)) return mockError(404, "NOT_FOUND", "Station not found");
  return mockOk(weekSummary(req));
});

mockRoute("POST", "/roster/flights/week-summary/share-links", ({ body }) => {
  const req = body as ShareLinkRequest;
  const token = `share-${req.stationCode.toLowerCase()}-${req.dateFrom}-${nextId() % 100000}`;
  return mockOk({ token, url: `/roster/share/${token}`, expiresAt: iso(nowMs() + (req.expiresInDays ?? 7) * 86400000) });
});

mockRoute("GET", "/roster/flights/:flightId", ({ params }) => {
  const f = getFlight(num(params.flightId));
  return f ? mockOk(flightDetail(f)) : mockError(404, "NOT_FOUND", "Flight not found");
});

mockRoute("PUT", "/roster/flights/:flightId/ops", ({ params, body }) => updateOps(num(params.flightId), body as OpsUpdateRequest));

mockRoute("POST", "/roster/flight-day-exceptions", ({ body }) => createDayException(body as DayExceptionRequest));

mockRoute("DELETE", "/roster/flight-day-exceptions/:id", ({ params, body }) => {
  const i = store.exceptions.findIndex((e) => e.id === num(params.id));
  if (i < 0) return mockError(404, "NOT_FOUND", "Exception not found");
  if (!opsAllowed(store.exceptions[i].stationCode)) return forbidden("change flights");
  if (!body?.reason?.code) return mockError(400, "VALIDATION_FAILED", "Reason is required", { fields: { reason: "REQUIRED" } });
  store.exceptions.splice(i, 1);
  bump();
  return mockOk({ id: num(params.id) });
});

mockRoute("GET", "/roster/flights/:flightId/thf-candidates", ({ params }) => thfCandidates(num(params.flightId)));
mockRoute("POST", "/roster/flights/:flightId/attach-thf", ({ params, body }) => attachThf(num(params.flightId), body as AttachThfRequest));
mockRoute("POST", "/roster/flights/:flightId/detach-thf", ({ params, body }) => detachThf(num(params.flightId), body as DetachThfRequest));

mockRoute("POST", "/roster/service-status-proposals/:proposalId/confirm", ({ params, body }) =>
  confirmProposal(num(params.proposalId), body as ConfirmServiceProposalRequest),
);
mockRoute("POST", "/roster/service-status-proposals/:proposalId/reject", ({ params, body }) =>
  rejectProposal(num(params.proposalId), body as RejectServiceProposalRequest),
);

mockRoute("POST", "/roster/flights", ({ body }) => {
  const req = body as CreateAdHocFlightRequest;
  if (!req?.stationCode || !STATION_PROFILES[req.stationCode]) return mockError(400, "VALIDATION_FAILED", "Unknown station", { fields: { stationCode: "INVALID" } });
  if (!canDo(MOCK_ME, "FLIGHT_ADD_PLANNING", req.stationCode) && !assignAllowed(req.stationCode)) return forbidden("add flights");
  if (!req.sta || !req.std || ms(req.std) <= ms(req.sta)) return mockError(400, "VALIDATION_FAILED", "STD must be after STA", { fields: { std: "BEFORE_STA" } });
  if (!req.airlineCode || !req.arrivalFlightNo) return mockError(400, "VALIDATION_FAILED", "Airline and flight number are required", { fields: { arrivalFlightNo: "REQUIRED" } });
  const date = toStationDate(req.sta, tzOf(req.stationCode));
  ensureDay(req.stationCode, date);
  const list = store.flightsByDay.get(`${req.stationCode}|${date}`) ?? [];
  const idx = 900 + list.filter((id) => id % 1000 >= 900).length;
  const flightId = Math.floor(list[0] ? list[0] / 1000 : 0) * 1000 + idx || nextId();
  const f: MockFlight = {
    flightId,
    stationCode: req.stationCode,
    date,
    idx,
    airlineCode: req.airlineCode,
    arrivalFlightNo: req.arrivalFlightNo,
    departureFlightNo: req.departureFlightNo || req.arrivalFlightNo,
    aircraftTypeCodes: req.aircraftTypeCodes ?? [],
    engineCode: req.engineCode,
    registration: req.registration,
    sta: req.sta,
    std: req.std,
    arrDelayMin: 0,
    depDelayMin: 0,
    thfLagMin: 30,
    airlineStatus: airlineByCode(req.airlineCode)?.status ?? "CURRENT",
    serviceStatus: "AD_HOC",
    workType: req.workType ?? "FULL_CRS",
    isOvernight: toStationDate(req.std, tzOf(req.stationCode)) > date,
    stand: req.stand,
    aog: false,
    opsOverride: null,
    thfManual: null,
    thfDetached: false,
    rowVersion: 1,
    source: "PLATFORM",
    syncedAt: nowIso(),
  };
  store.flights.set(flightId, f);
  list.push(flightId);
  store.flightsByDay.set(`${req.stationCode}|${date}`, list);
  const wide = typeByCode(f.aircraftTypeCodes[0] ?? "")?.wide;
  const seg: MockSegment = {
    segmentId: flightId * 10,
    flightId,
    kind: "FULL",
    startAt: addMin(req.sta, -10),
    endAt: addMin(req.std, 10),
    requirement: wide ? { b1: 1, b2: 1, mech: 2 } : { b1: 1, b2: 0, mech: 1 },
  };
  store.segments.set(seg.segmentId, seg);
  store.segmentsByFlight.set(flightId, [seg.segmentId]);
  bump();
  return mockOk(buildRow(f));
});

mockRoute("POST", "/roster/segments/:segmentId/candidates", ({ params, body }) =>
  candidates(num(params.segmentId), { includeIneligible: true, ...(body as CandidatesRequest) }),
);
mockRoute("POST", "/roster/segments/:segmentId/urgent-candidates", ({ params, body }) =>
  urgentCandidates(num(params.segmentId), body as UrgentCandidatesRequest),
);

mockRoute("POST", "/roster/flights/:flightId/solver-proposals", ({ params, body }) => {
  const f = getFlight(num(params.flightId));
  if (!f) return mockError(404, "NOT_FOUND", "Flight not found");
  if (!assignAllowed(f.stationCode)) return forbidden("assign people");
  return mockOk({ proposals: makeSolverProposals(f, (body ?? {}) as SolverProposalsRequest) });
});
mockRoute("POST", "/roster/solver-proposals/:proposalId/apply", ({ params, body }) =>
  applyProposal(num(params.proposalId), body as ApplySolverProposalRequest),
);

mockRoute("POST", "/roster/assignments", ({ body }) => addAssignment(body as AddAssignmentRequest));
mockRoute("POST", "/roster/assignments/swap", ({ body }) => swap(body as SwapRequest));
mockRoute("POST", "/roster/assignments/:assignmentId/reassign", ({ params, body }) => reassign(num(params.assignmentId), body as ReassignRequest));
mockRoute("POST", "/roster/assignments/:assignmentId/remove", ({ params, body }) =>
  removeAssignment(num(params.assignmentId), body as RemoveAssignmentRequest),
);

mockRoute("POST", "/roster/assignments/forecast/runs", ({ body }) => {
  if (!hasRole(MOCK_ME, "PLANNER", body?.stationCode)) return forbidden("run the forecast");
  const runId = nextId();
  store.forecastRuns.set(runId, {
    run: { runId, status: "QUEUED", createdAssignments: null, unfilledSegments: null, finishedAt: null },
    createdAt: nowMs(),
    stationCode: body?.stationCode,
  });
  return mockOk({ runId, status: "QUEUED" });
});

mockRoute("GET", "/roster/assignments/forecast/runs/:runId", ({ params }) => {
  const entry = store.forecastRuns.get(num(params.runId));
  if (!entry) return mockError(404, "NOT_FOUND", "Run not found");
  const age = nowMs() - entry.createdAt;
  const status = age < 1500 ? "QUEUED" : age < 4000 ? "RUNNING" : "DONE";
  entry.run = {
    ...entry.run,
    status,
    createdAssignments: status === "DONE" ? 412 : null,
    unfilledSegments: status === "DONE" ? 9 : null,
    finishedAt: status === "DONE" ? iso(entry.createdAt + 4000) : null,
  };
  return mockOk(entry.run);
});

mockRoute("GET", "/roster/assign-confirmations", ({ query }) => {
  if (!query.stationCode || !stationByCode(query.stationCode)) return mockError(404, "NOT_FOUND", "Station not found");
  return mockOk({ blocks: confirmationBlocks(query.stationCode, query.teamId ? num(query.teamId) : undefined) });
});

mockRoute("GET", "/roster/assign-confirmations/:blockId", ({ params }) => {
  const d = decodeBlockId(num(params.blockId));
  if (!d || !STATION_PROFILES[d.stationCode]) return mockError(404, "NOT_FOUND", "Block not found");
  return mockOk(confirmationDetail(d.stationCode, d.teamNo, d.start));
});

mockRoute("POST", "/roster/assign-confirmations/:blockId/confirm", ({ params, body }) => confirmBlock(num(params.blockId), body as ConfirmBlockRequest));

mockRoute("POST", "/roster/assignment-changes/search", ({ body }) => {
  const req = body as { stationCode: string; date?: string; onlyUnacknowledged?: boolean; onlyOverdue?: boolean; page?: number; perPage?: number };
  if (req.stationCode && STATION_PROFILES[req.stationCode]) ensureDay(req.stationCode, todayAt(req.stationCode));
  const now = nowMs();
  const list = store.changes
    .filter((c) => !req.stationCode || c.stationCode === req.stationCode)
    .filter((c) => !req.date || toStationDate(c.createdAt, tzOf(c.stationCode)) === req.date)
    .map((c) => ({ ...c, recipients: c.recipients.map((r) => ({ ...r, overdue: !r.acknowledgedAt && !!r.ackDueAt && ms(r.ackDueAt) < now })) }))
    .filter((c) => !req.onlyUnacknowledged || c.recipients.some((r) => !r.acknowledgedAt && r.role !== "INFORMED"))
    .filter((c) => !req.onlyOverdue || c.recipients.some((r) => r.overdue))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const page = req.page ?? 1;
  const perPage = req.perPage ?? 50;
  return mockOk(list.slice((page - 1) * perPage, page * perPage), { page, perPage, total: list.length });
});

mockRoute("POST", "/roster/assignment-changes/:changeId/mark-notified", ({ params, body }) => {
  const req = body as MarkNotifiedRequest;
  const ch = store.changes.find((c) => c.changeId === num(params.changeId));
  if (!ch) return mockError(404, "NOT_FOUND", "Change not found");
  if (!notifyAllowed(ch.stationCode)) return forbidden("record notifications");
  const r = ch.recipients.find((x) => x.staffId === req.staffId);
  if (!r) return mockError(400, "VALIDATION_FAILED", "Not a recipient of this change", { fields: { staffId: "NOT_RECIPIENT" } });
  r.manualNotifiedAt = nowIso();
  r.manualChannel = req.channel;
  bump();
  return mockOk(ch);
});

mockRoute("POST", "/roster/assignment-changes/:changeId/acknowledge", ({ params, body }) => {
  const req = body as AcknowledgeRequest;
  const ch = store.changes.find((c) => c.changeId === num(params.changeId));
  if (!ch) return mockError(404, "NOT_FOUND", "Change not found");
  // Only the person told can acknowledge (server checks it is the current user)
  const r = ch.recipients.find((x) => x.staffId === req.staffId);
  if (!r || req.staffId !== MOCK_ME.user.staffId) return mockError(403, "FORBIDDEN", "Only the person told can acknowledge");
  r.acknowledgedAt = r.acknowledgedAt ?? nowIso();
  ch.assignmentIds.forEach((id) => {
    const a = store.assignments.get(id);
    if (a && a.staffId === r.staffId) a.acknowledgedAt = r.acknowledgedAt;
  });
  bump();
  return mockOk({ acknowledgedAt: r.acknowledgedAt });
});

mockRoute("GET", "/roster/saved-views", ({ query }) => 
  // The Work Schedule uses the same endpoint with ?screen= (api-spec/02 §5.5)
  mockOk(query.screen ? scheduleViews.filter((v) => v.screen === query.screen) : store.savedViews.filter((v) => !query.scope || v.scope === query.scope)),
);

const scheduleViews: { viewId: number; screen: string; name: string; isDefault: boolean }[] = [];

mockRoute("PUT", "/roster/saved-views/:viewId", ({ params, body }) => {
  const view = scheduleViews.find((v) => v.viewId === num(params.viewId));
  if (!view) return mockError(404, "NOT_FOUND", "View not found");
  if (body.isDefault) scheduleViews.forEach((v) => (v.isDefault = false));
  return mockOk(Object.assign(view, body));
});

mockRoute("POST", "/roster/saved-views", ({ body }) => {
  if (body?.screen) {
    if (!body.name?.trim()) return mockError(400, "VALIDATION_FAILED", "Name is required", { fields: { name: "REQUIRED" } });
    if (body.isDefault) scheduleViews.forEach((v) => (v.isDefault = false));
    const view = { ...body, viewId: nextId() % 1_000_000 };
    scheduleViews.push(view);
    return mockOk(view);
  }
  const req = body as SavedViewInput;
  if (!req?.name?.trim()) return mockError(400, "VALIDATION_FAILED", "Name is required", { fields: { name: "REQUIRED" } });
  // Saved views never keep fixed dates
  const { dateFrom: _f, dateTo: _t, ...filter } = req.filter ?? {};
  if (req.isDefault) store.savedViews.forEach((v) => v.scope === req.scope && (v.isDefault = false));
  const existing = req.viewId ? store.savedViews.find((v) => v.viewId === req.viewId) : undefined;
  if (existing) {
    Object.assign(existing, { ...req, filter });
    return mockOk(existing);
  }
  const view = { ...req, filter, viewId: nextId() % 1_000_000, searchAlias: req.searchAlias ?? null };
  store.savedViews.push(view);
  return mockOk(view);
});

mockRoute("DELETE", "/roster/saved-views/:viewId", ({ params }) => {
  const s = scheduleViews.findIndex((v) => v.viewId === num(params.viewId));
  if (s >= 0) {
    scheduleViews.splice(s, 1);
    return mockOk({ viewId: num(params.viewId) });
  }
  const i = store.savedViews.findIndex((v) => v.viewId === num(params.viewId));
  if (i < 0) return mockError(404, "NOT_FOUND", "View not found");
  store.savedViews.splice(i, 1);
  return mockOk({ viewId: num(params.viewId) });
});

/** For tests and the report: the people that trigger each mock rule */
export const mockTriggers = (stationCode = "BKK") =>
  staffOf(stationCode)
    .filter((s) => s.trigger)
    .map((s) => ({ staffId: s.staffId, shortName: s.shortName, team: TEAM_NAMES[s.teamNo], trigger: s.trigger! }));

export const __test = { eff, buildRow, checkStaff, segmentState, confirmationBlocks, todayDashboard };
