/** Manpower planning endpoints. Numbers are the ones in api-spec/05 §2. */
import { rosterDelete, rosterGet, rosterPost, rosterPut, toQuery } from "../common/client";
import { registerMockLoader } from "../common/mockServer";
import type { Reason } from "../common/types";
import type * as T from "./types";

registerMockLoader(() => import("./mock"));

const plans = "/roster/manpower-plans";
const scenarios = "/roster/manpower-scenarios";
const imports = "/roster/production-plans/imports";
const transfers = "/roster/staff-transfers";
const assumptions = "/roster/manpower-assumptions";

// 1–6 plans
export const searchPlans = () => rosterPost<T.ManpowerPlan[]>(`${plans}/search`, { page: 1, perPage: 100 });
export const createPlan = (planYear: number, basedOnPlanId: number | null) => rosterPost<T.ManpowerPlan>(plans, { planYear, basedOnPlanId });
export const actOnPlan = (id: number, action: "submit" | "approve" | "reject" | "recalculate", body: { rowVersion: number; comment?: string }) => rosterPost<T.ManpowerPlan>(`${plans}/${id}/${action}`, body);
// 8–10 summary
export const getSummary = (id: number, stationCode: string, month: string) => rosterGet<T.PlanSummary>(`${plans}/${id}/summary${toQuery({ stationCode, month, countMode: "CURRENT_AND_DISCUSSING" })}`);
export const getHourlyDemand = (id: number, stationCode: string, position: T.Position, month: string) => rosterGet<T.HourlyDemand>(`${plans}/${id}/hourly-demand${toQuery({ stationCode, position, month, weekType: "TYPICAL" })}`);
export const getGapActions = (id: number, stationCode: string, month: string) => rosterGet<T.GapAction[]>(`${plans}/${id}/gap-actions${toQuery({ stationCode, month })}`);
// 11–12 trend
export const getTrend = (q: { stationCode: string; from: string; to: string; countMode: T.CountMode; compare: T.Compare }) => rosterGet<T.Trend>(`/roster/manpower-trend${toQuery(q)}`);
export const getTrendCustomers = (q: { stationCode: string; from: string; to: string; month?: string | null; countMode: T.CountMode }) => rosterGet<T.TrendCustomer[]>(`/roster/manpower-trend/customers${toQuery(q)}`);
// 13–22 Production Plan
export const getImportTemplate = () => rosterGet<T.FileLink>("/roster/production-plans/template");
export function uploadPlanFile(file: File, effectiveLabel: string) {
  const form = new FormData();
  form.append("file", file);
  form.append("effectiveLabel", effectiveLabel);
  return rosterPost<{ importId: number; status: T.PlanImport["status"] }>(imports, form);
}
export const getImport = (id: number) => rosterGet<T.PlanImport>(`${imports}/${id}`);
export const searchImportRows = (id: number, body: { airlineCode?: string; month?: string }) => rosterPost<T.PlanRow[]>(`${imports}/${id}/rows/search`, { ...body, page: 1, perPage: 200 });
export const confirmImport = (id: number, note: string, acknowledgeWarnings: boolean) => rosterPost<{ versionId: number }>(`${imports}/${id}/confirm`, { note, acknowledgeWarnings });
export const cancelImport = (id: number) => rosterDelete<null>(`${imports}/${id}`);
export const searchPlanFiles = () => rosterPost<T.PlanFileVersion[]>("/roster/production-plans/search", { page: 1, perPage: 20 });
export const getPlanFile = (id: number) => rosterGet<T.PlanFileDetail>(`/roster/production-plans/${id}`);
export const getPlanFileLink = (id: number) => rosterGet<T.FileLink>(`/roster/production-plans/${id}/file`);
export const getPlanFileStatus = () => rosterGet<T.PlanFileStatus>("/roster/production-plans/status");
// 23–34 scenarios
export const searchScenarios = (stationCode: string) => rosterPost<T.Scenario[]>(`${scenarios}/search`, { stationCodes: stationCode ? [stationCode] : [], page: 1, perPage: 100 });
export const getScenario = (id: number) => rosterGet<T.Scenario>(`${scenarios}/${id}`);
export const saveScenario = (id: number | null, body: T.ScenarioWrite) => (id ? rosterPut<T.Scenario>(`${scenarios}/${id}`, body) : rosterPost<T.Scenario>(scenarios, { ...body, options: [] }));
export const deleteScenario = (id: number) => rosterDelete<null>(`${scenarios}/${id}`);
export const archiveScenario = (id: number) => rosterPost<null>(`${scenarios}/${id}/archive`, {});
export const saveOption = (id: number, optionId: number | null, body: T.OptionWrite) => (optionId ? rosterPut<T.Scenario>(`${scenarios}/${id}/options/${optionId}`, body) : rosterPost<T.Scenario>(`${scenarios}/${id}/options`, body));
export const deleteOption = (id: number, optionId: number) => rosterDelete<T.Scenario>(`${scenarios}/${id}/options/${optionId}`);
export const evaluateScenario = (id: number) => rosterPost<{ jobId: string }>(`${scenarios}/${id}/evaluate`, { optionIds: null });
export const getScenarioTimeline = (id: number) => rosterGet<T.ScenarioTimeline>(`${scenarios}/${id}/timeline${toQuery({ day: "TYPICAL" })}`);
export const decideScenario = (id: number, body: T.ScenarioDecide) => rosterPost<T.Scenario>(`${scenarios}/${id}/decide`, body);
export const actOnScenario = (id: number, action: "approve" | "reject", body: { rowVersion: number; comment?: string }) => rosterPost<T.Scenario>(`${scenarios}/${id}/${action}`, body);
export const applyScenario = (id: number, targetPlanYear: number, rowVersion: number) => rosterPost<{ planId: number; planVersion: number }>(`${scenarios}/${id}/apply`, { targetPlanYear, rowVersion });
export const exportScenario = (id: number) => rosterGet<T.FileLink>(`${scenarios}/${id}/export${toQuery({ format: "XLSX", lang: "en" })}`);
// 35–45 workforce plan
export const getOverview = (id: number, position: T.PositionFilter, from: string, to: string) => rosterGet<T.PlanOverview>(`${plans}/${id}/overview${toQuery({ stationCodes: "ALL", position, from, to, includeLines: true })}`);
export const getStationPlan = (id: number, code: string, q: { position: T.PositionFilter; range: T.PlanRange; year: number }) => rosterGet<T.StationPlan>(`${plans}/${id}/stations/${code}${toQuery(q)}`);
export const getCell = (id: number, stationCode: string, position: T.Position, month: string) => rosterGet<T.CellDetail>(`${plans}/${id}/cells${toQuery({ stationCode, position, month })}`);
export const saveLine = (id: number, lineId: number | null, body: T.LineWrite) => (lineId ? rosterPut<T.LineResult>(`${plans}/${id}/lines/${lineId}`, body) : rosterPost<T.LineResult>(`${plans}/${id}/lines`, body));
export const deleteLine = (id: number, lineId: number) => rosterDelete<null>(`${plans}/${id}/lines/${lineId}`);
export const addAssignee = (id: number, lineId: number, body: { staffId?: number; candidateName?: string; expectedStartDate?: string; detail?: string }) => rosterPost<T.Assignee>(`${plans}/${id}/lines/${lineId}/assignees`, body);
export const removeAssignee = (id: number, lineId: number, assigneeId: number) => rosterDelete<null>(`${plans}/${id}/lines/${lineId}/assignees/${assigneeId}`);
export const addNote = (id: number, lineId: number, text: string) => rosterPost<null>(`${plans}/${id}/lines/${lineId}/notes`, { text });
export const deleteNote = (id: number, lineId: number, noteId: number) => rosterDelete<null>(`${plans}/${id}/lines/${lineId}/notes/${noteId}`);
export const getLeadTimes = (id: number, code: string) => rosterGet<T.LeadTimeItem[]>(`${plans}/${id}/stations/${code}/lead-times`);
export const getRotateSuggestions = (id: number, code: string, q: { position: T.Position; from: string; to: string }) => rosterGet<T.RotateSuggestion[]>(`${plans}/${id}/stations/${code}/rotate-suggestions${toQuery(q)}`);
export const dismissSuggestion = (id: number, suggestionId: string) => rosterPost<null>(`${plans}/${id}/rotate-suggestions/${encodeURIComponent(suggestionId)}/dismiss`, {});
export const exportPlan = (id: number, q: { scope: "ALL_STATIONS" | "STATION"; stationCode?: string; position: T.PositionFilter; from?: string; to?: string; range?: T.PlanRange }) => rosterGet<T.FileLink>(`${plans}/${id}/export${toQuery({ ...q, lang: "en", includeNamedNotes: true })}`);
// 46–54 permanent transfers
export const getTransfer = (id: number) => rosterGet<T.StaffTransfer>(`${transfers}/${id}`);
export const saveTransfer = (id: number | null, body: T.TransferWrite) => (id ? rosterPut<T.StaffTransfer>(`${transfers}/${id}`, body) : rosterPost<T.StaffTransfer>(transfers, body));
export const actOnTransfer = (id: number, action: "submit" | "cancel" | "approve" | "reject" | "revoke-order", body: { role?: "LM_MANAGER" | "HR"; comment?: string; reason?: Reason; rowVersion: number }) => rosterPost<T.StaffTransfer>(`${transfers}/${id}/${action}`, body);
export const recordHrOrder = (id: number, body: T.HrOrder) => rosterPost<T.StaffTransfer>(`${transfers}/${id}/hr-order`, body);
// 55–61 assumptions
export const getAssumptions = (planYear: number) => rosterGet<T.AssumptionOverview>(`${assumptions}${toQuery({ planYear })}`);
export const getAssumptionGroup = (group: T.AssumptionGroup, planYear: number) => rosterGet<T.AssumptionGroupDetail>(`${assumptions}/groups/${group}${toQuery({ planYear })}`);
export const changeAssumptions = (assumptionSetId: number, items: { valueId: number; newValue: T.AssumptionRaw }[], reason: string, dryRun: boolean) => rosterPost<T.ChangePreview>(`${assumptions}/changes`, { assumptionSetId, items: items.map((i) => ({ ...i, reason: reason || undefined })), dryRun });
export const decideAssumptionChange = (id: number, action: "confirm" | "reject", body: { comment?: string; rowVersion: number }) => rosterPost<T.AssumptionChange>(`/roster/manpower-assumption-changes/${id}/${action}`, body);
export const reviewAssumptionGroup = (group: T.AssumptionGroup, assumptionSetId: number) => rosterPost<null>(`${assumptions}/groups/${group}/review`, { assumptionSetId });
export const createAssumptionSet = (planYear: number, copyFromSetId: number) => rosterPost<null>("/roster/manpower-assumption-sets", { planYear, copyFromSetId });
