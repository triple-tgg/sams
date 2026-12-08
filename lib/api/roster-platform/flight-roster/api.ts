/**
 * Flight Roster + Today / Ops API: one function per endpoint of
 * documents/roster-platform/api-spec/01-ops-and-flight-roster.md (numbers = the §3 table).
 */
import { rosterDelete, rosterGet, rosterPost, rosterPut, rosterRequest, toQuery } from "../common/client";
import { registerMockLoader } from "../common/mockServer";
import type {
  AcknowledgeRequest,
  AcknowledgeResponse,
  AddAssignmentRequest,
  AddAssignmentResponse,
  AllStationsToday,
  ApplySolverProposalRequest,
  ApplySolverProposalResponse,
  AssignConfirmationDetail,
  AssignConfirmations,
  AssignConfirmationsQuery,
  AssignmentChange,
  AssignmentChangePage,
  AssignmentChangeSearchRequest,
  AttachThfRequest,
  CancelDayExceptionRequest,
  CandidatesRequest,
  CandidatesResponse,
  ConfirmBlockRequest,
  ConfirmBlockResponse,
  ConfirmServiceProposalRequest,
  ConfirmServiceProposalResponse,
  CreateAdHocFlightRequest,
  DayExceptionRequest,
  DayExceptionResponse,
  DayView,
  DayViewRequest,
  DetachThfRequest,
  FacetsRequest,
  FacetsResponse,
  FlightDetail,
  FlightExportRequest,
  FlightExportResult,
  FlightRow,
  FlightSearchPage,
  FlightSearchRequest,
  FlightSearchResult,
  ForecastRun,
  ForecastRunCreated,
  ForecastRunRequest,
  MarkNotifiedRequest,
  OpsChanges,
  OpsChangesQuery,
  OpsUpdateRequest,
  OpsUpdateResponse,
  PeopleView,
  PeopleViewRequest,
  RealtimeBoard,
  RealtimeBoardRequest,
  ReassignRequest,
  ReassignResponse,
  RejectServiceProposalRequest,
  RejectServiceProposalResponse,
  RemoveAssignmentRequest,
  RemoveAssignmentResponse,
  SavedView,
  SavedViewInput,
  SavedViewScope,
  ShareLink,
  ShareLinkRequest,
  SolverProposalsRequest,
  SolverProposalsResponse,
  StationSummary,
  StationSummaryRequest,
  SwapRequest,
  SwapResponse,
  ThfCandidates,
  ThfResponse,
  TodayActions,
  TodayDashboard,
  TodayQuery,
  UrgentCandidatesRequest,
  UrgentCandidatesResponse,
  WeekSummary,
  WeekSummaryRequest,
  WeekView,
  WeekViewRequest,
} from "./types";

registerMockLoader(() => import("./mock"));

// ── Today / Ops (§4) ───────────────────────────────────────

/** #1 */
export const getOpsToday = (q: TodayQuery) => rosterGet<TodayDashboard>(`/roster/ops/today${toQuery({ ...q })}`);

/** #2 */
export const getOpsTodayActions = (stationCode: string) =>
  rosterGet<TodayActions>(`/roster/ops/today/actions${toQuery({ stationCode })}`);

/** #3 · date omitted = "today" of each station */
export const getOpsAllStations = (date?: string) => rosterGet<AllStationsToday>(`/roster/ops/all-stations${toQuery({ date })}`);

/** #41 · light polling */
export const getOpsChanges = (q: OpsChangesQuery) => rosterGet<OpsChanges>(`/roster/ops/changes${toQuery({ ...q })}`);

// ── Flight lists (§5) ──────────────────────────────────────

/** #4 · paged */
export async function searchFlights(body: FlightSearchRequest): Promise<FlightSearchPage> {
  const env = await rosterRequest<FlightSearchResult>("POST", "/roster/flights/search", body);
  return {
    ...env.responseData,
    page: env.page ?? body.page ?? 1,
    perPage: env.perPage ?? body.perPage ?? 100,
    total: env.total ?? 0,
  };
}

/** #5 */
export const getDayView = (body: DayViewRequest) => rosterPost<DayView>("/roster/flights/day-view", body);

/** #6 */
export const getWeekView = (body: WeekViewRequest) => rosterPost<WeekView>("/roster/flights/week-view", body);

/** #7 */
export const getRealtimeBoard = (body: RealtimeBoardRequest) => rosterPost<RealtimeBoard>("/roster/flights/realtime-board", body);

/** #8 */
export const getStationSummary = (body: StationSummaryRequest) =>
  rosterPost<StationSummary>("/roster/flights/station-summary", body);

/** #9 */
export const getPeopleView = (body: PeopleViewRequest) => rosterPost<PeopleView>("/roster/flights/people-view", body);

/** #10 */
export const getFlightFacets = (body: FacetsRequest) => rosterPost<FacetsResponse>("/roster/flights/facets", body);

/** #11 · async variant ({ fileUrl, expiresAt }); the sync variant streams a file (TODO(roster): confirm which) */
export const exportFlights = (body: FlightExportRequest) => rosterPost<FlightExportResult>("/roster/flights/export", body);

/** #12 · presentation mode */
export const getWeekSummary = (body: WeekSummaryRequest) => rosterPost<WeekSummary>("/roster/flights/week-summary", body);

/** #13 */
export const createWeekSummaryShareLink = (body: ShareLinkRequest) =>
  rosterPost<ShareLink>("/roster/flights/week-summary/share-links", body);

// ── Flight detail and ops edits (§6) ───────────────────────

/** #14 */
export const getFlightDetail = (flightId: number) => rosterGet<FlightDetail>(`/roster/flights/${flightId}`);

/** #15 */
export const updateFlightOps = (flightId: number, body: OpsUpdateRequest) =>
  rosterPut<OpsUpdateResponse>(`/roster/flights/${flightId}/ops`, body);

/** #16 */
export const createDayException = (body: DayExceptionRequest) =>
  rosterPost<DayExceptionResponse>("/roster/flight-day-exceptions", body);

/** #17 · DELETE with a reason in the body */
export const cancelDayException = (id: number, body: CancelDayExceptionRequest) =>
  rosterDelete<{ id: number }>(`/roster/flight-day-exceptions/${id}`, body);

/** #18 */
export const getThfCandidates = (flightId: number) => rosterGet<ThfCandidates>(`/roster/flights/${flightId}/thf-candidates`);

/** #19 */
export const attachThf = (flightId: number, body: AttachThfRequest) =>
  rosterPost<ThfResponse>(`/roster/flights/${flightId}/attach-thf`, body);

/** #20 */
export const detachThf = (flightId: number, body: DetachThfRequest) =>
  rosterPost<ThfResponse>(`/roster/flights/${flightId}/detach-thf`, body);

/** #21 */
export const confirmServiceProposal = (proposalId: number, body: ConfirmServiceProposalRequest) =>
  rosterPost<ConfirmServiceProposalResponse>(`/roster/service-status-proposals/${proposalId}/confirm`, body);

/** #22 */
export const rejectServiceProposal = (proposalId: number, body: RejectServiceProposalRequest) =>
  rosterPost<RejectServiceProposalResponse>(`/roster/service-status-proposals/${proposalId}/reject`, body);

/** #39 · ad-hoc flight */
export const createAdHocFlight = (body: CreateAdHocFlightRequest) => rosterPost<FlightRow>("/roster/flights", body);

// ── Staffing (§7) ──────────────────────────────────────────

/** #23 */
export const getSegmentCandidates = (segmentId: number, body: CandidatesRequest) =>
  rosterPost<CandidatesResponse>(`/roster/segments/${segmentId}/candidates`, body);

/** #24 */
export const getUrgentCandidates = (segmentId: number, body: UrgentCandidatesRequest) =>
  rosterPost<UrgentCandidatesResponse>(`/roster/segments/${segmentId}/urgent-candidates`, body);

/** #25 */
export const createSolverProposals = (flightId: number, body: SolverProposalsRequest) =>
  rosterPost<SolverProposalsResponse>(`/roster/flights/${flightId}/solver-proposals`, body);

/** #26 */
export const applySolverProposal = (proposalId: number, body: ApplySolverProposalRequest) =>
  rosterPost<ApplySolverProposalResponse>(`/roster/solver-proposals/${proposalId}/apply`, body);

/** #27 */
export const addAssignment = (body: AddAssignmentRequest) => rosterPost<AddAssignmentResponse>("/roster/assignments", body);

/** #28 */
export const reassignAssignment = (assignmentId: number, body: ReassignRequest) =>
  rosterPost<ReassignResponse>(`/roster/assignments/${assignmentId}/reassign`, body);

/** #29 */
export const swapAssignments = (body: SwapRequest) => rosterPost<SwapResponse>("/roster/assignments/swap", body);

/** #30 */
export const removeAssignment = (assignmentId: number, body: RemoveAssignmentRequest) =>
  rosterPost<RemoveAssignmentResponse>(`/roster/assignments/${assignmentId}/remove`, body);

/** #31 */
export const createForecastRun = (body: ForecastRunRequest) =>
  rosterPost<ForecastRunCreated>("/roster/assignments/forecast/runs", body);

/** #32 */
export const getForecastRun = (runId: number) => rosterGet<ForecastRun>(`/roster/assignments/forecast/runs/${runId}`);

/** #33 */
export const getAssignConfirmations = (q: AssignConfirmationsQuery) =>
  rosterGet<AssignConfirmations>(`/roster/assign-confirmations${toQuery({ ...q })}`);

/** #34 */
export const getAssignConfirmation = (blockId: number) =>
  rosterGet<AssignConfirmationDetail>(`/roster/assign-confirmations/${blockId}`);

/** #35 */
export const confirmAssignBlock = (blockId: number, body: ConfirmBlockRequest) =>
  rosterPost<ConfirmBlockResponse>(`/roster/assign-confirmations/${blockId}/confirm`, body);

// ── Changes and acknowledgement (§8) ───────────────────────

/** #36 · paged */
export async function searchAssignmentChanges(body: AssignmentChangeSearchRequest): Promise<AssignmentChangePage> {
  const env = await rosterRequest<AssignmentChange[]>("POST", "/roster/assignment-changes/search", body);
  return {
    items: env.responseData,
    page: env.page ?? body.page ?? 1,
    perPage: env.perPage ?? body.perPage ?? 50,
    total: env.total ?? env.responseData.length,
  };
}

/** #37 */
export const markChangeNotified = (changeId: number, body: MarkNotifiedRequest) =>
  rosterPost<AssignmentChange>(`/roster/assignment-changes/${changeId}/mark-notified`, body);

/** #38 */
export const acknowledgeChange = (changeId: number, body: AcknowledgeRequest) =>
  rosterPost<AcknowledgeResponse>(`/roster/assignment-changes/${changeId}/acknowledge`, body);

// ── #40 saved views ────────────────────────────────────────

export const getSavedViews = (scope?: SavedViewScope) => rosterGet<SavedView[]>(`/roster/saved-views${toQuery({ scope })}`);

export const saveSavedView = (body: SavedViewInput) => rosterPost<SavedView>("/roster/saved-views", body);

export const deleteSavedView = (viewId: number) => rosterDelete<{ viewId: number }>(`/roster/saved-views/${viewId}`);
