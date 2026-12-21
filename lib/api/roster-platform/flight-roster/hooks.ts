/**
 * React Query hooks for the Flight Roster + Today / Ops API.
 * Keys live under ["roster", "flights", ...]. Every non-dryRun write invalidates the whole
 * flights tree, because one assignment change moves numbers in every view (day, week,
 * board, Today, people, confirmations).
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import * as api from "./api";
import type {
  AcknowledgeRequest,
  AddAssignmentRequest,
  ApplySolverProposalRequest,
  AssignConfirmationsQuery,
  AssignmentChangeSearchRequest,
  AttachThfRequest,
  CancelDayExceptionRequest,
  CandidatesRequest,
  ConfirmBlockRequest,
  ConfirmServiceProposalRequest,
  CreateAdHocFlightRequest,
  DayExceptionRequest,
  DetachThfRequest,
  FlightExportRequest,
  FlightFilter,
  FlightSearchRequest,
  ForecastRunRequest,
  MarkNotifiedRequest,
  OpsChangesQuery,
  OpsUpdateRequest,
  PeopleViewRequest,
  RealtimeBoardRequest,
  ReassignRequest,
  RejectServiceProposalRequest,
  RemoveAssignmentRequest,
  SavedViewInput,
  SavedViewScope,
  ShareLinkRequest,
  SolverProposalsRequest,
  SwapRequest,
  TodayQuery,
  UrgentCandidatesRequest,
  WeekSummaryRequest,
  WeekViewRequest,
} from "./types";

/** Spec §8.4: Today, all-stations and the realtime board refresh every 60 s (paused while the tab is hidden) */
export const OPS_POLL_MS = 60 * 1000;

export const flightKeys = {
  all: ["roster", "flights"] as const,
  today: (q: TodayQuery) => ["roster", "flights", "today", q.stationCode, q.date ?? null] as const,
  todayActions: (stationCode: string) => ["roster", "flights", "today-actions", stationCode] as const,
  allStations: (date?: string) => ["roster", "flights", "all-stations", date ?? null] as const,
  opsChanges: (q: OpsChangesQuery) => ["roster", "flights", "ops-changes", q] as const,
  search: (body: FlightSearchRequest) => ["roster", "flights", "search", body] as const,
  dayView: (filter: FlightFilter) => ["roster", "flights", "day-view", filter] as const,
  weekView: (body: WeekViewRequest) => ["roster", "flights", "week-view", body] as const,
  board: (body: RealtimeBoardRequest) => ["roster", "flights", "realtime-board", body] as const,
  stationSummary: (filter: FlightFilter) => ["roster", "flights", "station-summary", filter] as const,
  people: (body: PeopleViewRequest) => ["roster", "flights", "people-view", body] as const,
  facets: (filter: FlightFilter) => ["roster", "flights", "facets", filter] as const,
  weekSummary: (body: WeekSummaryRequest) => ["roster", "flights", "week-summary", body] as const,
  detail: (flightId: number) => ["roster", "flights", "detail", flightId] as const,
  thfCandidates: (flightId: number) => ["roster", "flights", "thf-candidates", flightId] as const,
  candidates: (segmentId: number, body: CandidatesRequest) => ["roster", "flights", "candidates", segmentId, body] as const,
  urgentCandidates: (segmentId: number, body: UrgentCandidatesRequest) =>
    ["roster", "flights", "urgent-candidates", segmentId, body] as const,
  solverProposals: (flightId: number, body: SolverProposalsRequest) =>
    ["roster", "flights", "solver-proposals", flightId, body] as const,
  forecastRun: (runId: number) => ["roster", "flights", "forecast-run", runId] as const,
  confirmations: (q: AssignConfirmationsQuery) => ["roster", "flights", "assign-confirmations", q.stationCode, q.teamId ?? null] as const,
  confirmation: (blockId: number) => ["roster", "flights", "assign-confirmation", blockId] as const,
  changes: (body: AssignmentChangeSearchRequest) => ["roster", "flights", "assignment-changes", body] as const,
  savedViews: (scope?: SavedViewScope) => ["roster", "flights", "saved-views", scope ?? null] as const,
};

const invalidateFlights = (qc: QueryClient) => qc.invalidateQueries({ queryKey: flightKeys.all });

/** Invalidate only when the write really happened (a dryRun changes nothing) */
const afterWrite = (qc: QueryClient) => (_data: unknown, variables: { dryRun?: boolean } | { body: { dryRun?: boolean } }) => {
  const dryRun = "body" in variables ? variables.body.dryRun : variables.dryRun;
  if (!dryRun) return invalidateFlights(qc);
};

interface QueryOpts {
  enabled?: boolean;
}

// ── Today / Ops reads ──────────────────────────────────────

/** #1 · polls every 60 s */
export const useOpsToday = (q: TodayQuery, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.today(q),
    queryFn: () => api.getOpsToday(q),
    enabled: (opts.enabled ?? true) && !!q.stationCode,
    refetchInterval: OPS_POLL_MS,
  });

/** #2 · polls every 60 s */
export const useOpsTodayActions = (stationCode: string | null | undefined, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.todayActions(stationCode ?? ""),
    queryFn: () => api.getOpsTodayActions(stationCode!),
    enabled: (opts.enabled ?? true) && !!stationCode,
    refetchInterval: OPS_POLL_MS,
  });

/** #3 · polls every 60 s */
export const useOpsAllStations = (date?: string, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.allStations(date),
    queryFn: () => api.getOpsAllStations(date),
    enabled: opts.enabled ?? true,
    refetchInterval: OPS_POLL_MS,
  });

/** #41 · light "has anything changed" check; pass `since` = the dataVersion you hold */
export const useOpsChanges = (q: OpsChangesQuery, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.opsChanges(q),
    queryFn: () => api.getOpsChanges(q),
    enabled: (opts.enabled ?? true) && !!q.since,
    refetchInterval: OPS_POLL_MS,
  });

// ── Flight list reads ──────────────────────────────────────

/** #4 */
export const useFlightSearch = (body: FlightSearchRequest, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.search(body),
    queryFn: () => api.searchFlights(body),
    enabled: opts.enabled ?? true,
    placeholderData: keepPreviousData,
  });

/** #5 · pass `poll: true` when the day shown is today (spec §8.4) */
export const useDayView = (filter: FlightFilter, opts: QueryOpts & { poll?: boolean } = {}) =>
  useQuery({
    queryKey: flightKeys.dayView(filter),
    queryFn: () => api.getDayView({ filter }),
    enabled: opts.enabled ?? true,
    placeholderData: keepPreviousData,
    refetchInterval: opts.poll ? OPS_POLL_MS : false,
  });

/** #6 · no polling (load on open / refresh) */
export const useWeekView = (body: WeekViewRequest, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.weekView(body),
    queryFn: () => api.getWeekView(body),
    enabled: opts.enabled ?? true,
    placeholderData: keepPreviousData,
  });

/** #7 · polls every 60 s */
export const useRealtimeBoard = (body: RealtimeBoardRequest, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.board(body),
    queryFn: () => api.getRealtimeBoard(body),
    enabled: opts.enabled ?? true,
    placeholderData: keepPreviousData,
    refetchInterval: OPS_POLL_MS,
  });

/** #8 */
export const useStationSummary = (filter: FlightFilter, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.stationSummary(filter),
    queryFn: () => api.getStationSummary({ filter }),
    enabled: opts.enabled ?? true,
    placeholderData: keepPreviousData,
  });

/** #9 */
export const usePeopleView = (body: PeopleViewRequest, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.people(body),
    queryFn: () => api.getPeopleView(body),
    enabled: opts.enabled ?? true,
    placeholderData: keepPreviousData,
  });

/** #10 */
export const useFlightFacets = (filter: FlightFilter, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.facets(filter),
    queryFn: () => api.getFlightFacets({ filter }),
    enabled: opts.enabled ?? true,
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  });

/** #12 */
export const useWeekSummary = (body: WeekSummaryRequest, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.weekSummary(body),
    queryFn: () => api.getWeekSummary(body),
    enabled: (opts.enabled ?? true) && !!body.stationCode,
  });

/** #11 */
export const useExportFlights = () => useMutation({ mutationFn: (body: FlightExportRequest) => api.exportFlights(body) });

/** #13 */
export const useCreateShareLink = () => useMutation({ mutationFn: (body: ShareLinkRequest) => api.createWeekSummaryShareLink(body) });

// ── Flight detail and ops edits ────────────────────────────

/** #14 */
export const useFlightDetail = (flightId: number | null | undefined, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.detail(flightId ?? 0),
    queryFn: () => api.getFlightDetail(flightId!),
    enabled: (opts.enabled ?? true) && !!flightId,
  });

/** #15 · dryRun first to show the recheck, then the real call */
export const useUpdateFlightOps = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ flightId, body }: { flightId: number; body: OpsUpdateRequest }) => api.updateFlightOps(flightId, body),
    onSuccess: afterWrite(qc),
  });
};

/** #16 */
export const useCreateDayException = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (body: DayExceptionRequest) => api.createDayException(body), onSuccess: afterWrite(qc) });
};

/** #17 */
export const useCancelDayException = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: CancelDayExceptionRequest }) => api.cancelDayException(id, body),
    onSuccess: () => invalidateFlights(qc),
  });
};

/** #18 */
export const useThfCandidates = (flightId: number | null | undefined, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.thfCandidates(flightId ?? 0),
    queryFn: () => api.getThfCandidates(flightId!),
    enabled: (opts.enabled ?? true) && !!flightId,
  });

/** #19 */
export const useAttachThf = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ flightId, body }: { flightId: number; body: AttachThfRequest }) => api.attachThf(flightId, body),
    onSuccess: () => invalidateFlights(qc),
  });
};

/** #20 */
export const useDetachThf = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ flightId, body }: { flightId: number; body: DetachThfRequest }) => api.detachThf(flightId, body),
    onSuccess: () => invalidateFlights(qc),
  });
};

/** #21 */
export const useConfirmServiceProposal = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ proposalId, body }: { proposalId: number; body: ConfirmServiceProposalRequest }) =>
      api.confirmServiceProposal(proposalId, body),
    onSuccess: () => invalidateFlights(qc),
  });
};

/** #22 */
export const useRejectServiceProposal = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ proposalId, body }: { proposalId: number; body: RejectServiceProposalRequest }) =>
      api.rejectServiceProposal(proposalId, body),
    onSuccess: () => invalidateFlights(qc),
  });
};

/** #39 */
export const useCreateAdHocFlight = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (body: CreateAdHocFlightRequest) => api.createAdHocFlight(body), onSuccess: () => invalidateFlights(qc) });
};

// ── Staffing ───────────────────────────────────────────────

/** #23 · a read (no audit) */
export const useSegmentCandidates = (segmentId: number | null | undefined, body: CandidatesRequest, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.candidates(segmentId ?? 0, body),
    queryFn: () => api.getSegmentCandidates(segmentId!, body),
    enabled: (opts.enabled ?? true) && !!segmentId,
  });

/** #24 */
export const useUrgentCandidates = (
  segmentId: number | null | undefined,
  body: UrgentCandidatesRequest,
  opts: QueryOpts = {},
) =>
  useQuery({
    queryKey: flightKeys.urgentCandidates(segmentId ?? 0, body),
    queryFn: () => api.getUrgentCandidates(segmentId!, body),
    enabled: (opts.enabled ?? true) && !!segmentId,
  });

/** #25 · proposals expire, so they are never cached for long */
export const useSolverProposals = (flightId: number | null | undefined, body: SolverProposalsRequest = {}, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.solverProposals(flightId ?? 0, body),
    queryFn: () => api.createSolverProposals(flightId!, body),
    enabled: (opts.enabled ?? true) && !!flightId,
    staleTime: 0,
    gcTime: 60 * 1000,
  });

/** #26 */
export const useApplySolverProposal = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ proposalId, body }: { proposalId: number; body: ApplySolverProposalRequest }) =>
      api.applySolverProposal(proposalId, body),
    onSuccess: afterWrite(qc),
  });
};

/** #27 */
export const useAddAssignment = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (body: AddAssignmentRequest) => api.addAssignment(body), onSuccess: afterWrite(qc) });
};

/** #28 */
export const useReassignAssignment = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ assignmentId, body }: { assignmentId: number; body: ReassignRequest }) =>
      api.reassignAssignment(assignmentId, body),
    onSuccess: afterWrite(qc),
  });
};

/** #29 */
export const useSwapAssignments = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (body: SwapRequest) => api.swapAssignments(body), onSuccess: afterWrite(qc) });
};

/** #30 */
export const useRemoveAssignment = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ assignmentId, body }: { assignmentId: number; body: RemoveAssignmentRequest }) =>
      api.removeAssignment(assignmentId, body),
    onSuccess: afterWrite(qc),
  });
};

/** #31 */
export const useCreateForecastRun = () =>
  useMutation({ mutationFn: (body: ForecastRunRequest) => api.createForecastRun(body) });

/** #32 · polls every 3 s until DONE / FAILED, then refreshes the flight views */
export const useForecastRun = (runId: number | null | undefined) => {
  const qc = useQueryClient();
  return useQuery({
    queryKey: flightKeys.forecastRun(runId ?? 0),
    queryFn: async () => {
      const run = await api.getForecastRun(runId!);
      if (run.status === "DONE") void qc.invalidateQueries({ queryKey: [...flightKeys.all, "day-view"] });
      return run;
    },
    enabled: !!runId,
    refetchInterval: (query) => (query.state.data && ["DONE", "FAILED"].includes(query.state.data.status) ? false : 3000),
  });
};

/** #33 · also feeds the "Confirm assign" tab badge */
export const useAssignConfirmations = (q: AssignConfirmationsQuery, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.confirmations(q),
    queryFn: () => api.getAssignConfirmations(q),
    enabled: (opts.enabled ?? true) && !!q.stationCode && q.stationCode !== "ALL",
  });

/** #34 */
export const useAssignConfirmation = (blockId: number | null | undefined, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.confirmation(blockId ?? 0),
    queryFn: () => api.getAssignConfirmation(blockId!),
    enabled: (opts.enabled ?? true) && !!blockId,
  });

/** #35 */
export const useConfirmAssignBlock = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ blockId, body }: { blockId: number; body: ConfirmBlockRequest }) => api.confirmAssignBlock(blockId, body),
    onSuccess: () => invalidateFlights(qc),
  });
};

// ── Changes / acknowledgement ──────────────────────────────

/** #36 */
export const useAssignmentChanges = (body: AssignmentChangeSearchRequest, opts: QueryOpts = {}) =>
  useQuery({
    queryKey: flightKeys.changes(body),
    queryFn: () => api.searchAssignmentChanges(body),
    enabled: (opts.enabled ?? true) && !!body.stationCode,
    refetchInterval: OPS_POLL_MS,
  });

/** #37 */
export const useMarkChangeNotified = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ changeId, body }: { changeId: number; body: MarkNotifiedRequest }) => api.markChangeNotified(changeId, body),
    onSuccess: () => invalidateFlights(qc),
  });
};

/** #38 */
export const useAcknowledgeChange = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ changeId, body }: { changeId: number; body: AcknowledgeRequest }) => api.acknowledgeChange(changeId, body),
    onSuccess: () => invalidateFlights(qc),
  });
};

// ── #40 saved views ────────────────────────────────────────

export const useSavedViews = (scope?: SavedViewScope, opts: QueryOpts = {}) =>
  useQuery({ queryKey: flightKeys.savedViews(scope), queryFn: () => api.getSavedViews(scope), enabled: opts.enabled ?? true });

export const useSaveSavedView = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SavedViewInput) => api.saveSavedView(body),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...flightKeys.all, "saved-views"] }),
  });
};

export const useDeleteSavedView = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (viewId: number) => api.deleteSavedView(viewId),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...flightKeys.all, "saved-views"] }),
  });
};
