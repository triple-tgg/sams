// Mock: data sync, notifications and glossary (S-73–S-84)
import { mockError, mockOk, mockRoute } from "../common/mockServer";
import { stationLocalToUtc } from "@/lib/roster/time";
import { MOCK_ME, STATION_PROFILES, addDays, nowIso, nowMs, staffOf, todayAt, tzOf } from "../flight-roster/mockData";
import { conflict, invalidState, nextId, notFound } from "./mockRules";
import type * as T from "./types";

// ── Data sync ──────────────────────────────────────────────

const today = todayAt("BKK");
const bkk = (days: number, hhmm: string) => stationLocalToUtc(addDays(today, days), hhmm, "Asia/Bangkok");
const person = staffOf("BKK")[6];
const issue = (id: number, source: T.DataIssue["source"], ownerTeam: string, issueCode: string, detail: T.DataIssue["detail"], impact: T.DataIssue["impact"], extra: Partial<T.DataIssue> = {}): T.IssueDetail => ({ id, source, ownerTeam, issueCode, detail, impact, affectsCurrentWeek: true, detectedAt: bkk(-1, "06:05"), status: "OPEN", notifiedAt: null, notifyCount: 0, fixedAtSourceAt: null, links: [], history: [{ at: bkk(-1, "06:05"), action: "DETECTED", by: null }], ...extra });
const staffLink = [{ kind: "STAFF" as const, href: `/roster/staff/${person.staffId}` }];
const flightLink = [{ kind: "FLIGHTS" as const, href: "/roster/flights?station=BKK" }];
const notified = { status: "NOTIFIED" as const, notifiedAt: bkk(-3, "09:00"), notifyCount: 1 };
const issues: T.IssueDetail[] = [
  issue(301, "QA", "QA", "CUSTOMER_AUTH_WITHOUT_TYPE_RATING", { name: person.shortName, airline: "XRV", type: "A320" }, { code: "NOT_COUNTED_AS_CS", params: { airline: "XRV", count: 2 } }, { links: staffLink }),
  issue(302, "AOG", "FLIGHT_FEED", "FLIGHT_WITHOUT_AIRCRAFT_TYPE", { count: 40 }, { code: "NOT_AUTO_ASSIGNED", params: { count: 40 } }, { ...notified, links: flightLink }),
  issue(303, "AOG", "FLIGHT_FEED", "FLIGHT_CODE_AIRLINE_MISMATCH", { flight: "XK140 / XK141", airline: "XCL" }, { code: "WRONG_MANNING", params: {} }, { links: flightLink }),
  issue(304, "QA", "QA", "DUPLICATE_STAFF", { name: person.shortName }, { code: "COUNTED_TWICE", params: { count: 1 } }, { ...notified, affectsCurrentWeek: false, links: staffLink }),
  issue(305, "HUMAN_OS", "HR", "STAFF_WITHOUT_STATION", { count: 4 }, { code: "CANNOT_ROSTER", params: {} }, { ...notified, affectsCurrentWeek: false }),
  issue(306, "HUMAN_OS", "HR", "STAFF_WITHOUT_NAME", { count: 2 }, { code: "SHOWN_AS_ID", params: {} }, { affectsCurrentWeek: false }),
  issue(307, "HUMAN_OS", "HR", "ROSTER_MISMATCH_HUMAN_OS", { count: 1 }, { code: "HOURS_DIFFER", params: {} }, { ...notified, fixedAtSourceAt: bkk(0, "02:00") }),
  issue(308, "TRAINING", "TRAINING", "TRAINING_WITHOUT_EXPIRY", { count: 3 }, { code: "EXPIRY_UNKNOWN", params: {} }, { affectsCurrentWeek: false }),
];
let lastCheck = 0;
const open = (s: string) => issues.filter((i) => i.source === s && i.status !== "RESOLVED").length;
mockRoute("GET", "/roster/data-sources", () => {
  const list: T.SourceStatus[] = [
    { source: "AOG", feedName: "FLIGHT_SCHEDULE", direction: "INBOUND", lastInboundAt: bkk(0, "00:05"), lastOutbound: null, status: "STALE", staleSubFeeds: [{ feed: "XKD", lastAt: bkk(-2, "10:30") }], openIssues: open("AOG"), impact: { code: "FLIGHTS_AFFECTED", params: { count: 41 } } },
    { source: "COMMERCIAL", feedName: "PRODUCTION_PLAN", direction: "INBOUND", lastInboundAt: bkk(-6, "09:00"), lastOutbound: null, status: "OK", openIssues: 0, impact: { code: "MISMATCH_WITH_AOG", params: { count: 2 } } },
    { source: "QA", feedName: "LICENSES", direction: "INBOUND", lastInboundAt: bkk(0, "00:10"), lastOutbound: null, status: "OK", openIssues: open("QA") },
    { source: "HUMAN_OS", feedName: "STAFF_AND_SHIFTS", direction: "BOTH", lastInboundAt: bkk(0, "00:15"), lastOutbound: { at: bkk(-4, "09:00"), ref: "BKK Dec 2026" }, status: "OK", openIssues: open("HUMAN_OS") },
    { source: "TRAINING", feedName: "COURSES", direction: "INBOUND", lastInboundAt: bkk(0, "00:20"), lastOutbound: null, status: "OK", openIssues: open("TRAINING") },
    { source: "MRO", feedName: "SIGN_OFFS", direction: "INBOUND", lastInboundAt: null, lastOutbound: null, status: "NOT_CONNECTED", openIssues: 0, impact: { code: "RECENCY_NOT_AVAILABLE", params: {} } },
  ];
  return mockOk(list);
});
mockRoute("POST", "/roster/data-sources/recheck", () => {
  if (nowMs() - lastCheck < 5 * 60_000) return mockError(429, "RATE_LIMITED", "Checked less than 5 minutes ago");
  lastCheck = nowMs();
  for (const i of issues) if (i.fixedAtSourceAt && i.status !== "RESOLVED") (i.status = "RESOLVED"), i.history.push({ at: nowIso(), action: "RESOLVED", by: null });
  return mockOk({ jobId: nextId() });
});
mockRoute("POST", "/roster/data-issues/search", ({ body }) => {
  const base = issues.filter((i) => (!body.affectsCurrentWeekOnly || i.affectsCurrentWeek) && (!body.hideResolved || (i.status !== "RESOLVED" && !i.fixedAtSourceAt)));
  const bySource: Record<string, number> = { ALL: base.length };
  for (const i of base) bySource[i.source] = (bySource[i.source] ?? 0) + 1;
  return mockOk({ items: base.filter((i) => !body.sources.length || body.sources.includes(i.source)), facets: { bySource } });
});
const find = (id: string) => issues.find((i) => i.id === Number(id));
mockRoute("GET", "/roster/data-issues/:id", ({ params }) => (find(params.id) ? mockOk(find(params.id)) : notFound()));
mockRoute("POST", "/roster/data-issues/:id/notify", ({ params, body }) => {
  const i = find(params.id);
  if (!i) return notFound();
  if (i.status === "RESOLVED") return invalidState();
  if (i.notifiedAt && nowMs() - Date.parse(i.notifiedAt) < 24 * 3_600_000) return mockError(429, "RATE_LIMITED", "Already notified in the last 24 hours");
  Object.assign(i, { status: "NOTIFIED", notifiedAt: nowIso(), notifyCount: i.notifyCount + 1 });
  i.history.push({ at: nowIso(), action: "NOTIFIED", by: MOCK_ME.user.nameEn, text: body.message });
  return mockOk(null);
});
mockRoute("POST", "/roster/data-issues/:id/notes", ({ params, body }) => {
  const i = find(params.id);
  if (!i) return notFound();
  i.history.push({ at: nowIso(), action: "NOTE", by: MOCK_ME.user.nameEn, text: body.text });
  return mockOk(null);
});

// ── Notifications ──────────────────────────────────────────

const msg = (type: string, recipients: string, ch: string, dutyEngineerRelay: boolean, ackWithinMin: number | null): T.MessageTypeSetting => {
  const st = (c: string): T.ChannelState => (c === "1" ? "ON" : c === "p" ? "PHASE_1" : "OFF");
  return { type, recipients, channels: { EMAIL: st(ch[0]), CALENDAR: st(ch[1]), WEB: st(ch[2]), LINE: st(ch[3]) }, dutyEngineerRelay, ackRequired: ackWithinMin !== null, ackWithinMin };
};
let settings: T.NotificationSettings = {
  messageTypes: [
    msg("ROSTER_PUBLISHED", "ALL_STATION_STAFF", "1110", false, 4320),
    msg("ROSTER_CHANGED_AFTER_PUBLISH", "AFFECTED_STAFF", "111p", false, 1440),
    msg("FLIGHT_ASSIGNMENT_CHANGED", "AFFECTED_STAFF", "001p", true, 30),
    msg("FLIGHT_NOT_SERVICED", "ASSIGNED_STAFF", "001p", true, null),
    msg("OPEN_SHIFT_AVAILABLE", "ELIGIBLE_STAFF", "101p", false, null),
    msg("URGENT_CALLOUT", "SELECTED_STAFF", "001p", true, 10),
    msg("QUALIFICATION_EXPIRING", "STAFF_SM_TRAINING", "1010", false, null),
  ],
  escalation: { remindDutyEngineerAfterMin: 30, callAfterMin: 10, quietHours: { from: "22:00", to: "06:00" } },
  line: { officialAccountStatus: "PENDING_IT_PDPA" },
  rowVersion: 6,
};
mockRoute("GET", "/roster/notification-settings", () => mockOk(settings));
mockRoute("PUT", "/roster/notification-settings", ({ body }) => {
  if (body.rowVersion !== settings.rowVersion) return conflict();
  const b = body as T.NotificationSettings;
  if (b.messageTypes.some((m) => m.channels.LINE === "ON")) return mockError(409, "CHANNEL_NOT_AVAILABLE", "LINE is not ready");
  const urgent = b.messageTypes.find((m) => m.type === "URGENT_CALLOUT");
  if (urgent && (urgent.channels.WEB !== "ON" || !urgent.ackRequired)) return mockError(409, "CHANNEL_NOT_AVAILABLE", "Urgent calls need My Work");
  settings = { ...b, line: settings.line, rowVersion: settings.rowVersion + 1 };
  return mockOk(settings);
});
const dispatches: T.Dispatch[] = [];
for (const st of Object.keys(STATION_PROFILES)) {
  const s = staffOf(st);
  const add = (time: string, type: string, recipientName: string, subject: string, d: Partial<T.Dispatch>) => dispatches.push({ dispatchId: `d_${nextId()}`, stationCode: st, at: stationLocalToUtc(todayAt(st), time, tzOf(st)), type, recipientName, payload: { subject }, deliveries: [{ channel: "WEB", deliveryMode: "AUTO" }], ack: { required: true, ackAt: null, ackCount: null }, escalation: [], ...d });
  const t = (hhmm: string) => stationLocalToUtc(todayAt(st), hhmm, tzOf(st));
  add("12:22", "FLIGHT_ASSIGNMENT_CHANGED", s[0].shortName, "XL931 / XL932", { deliveries: [{ channel: "WEB", deliveryMode: "AUTO" }, { channel: "LINE", deliveryMode: "MANUAL", recordedBy: { shortName: "Pongsak W." } }], ack: { required: true, ackAt: t("12:25"), ackCount: null } });
  add("12:22", "FLIGHT_ASSIGNMENT_CHANGED", s[1].shortName, "XL931 / XL932", {});
  add("11:40", "FLIGHT_NOT_SERVICED", s[2].shortName, "XM612 / XM613", { ack: { required: false, ackAt: null, ackCount: null } });
  add("09:05", "ROSTER_CHANGED_AFTER_PUBLISH", "Team C", "Dec 2026 v3", { deliveries: [{ channel: "EMAIL", deliveryMode: "AUTO" }, { channel: "WEB", deliveryMode: "AUTO" }], ack: { required: true, ackAt: null, ackCount: { acked: 5, total: 6 } } });
  add("02:10", "URGENT_CALLOUT", s[3].shortName, "AOG HS-XXG", { ack: { required: true, ackAt: t("02:15"), ackCount: null }, escalation: [{ kind: "CALLED", at: t("02:20") }, { kind: "ARRIVED", at: t("02:55") }] });
}
mockRoute("POST", "/roster/notifications/search", ({ body }) => mockOk(dispatches.filter((d) => body.stationCodes.includes(d.stationCode))));
mockRoute("GET", "/roster/notifications/dispatches/:id/manual-message", ({ params }) => {
  const d = dispatches.find((x) => x.dispatchId === params.id);
  return d ? mockOk({ text: `[${d.stationCode}] Assignment change\n${d.payload.subject}\n${d.recipientName}: please acknowledge in My Work\nsams.example/roster/my-work`, lang: "en" }) : notFound();
});
mockRoute("POST", "/roster/notifications/dispatches/:id/manual-deliveries", ({ params, body }) => {
  const d = dispatches.find((x) => x.dispatchId === params.id);
  if (!d) return notFound();
  if (body.kind === "NOTIFIED") d.deliveries.push({ channel: body.channel, deliveryMode: "MANUAL", recordedBy: { shortName: MOCK_ME.user.nameEn } });
  else d.escalation.push({ kind: body.kind, at: body.at });
  return mockOk(null);
});

// ── Glossary ───────────────────────────────────────────────

const G: [string, string, [string, string, string?][]][] = [
  ["FLIGHTS", "Flights", [
    ["Flight", "One turnaround: the aircraft lands and leaves. PR730 / PR731 is one flight. The OCC usually counts two legs."],
    ["Night stop", "Counts as one flight, shown on two days. People are assigned in two parts: receive and release."],
    ["Cancelled, not serviced", "Left out of coverage, SLA and the number of flights still to do."],
    ["Completed", "The aircraft has left (it has an ATD) and the THF is attached."],
    ["Which statuses count", "Manpower planning counts Current and Discussing. The roster, assignment and SLA count Current only."],
  ]],
  ["TRENDS", "Trends and ratios", [
    ["% change", "(this period ÷ the period compared − 1) × 100."],
    ["Flights per day", "Flights in the month ÷ days in the month, so short and long months can be compared."],
    ["Flights per person", "Flights in the month ÷ CS or Mech by home station."],
  ]],
  ["PEOPLE", "People", [
    ["Headcount", "Each person counts once, by main position."],
    ["Capability", "Counted per aircraft type. One person can count in several rows, and in both B1 and B2."],
    ["People (no duplicates)", "B1 + B2 − people with both, per aircraft type."],
    ["Home station and present", "Home station is set by HR. Present means at this station today, without rotation, leave or training."],
  ]],
  ["HOURS", "Hours", [
    ["Duty hours", "The whole shift, breaks included. Used for the fatigue rule of 72 hours in 7 days."],
    ["Net hours", "Duty hours less a 1-hour break a day when the work is longer than 5 hours. A split shift counts only the time worked."],
    ["OT", "Net hours above 48 in any 7 days, at most 36 hours.", "HR"],
  ]],
  ["SHIFTS", "Shifts", [
    ["Night shift", "A shift with 4 hours or more between 22:00 and 07:00. It belongs to the day it starts."],
    ["Nights in a row", "At most 4 on 12-hour shifts and 6 on 8-hour shifts. A day off starts the count again."],
    ["Rest between shifts", "At least 9 hours from the end of a shift, or of its last part, to the start of the next."],
  ]],
  ["ASSIGNMENT", "Assignment", [
    ["Short of people", "A serviced flight with at least one position still empty under the manning standard."],
    ["CS working as Mech", "A CS in a Mech position. Counted as a sign that there are too few Mechs."],
    ["Allowed overlap", "Up to 15 minutes, with a reason.", "QA"],
  ]],
  ["DATA", "Time and fresh data", [
    ["LT and UTC", "Times are stored in UTC and shown in the station's local time."],
    ["Last sync", "Every page with data from another system shows when it was synced. It turns orange after 24 hours."],
  ]],
];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
mockRoute("GET", "/roster/glossary", () => {
  const g: T.Glossary = { owner: "PLANNING", updatedAt: "2026-11-25T00:00:00Z", sections: G.map(([key, title, entries]) => ({ key, title: { en: title }, entries: entries.map(([term, definition, owner]) => ({ key: slug(term).toUpperCase(), anchor: slug(term), term: { en: term }, definition: { en: definition }, pending: owner ? { owner } : null })) })) };
  return mockOk(g);
});
