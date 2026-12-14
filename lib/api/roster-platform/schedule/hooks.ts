/**
 * React Query hooks for the Work Schedule and Draft & Publish. Every real (non-dryRun) write
 * invalidates the whole ["roster", "schedule"] tree: one cell moves hours, coverage and versions.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { flightKeys } from "../flight-roster/hooks";
import * as api from "./api";
import type { AckStatus, ChangeLogRequest, GridRequest, PeriodSearchRequest, RotationSearch, SummaryRequest } from "./types";

export const scheduleKeys = { all: ["roster", "schedule"] as const };
const key = (...parts: unknown[]) => [...scheduleKeys.all, ...parts];

export const useGrid = (req: GridRequest, enabled = true) =>
  useQuery({
    queryKey: key("grid", req),
    queryFn: () => api.getGrid(req),
    enabled: enabled && !!req.stationCode,
    // Keep the old rows while paging dates, but never show another station's rows
    placeholderData: (prev) => (prev?.stationCode === req.stationCode ? prev : undefined),
    refetchOnWindowFocus: true,
  });
export const useDayDetail = (station: string, date: string | null) => useQuery({ queryKey: key("day", station, date), queryFn: () => api.getDayDetail(station, date!), enabled: !!station && !!date });
export const useCellOptions = (p: number | null, staffId: number, date: string) =>
  useQuery({ queryKey: key("options", p, staffId, date), queryFn: () => api.getCellOptions(p!, staffId, date), enabled: !!p, staleTime: 0 });
export const useCellCandidates = (p: number, staffId: number, date: string) => useQuery({ queryKey: key("candidates", p, staffId, date), queryFn: () => api.getCellCandidates(p, staffId, date) });
export const useScheduleViews = () => useQuery({ queryKey: key("views"), queryFn: api.getScheduleViews });
export const useChangeLog = (p: number | null, req: ChangeLogRequest) => useQuery({ queryKey: key("log", p, req), queryFn: () => api.searchChangeLog(p!, req), enabled: !!p });
export const useTrainingBookings = (stationCode: string, staffId: number, from: string, to: string) =>
  useQuery({ queryKey: key("bookings", stationCode, staffId, from, to), queryFn: () => api.searchTrainingBookings({ stationCode, from, to, staffIds: [staffId], statuses: ["PENDING", "CONFIRMED"] }) });
export const useRotations = (req: RotationSearch, enabled = true) => useQuery({ queryKey: key("rotations", req), queryFn: () => api.searchRotations(req), enabled: enabled && !!req.stationCode });
export const useSummary = (req: SummaryRequest) => useQuery({ queryKey: key("summary", req), queryFn: () => api.getSummary(req), enabled: !!req.stationCode, placeholderData: keepPreviousData });
export const useExportJob = (id: number | null) =>
  useQuery({
    queryKey: ["roster", "export", id],
    queryFn: () => api.getExport(id!),
    enabled: !!id,
    refetchInterval: (q) => (q.state.status !== "error" && ["QUEUED", "RUNNING", undefined].includes(q.state.data?.status) ? 2000 : false),
  });
export const useCalendarFeed = (enabled: boolean) => useQuery({ queryKey: key("feed"), queryFn: api.getCalendarFeed, enabled });

export const usePeriods = (req: PeriodSearchRequest) => useQuery({ queryKey: key("periods", req), queryFn: () => api.searchPeriods(req), placeholderData: keepPreviousData });
export const usePeriod = (p: number | null | undefined) => useQuery({ queryKey: key("period", p), queryFn: () => api.getPeriod(p!), enabled: !!p });
export const useVersions = (p: number) => useQuery({ queryKey: key("versions", p), queryFn: () => api.getVersions(p) });
export const useCompare = (p: number, base: number, target: number, enabled = true) =>
  useQuery({ queryKey: key("compare", p, base, target), queryFn: () => api.compareVersions(p, base, target), enabled: enabled && base > 0 && base !== target });
export const useChecklist = (p: number, versionNo: number, enabled = true) => useQuery({ queryKey: key("checklist", p, versionNo), queryFn: () => api.getChecklist(p, versionNo), enabled });
export const useAcks = (p: number, statuses: AckStatus[], enabled = true) => useQuery({ queryKey: key("acks", p, statuses), queryFn: () => api.searchAcks(p, statuses), enabled });
export const useProposals = (p: number, enabled = true) => useQuery({ queryKey: key("proposals", p), queryFn: () => api.getProposals(p), enabled });
export const useShiftEditSummary = (station: string, date: string, shiftCode: string, enabled: boolean) =>
  useQuery({ queryKey: key("shift-edits", station, date, shiftCode), queryFn: () => api.getShiftEditSummary(station, date, shiftCode), enabled });

/**
 * One mutation for any write: useScheduleWrite(() => api.changeCells(...)).
 * Pass `dryRun: true` in the variables of a check so nothing is reloaded.
 */
export function useScheduleWrite<V, R>(fn: (vars: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (_res, vars) => {
      if ((vars as { dryRun?: boolean } | undefined)?.dryRun) return;
      void qc.invalidateQueries({ queryKey: scheduleKeys.all });
      void qc.invalidateQueries({ queryKey: flightKeys.all });
    },
  });
}
