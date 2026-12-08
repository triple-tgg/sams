/** Roster settings endpoints. S-numbers are the ones in api-spec/06 §1.2. */
import { rosterDelete, rosterGet, rosterPost, rosterPut, toQuery } from "../common/client";
import { registerMockLoader } from "../common/mockServer";
import type { DataSource, Reason } from "../common/types";
import type * as T from "./types";

registerMockLoader(() => import("./mock"));

const station = (code: string) => `/roster/stations/${code}`;

// S-03–S-19 rules and weights
export const getRuleTemplates = () => rosterGet<T.RuleTemplate[]>("/roster/rule-templates");
export const requestRuleTemplate = (body: { ruleSetId: number | null; title: string; description: string; sourceRef: string; stationCode: string }) => rosterPost<{ templateRequestId: number }>("/roster/rule-template-requests", body);
export const getRuleSets = () => rosterGet<T.RuleSet[]>("/roster/rule-sets");
export const searchRules = (ruleSetId: number) => rosterPost<T.RuleItem[]>("/roster/rules/search", { ruleSetIds: [ruleSetId], kind: "HARD", includePendingDraft: true });
export const getRule = (id: number) => rosterGet<{ rule: T.Rule; versions: T.Rule[]; usedByStations: string[] }>(`/roster/rules/${id}`);
export const createRule = (body: T.RuleCreate) => rosterPost<T.Rule>("/roster/rules", body);
export const updateRule = (id: number, body: T.RuleWrite) => rosterPut<T.Rule>(`/roster/rules/${id}`, body);
export const discardRuleDraft = (id: number) => rosterDelete<null>(`/roster/rules/${id}/draft`);
export const getRuleImpact = (id: number, params: T.Params) => rosterPost<T.RuleImpact>(`/roster/rules/${id}/impact`, { params });
export const submitRule = (id: number) => rosterPost<T.Rule>(`/roster/rules/${id}/submit`, { comment: "" });
export const approveRule = (id: number, version: number) => rosterPost<T.Rule>(`/roster/rules/${id}/approve`, { version });
export const rejectRule = (id: number, version: number, reason: Reason) => rosterPost<T.Rule>(`/roster/rules/${id}/reject`, { version, reason });
export const retireRule = (id: number, effectiveFrom: string, reason: Reason) => rosterPost<T.Rule>(`/roster/rules/${id}/retire`, { effectiveFrom, reason });
export const getEffectiveRules = (stationCode: string, date: string) => rosterPost<T.EffectiveRules>("/roster/rules/effective", { stationCode, employmentGroupId: null, staffId: null, date, includeDrafts: false });
export const getSoftWeights = (stationCode: string) => rosterGet<T.SoftWeights>(`/roster/soft-weights${toQuery({ stationCode })}`);
export const saveSoftWeights = (body: { stationCode: string | null; items: { ruleCode: string; weight: number | null }[]; changeReason: string; rowVersion: number }) => rosterPut<T.SoftWeights>("/roster/soft-weights", body);

// S-20–S-33 shifts
export const searchShiftCodes = (stationCode: string) => rosterPost<{ items: T.ShiftSetupCode[]; syncedAt: string }>("/roster/shift-codes/search", { stationCode, includeInactive: false });
export const saveShiftCode = (id: number | null, body: T.ShiftWrite) => (id ? rosterPut<T.ShiftSetupCode>(`/roster/shift-codes/${id}`, body) : rosterPost<T.ShiftSetupCode>("/roster/shift-codes", body));
export const checkShiftCode = (id: number | null, body: T.ShiftWrite) => saveShiftCode(id, { ...body, dryRun: true }) as unknown as Promise<T.ShiftSetupCheck>;
export const approveShiftCode = (id: number) => rosterPost<null>(`/roster/shift-codes/${id}/approve`, {});
export const rejectShiftCode = (id: number, reason: Reason) => rosterPost<null>(`/roster/shift-codes/${id}/reject`, { reason });
export const copyShiftSetup = (to: string, fromStationCode: string) => rosterPost<T.ShiftSetupDraft>(`${station(to)}/shift-setup/copy`, { fromStationCode, templateCode: null, include: ["SHIFT_CODES", "PATTERNS"] });
export const searchPatterns = (stationCode: string) => rosterPost<T.RotationPattern[]>("/roster/rotation-patterns/search", { stationCode });
export const savePattern = (id: number | null, body: T.PatternWrite) => (id ? rosterPut<T.RotationPattern>(`/roster/rotation-patterns/${id}`, body) : rosterPost<T.RotationPattern>("/roster/rotation-patterns", body));
export const checkPattern = (id: number | null, body: T.PatternWrite) => savePattern(id, { ...body, dryRun: true }) as unknown as Promise<{ stats: T.PatternStats; check: T.ShiftSetupCheck }>;
export const deletePattern = (id: number) => rosterDelete<null>(`/roster/rotation-patterns/${id}`);
export const getRotationCalendar = (code: string, from: string, to: string) => rosterGet<T.RotationCalendar>(`${station(code)}/rotation-calendar${toQuery({ from, to })}`);
export const searchExceptions = (stationCode: string) => rosterPost<{ items: T.ShiftException[]; summary: T.ExceptionSummary }>("/roster/shift-exceptions/search", { stationCode, statuses: ["PENDING", "APPROVED", "AUTO"] });
export const createException = (body: T.ExceptionWrite) => rosterPost<T.ShiftException>("/roster/shift-exceptions", body);
export const checkException = (body: T.ExceptionWrite) => createException({ ...body, dryRun: true }) as unknown as Promise<{ summary: T.ExceptionSummary }>;
export const updateException = (id: number, body: { to: string | null; nextReviewDate: string | null; rowVersion: number }) => rosterPut<T.ShiftException>(`/roster/shift-exceptions/${id}`, body);
export const approveException = (id: number) => rosterPost<null>(`/roster/shift-exceptions/${id}/approve`, {});
export const rejectException = (id: number, reason: Reason) => rosterPost<null>(`/roster/shift-exceptions/${id}/reject`, { reason });

// S-34–S-38 teams
export const searchTeams = (stationCode: string) => rosterPost<T.TeamSetup>("/roster/teams/search", { stationCode });
export const saveTeams = (code: string, body: T.TeamSave) => rosterPut<T.TeamSaveResult>(`${station(code)}/teams`, body);
export const checkTeams = (code: string, teams: T.TeamSave["teams"], flightMonth: string) => rosterPost<T.TeamCoverage>(`${station(code)}/teams/coverage-check`, { teams, flightMonth });
export const suggestMoves = (code: string, teams: T.TeamSave["teams"], flightMonth: string) => rosterPost<{ suggestions: T.TeamSuggestion[] }>(`${station(code)}/teams/suggest-moves`, { teams, flightMonth, maxMoves: 3, keepShiftLeads: true });
export const autoDraftTeams = (code: string, body: { teamCount: number; rotationPatternId: number | null; effectiveFrom: string; reason: "NEW_STATION" | "NEW_SEASON" }) => rosterPost<{ teams: T.SetupTeam[] }>(`${station(code)}/teams/auto-draft`, { ...body, staffIds: null });

// S-39–S-47 manning
export const searchManning = (stationCode: string) => rosterPost<T.ManningSearch>("/roster/manning-standards/search", { stationCode, airlineCodes: [], aircraftTypeCodes: [], workTypes: [], includeDefaults: true, includePending: true });
export const getManning = (id: number) => rosterGet<T.ManningDetail>(`/roster/manning-standards/${id}`);
export const createManning = (body: T.ManningCreate) => rosterPost<T.ManningStandard>("/roster/manning-standards", body);
export const updateManning = (id: number, body: T.ManningWrite) => rosterPut<T.ManningStandard>(`/roster/manning-standards/${id}`, body);
export const checkManning = (id: number, body: T.ManningWrite) => updateManning(id, { ...body, dryRun: true }) as unknown as Promise<T.ManningImpact>;
export const submitManning = (id: number) => rosterPost<null>(`/roster/manning-standards/${id}/submit`, {});
export const approveManning = (id: number) => rosterPost<null>(`/roster/manning-standards/${id}/approve`, {});
export const rejectManning = (id: number, reason: Reason) => rosterPost<null>(`/roster/manning-standards/${id}/reject`, { reason });
export const getDefaultCustomers = (stationCode: string, flightMonth: string) => rosterPost<T.DefaultCustomer[]>("/roster/manning-standards/default-customers", { stationCode, flightMonth, page: 1, perPage: 50 });
export const reviewDefaultCustomer = (stationCode: string, airlineCode: string, reviewStatus: T.ReviewStatus) => rosterPut<null>(`/roster/manning-standards/default-customers/${stationCode}/${airlineCode}`, { reviewStatus, note: "" });

// S-48–S-54 holidays
export const getHolidayCalendar = (countryCode: string, year: number) => rosterGet<T.HolidayCalendar>(`/roster/holiday-calendars${toQuery({ countryCode, year })}`);
export const searchBlackouts = (countryCode: string, year: number) => rosterPost<T.LeaveBlackout[]>("/roster/leave-blackouts/search", { countryCode, year });
export const saveBlackout = (id: number | null, body: T.BlackoutWrite) => (id ? rosterPut<T.BlackoutResult>(`/roster/leave-blackouts/${id}`, body) : rosterPost<T.BlackoutResult>("/roster/leave-blackouts", body));
export const deleteBlackout = (id: number) => rosterDelete<null>(`/roster/leave-blackouts/${id}`);
export const getHolidayFairness = (countryCode: string, year: number) => rosterGet<T.HolidayFairness>(`/roster/holiday-fairness${toQuery({ countryCode, year })}`);
export const saveHolidayFairness = (body: T.HolidayFairness["settings"]) => rosterPut<null>("/roster/holiday-fairness", body);

// S-55–S-58 stations · S-63–S-67 new station
export const getProfile = (code: string) => rosterGet<T.StationProfile>(`${station(code)}/profile`);
export const saveProfile = (code: string, body: T.ProfileWrite) => rosterPut<T.StationProfile>(`${station(code)}/profile`, body);
export const copyProfile = (code: string, fromStationCode: string) => rosterPost<T.ProfileWrite>(`${station(code)}/profile/copy-from`, { fromStationCode, sections: ["cycle", "approvers", "assignment"] });
export const getSetupStatus = () => rosterGet<T.StationSetupStatus[]>("/roster/stations/setup-status");
export const createStationSetup = (body: { stationCode: string; name: string; countryCode: string; timezone: string; goLiveDate: string }) => rosterPost<T.StationSetup>("/roster/station-setups", body);
export const getStationSetup = (code: string) => rosterGet<T.StationSetup>(`/roster/station-setups/${code}`);
export const saveSetupStep = (code: string, stepNo: number, body: { notes: string; status: T.StepStatus; refs: never[]; rowVersion: number }) => rosterPut<T.StationSetup>(`/roster/station-setups/${code}/steps/${stepNo}`, body);
export const actOnSetupStep = (code: string, stepNo: number, action: "submit" | "approve" | "reopen", reason?: Reason) => rosterPost<T.StationSetup>(`/roster/station-setups/${code}/steps/${stepNo}/${action}`, { reason });
export const activateStation = (code: string) => rosterPost<{ completeness: T.StationSetup["completeness"] }>(`/roster/station-setups/${code}/activate`, { dryRun: false });

// S-59–S-62 countries and employment groups
export const searchCountries = () => rosterPost<T.Country[]>("/roster/countries/search", {});
export const saveCountry = (isNew: boolean, body: T.CountryWrite) => (isNew ? rosterPost<T.Country>("/roster/countries", body) : rosterPut<T.Country>(`/roster/countries/${body.code}`, body));
export const searchEmploymentGroups = () => rosterPost<T.EmploymentGroup[]>("/roster/employment-groups/search", {});
export const saveEmploymentGroup = (id: number | null, body: T.EmploymentGroupWrite) => (id ? rosterPut<T.EmploymentGroup>(`/roster/employment-groups/${id}`, body) : rosterPost<T.EmploymentGroup>("/roster/employment-groups", body));

// S-68–S-72 roles
export const getPermissionMatrix = () => rosterGet<T.PermissionMatrix>("/roster/roles/permission-matrix");
export const searchRoleAssignments = (body: { q: string; roles: string[]; stationCodes: string[] }) => rosterPost<T.RoleAssignment[]>("/roster/role-assignments/search", { ...body, includeActing: true, statuses: ["ACTIVE", "PENDING_APPROVAL"], page: 1, perPage: 200 });
export const createRoleAssignment = (body: T.RoleCreate) => rosterPost<T.RoleAssignment>("/roster/role-assignments", body);
export const updateRoleAssignment = (id: number, body: { stationCodes: string[]; validTo: string | null; rowVersion: number }) => rosterPut<T.RoleAssignment>(`/roster/role-assignments/${id}`, body);
export const actOnRoleAssignment = (id: number, action: "approve" | "reject" | "revoke", reason?: Reason) => rosterPost<null>(`/roster/role-assignments/${id}/${action}`, { reason });

// S-73–S-78 data sync
export const getDataSources = () => rosterGet<T.SourceStatus[]>("/roster/data-sources");
export const recheckSources = () => rosterPost<{ jobId: number }>("/roster/data-sources/recheck", { sources: [] as DataSource[] });
export const searchIssues = (body: T.IssueSearch) => rosterPost<T.IssueList>("/roster/data-issues/search", { ...body, stationCodes: [], page: 1, perPage: 50 });
export const getIssue = (id: number) => rosterGet<T.IssueDetail>(`/roster/data-issues/${id}`);
export const notifyIssue = (id: number, message: string) => rosterPost<null>(`/roster/data-issues/${id}/notify`, { recipients: "OWNER_DEFAULT", message });
export const addIssueNote = (id: number, text: string) => rosterPost<null>(`/roster/data-issues/${id}/notes`, { text });

// S-79–S-84 notifications and glossary
export const getNotificationSettings = () => rosterGet<T.NotificationSettings>("/roster/notification-settings");
export const saveNotificationSettings = (body: T.NotificationSettings) => rosterPut<T.NotificationSettings>("/roster/notification-settings", body);
export const searchDispatches = (stationCode: string, date: string) => rosterPost<T.Dispatch[]>("/roster/notifications/search", { stationCodes: [stationCode], date, types: [], ackStatus: "ALL", page: 1, perPage: 100 });
export const getManualMessage = (id: string) => rosterGet<{ text: string; lang: string }>(`/roster/notifications/dispatches/${id}/manual-message`);
export const recordManualDelivery = (id: string, body: T.ManualDelivery) => rosterPost<null>(`/roster/notifications/dispatches/${id}/manual-deliveries`, body);
export const getGlossary = () => rosterGet<T.Glossary>("/roster/glossary");
