/** Staff and qualification endpoints. #n = the row in api-spec/04 §3. */
import { rosterDelete, rosterGet, rosterPost, rosterPut, rosterRequest, toQuery } from "../common/client";
import { registerMockLoader } from "../common/mockServer";
import type * as T from "./types";

registerMockLoader(() => import("./mock"));

const person = (id: number) => `/roster/staff/${id}`;
const tracking = "/roster/qualification-tracking";
const airline = "/roster/customer-authorizations/airlines";

// #1–#3 overview
export const getCsSummary = (s: T.StationScope) => rosterGet<T.CsSummary>(`/roster/certifying-staff-summary${toQuery({ ...s })}`);
export const getEngineSummary = ({ stationCode, ...s }: T.StationScope) => rosterPost<T.EngineSummary>("/roster/engine-summary", { station: stationCode, search: "", ...s, position: "CS", includeComparison: true });
export const exportEngineSummary = ({ stationCode, ...s }: T.StationScope) => rosterPost<T.ExportFile>("/roster/engine-summary/export", { station: stationCode, search: "", ...s, position: "CS", includeComparison: true, lang: "en", sheets: ["HEADCOUNT", "CAPABILITY", "ACTIONS", "ROTATED_OUT"] });

// #4–#9 matrix, list and column sets
export const getAmel = (position: T.Position, body: T.AmelRequest) => rosterPost<T.AmelData>(position === "CS" ? "/roster/certifying-staff/amel" : "/roster/mech-staff/amel", body);
export const searchStaff = async (body: T.StaffSearchRequest): Promise<T.StaffSearchResult> => {
  const r = (await rosterRequest<T.StaffSearchData>("POST", "/roster/staff/search", body)) as Awaited<ReturnType<typeof rosterRequest<T.StaffSearchData>>> & { totalAll?: number };
  return { ...r.responseData, total: r.total ?? 0, totalAll: r.totalAll ?? r.total ?? 0 };
};
const columnSet = (key: T.ScreenKey) => `/roster/me/column-sets/${key}`;
export const getColumnSet = (key: T.ScreenKey) => rosterGet<T.ColumnSet>(columnSet(key));
export const saveColumnSet = (key: T.ScreenKey, selected: string[], rowVersion: number) => rosterPut<T.ColumnSet>(columnSet(key), { selected, rowVersion });
export const resetColumnSet = (key: T.ScreenKey) => rosterDelete<T.ColumnSet>(columnSet(key));

// #10–#14 one person
export const getProfile = (id: number) => rosterGet<T.StaffProfile>(`${person(id)}/profile`);
export const getQualifications = (id: number, view: "FULL" | "SUMMARY") => rosterGet<T.StaffQualifications>(`${person(id)}/qualifications${toQuery({ view, include: view === "FULL" ? "history" : "" })}`);
export const getStaffSchedule = (id: number, from: string, to: string, flightsDate: string) => rosterGet<T.StaffSchedule>(`${person(id)}/schedule${toQuery({ from, to, flightsDate })}`);
export const getStaffHours = (id: number, month: string) => rosterGet<T.StaffHours>(`${person(id)}/hours${toQuery({ month })}`);
export const searchHistory = async (id: number, page: number, perPage: number) => {
  const r = await rosterRequest<T.HistoryEvent[]>("POST", `${person(id)}/history/search`, { page, perPage, types: [] });
  return { items: r.responseData, total: r.total ?? r.responseData.length };
};

// #15–#18 customer authorization
export const searchAirlines = (s: T.StationScope) => rosterPost<T.AirlineCard[]>(`${airline}/search`, { ...s, airlineCodes: [], page: 1, perPage: 100 });
export const getLicences = (body: T.LicenceRequest) => rosterPost<T.LicenceData>("/roster/certifying-staff/aircraft-licence", body);
export const getAirline = (code: string, stationCode: string, date: string) => rosterGet<T.AirlineDetail>(`${airline}/${encodeURIComponent(code)}${toQuery({ stationCode, date })}`);
export const exportAirline = (code: string, stationCode: string, format: "XLSX" | "PDF") => rosterPost<T.ExportFile>(`${airline}/${encodeURIComponent(code)}/export`, { stationCode, format, lang: "en", include: ["NAME", "EMPLOYEE_NO", "AUTH_NO", "TYPES", "EXPIRY"] });

// #19 check
export const checkQualification = (body: T.QualificationCheck) => rosterPost<T.QualificationCheckResult>("/roster/qualifications/check", body);

// #20–#23 Mech
export const searchMechSkills = async (body: T.MechSkillsRequest): Promise<T.MechSkillsResult> => {
  const r = await rosterRequest<T.MechSkills>("POST", "/roster/mech-staff/skills", body);
  return { ...r.responseData, total: r.total ?? r.responseData.rows.length };
};
export const getMechSummary = (stationCode: string) => rosterGet<T.MechSummary>(`/roster/mech-staff-summary${toQuery({ stationCode })}`);
export const getShiftCoverage = (stationCode: string, weekStart: string) => rosterGet<T.ShiftCoverage>(`/roster/mech-staff/shift-coverage${toQuery({ stationCode, weekStart })}`);
export const getCsCandidates = (stationCode: string, date: string) => rosterGet<T.CsCandidates>(`/roster/mech-staff/cs-candidates${toQuery({ stationCode, date })}`);

// #24–#28 tracking
const all = { page: 1, perPage: 200 };
export const getTrackingSummary = (f: T.TrackingFilter) => rosterPost<T.TrackingSummary>(`${tracking}/summary`, f);
export const searchExpiring = (f: T.TrackingFilter) => rosterPost<T.ExpiringRow[]>(`${tracking}/expiring/search`, { ...f, buckets: [], kinds: [], ...all });
export const searchRecency = (f: T.TrackingFilter) => rosterPost<T.RecencyRow[]>(`${tracking}/recency/search`, { ...f, ...all });
export const searchTrainingPlan = (f: T.TrackingFilter, from: string, to: string) => rosterPost<T.TrainingPlan>(`${tracking}/training-plan/search`, { ...f, from, to, includeUnregistered: true, ...all });
export const searchPending = (f: T.TrackingFilter) => rosterPost<T.PendingRow[]>(`${tracking}/pending/search`, { ...f, ...all });

// #29, #31, #32
export const sendNotice = (body: T.NoticeRequest) => rosterPost<T.NoticeResult>("/roster/qualification-notices", body);
export const addBoost = (body: T.BoostRequest) => rosterPost<{ boostId: number; until: string }>("/roster/recency-boosts", body);
export const removeBoost = (id: number) => rosterDelete<null>(`/roster/recency-boosts/${id}`);
