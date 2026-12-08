// Mock: countries and employment groups (S-59–S-62)
import { mockOk, mockRoute } from "../common/mockServer";
import { MOCK_STATIONS, allStaff } from "../flight-roster/mockData";
import { SETS, conflict, invalid, mockRuleValue, nextId, notFound } from "./mockRules";
import type * as T from "./types";

type Row = Omit<T.CountryWrite, "rowVersion"> & { rowVersion: number };
const countries: Row[] = [
  { code: "TH", name: "Thailand", timezone: "Asia/Bangkok", regulator: "CAAT", privacyLaw: "PDPA", laborRuleSetId: 2, rowVersion: 2 },
  { code: "JP", name: "Japan", timezone: "Asia/Tokyo", regulator: "JCAB", privacyLaw: "APPI", laborRuleSetId: 3, rowVersion: 1 },
];
const CALENDARS: Record<string, T.Country["holidayCalendar"]> = {
  TH: { calendarId: 4, year: 2027, status: "IMPORTED", source: "HUMAN_OS" },
  JP: { calendarId: 5, year: 2027, status: "NOT_IMPORTED", source: "HUMAN_OS" },
};
const out = ({ laborRuleSetId: id, ...c }: Row): T.Country => {
  const set = SETS.find((s) => s.ruleSetId === id);
  return {
    ...c,
    laborRuleSet: set ? { ruleSetId: set.ruleSetId, status: set.status, summary: { normalDailyMin: mockRuleValue(set.ruleSetId, "NORMAL_HOURS", "dailyMin"), normalWeeklyMin: mockRuleValue(set.ruleSetId, "NORMAL_HOURS", "weeklyMin"), otCap7dMin: mockRuleValue(set.ruleSetId, "OT_7D", "maxMinutes") } } : null,
    holidayCalendar: CALENDARS[c.code] ?? null,
    stationCodes: MOCK_STATIONS.filter((s) => s.countryCode === c.code).map((s) => s.code),
  };
};
const bad = (b: T.CountryWrite) => (!/^[A-Z]{2}$/.test(b.code) ? "code" : !b.name?.trim() ? "name" : !b.timezone?.trim() ? "timezone" : !b.regulator?.trim() ? "regulator" : null);
const row = (b: T.CountryWrite, rowVersion: number): Row => ({ code: b.code, name: b.name, timezone: b.timezone, regulator: b.regulator, privacyLaw: b.privacyLaw, laborRuleSetId: b.laborRuleSetId, rowVersion });
mockRoute("POST", "/roster/countries/search", () => mockOk(countries.map(out)));
mockRoute("POST", "/roster/countries", ({ body }) => {
  const field = bad(body) ?? (countries.some((c) => c.code === body.code) ? "code" : null);
  if (field) return invalid(field);
  const c = row(body, 1);
  countries.push(c);
  return mockOk(out(c));
});
mockRoute("PUT", "/roster/countries/:code", ({ params, body }) => {
  const c = countries.find((x) => x.code === params.code);
  if (!c) return notFound();
  const field = bad({ ...body, code: c.code });
  if (field) return invalid(field);
  if (body.rowVersion !== c.rowVersion) return conflict();
  Object.assign(c, row({ ...body, code: c.code }, c.rowVersion + 1));
  return mockOk(out(c));
});

const groups: T.EmploymentGroup[] = [
  { id: 1, code: "TH-SAM", name: "Thai employees", countryCode: "TH", laborRuleSetId: 2, holidayCalendarId: 4, employerName: "SAM Thailand", status: "ACTIVE", staffCount: allStaff().length, rowVersion: 1 },
  { id: 2, code: "JP-LOCAL", name: "Local hires in Japan", countryCode: "JP", laborRuleSetId: 3, holidayCalendarId: 5, employerName: "SAM Japan", status: "ACTIVE", staffCount: 0, rowVersion: 1 },
  { id: 3, code: "TH-POSTED-JP", name: "Thai employees posted to Japan", countryCode: "TH", laborRuleSetId: 2, holidayCalendarId: 4, employerName: "SAM Thailand", status: "PENDING_DECISION", staffCount: 0, rowVersion: 1 },
];
const badGroup = (b: T.EmploymentGroupWrite, id?: number) => (!b.code?.trim() || groups.some((g) => g.code === b.code && g.id !== id) ? "code" : !b.name?.trim() ? "name" : !countries.some((c) => c.code === b.countryCode) ? "countryCode" : null);
mockRoute("POST", "/roster/employment-groups/search", () => mockOk(groups));
mockRoute("POST", "/roster/employment-groups", ({ body }) => {
  const field = badGroup(body);
  if (field) return invalid(field);
  const g: T.EmploymentGroup = { ...body, id: nextId(), staffCount: 0, rowVersion: 1 };
  groups.push(g);
  return mockOk(g);
});
mockRoute("PUT", "/roster/employment-groups/:id", ({ params, body }) => {
  const g = groups.find((x) => x.id === Number(params.id));
  if (!g) return notFound();
  const field = badGroup(body, g.id);
  if (field) return invalid(field);
  if (body.rowVersion !== g.rowVersion) return conflict();
  Object.assign(g, body, { rowVersion: g.rowVersion + 1 });
  return mockOk(g);
});
