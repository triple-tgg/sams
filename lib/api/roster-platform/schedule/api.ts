/**
 * Work Schedule and Draft & Publish endpoints. Numbers are the ones in api-spec/02 §3.
 */
import { rosterDelete, rosterGet, rosterPost, rosterPut, toQuery } from "../common/client";
import { registerMockLoader } from "../common/mockServer";
import type { Reason } from "../common/types";
import type * as T from "./types";

// Saved views are answered by the Flight Roster mock (one endpoint for both screens)
registerMockLoader(() => import("../flight-roster/mock"));
registerMockLoader(() => import("./mock"));

const period = (id: number) => `/roster/periods/${id}`;
const cell = (p: number, staffId: number, date: string) => `${period(p)}/cells/${staffId}/${date}`;

// #1–#8 read
export const getGrid = (body: T.GridRequest) => rosterPost<T.RosterGridView>("/roster/grid", body);
export const getDayDetail = (stationCode: string, date: string) => rosterGet<T.DayDetail>(`/roster/grid/day-detail${toQuery({ stationCode, date, versionSelector: "WORKING" })}`);
export const getCellOptions = (p: number, staffId: number, date: string) => rosterGet<T.CellOptions>(`${cell(p, staffId, date)}/options`);
export const getCellCandidates = (p: number, staffId: number, date: string) => rosterGet<T.CellCandidates>(`${cell(p, staffId, date)}/candidates?limit=10`);
export const getScheduleViews = () => rosterGet<T.ScheduleSavedView[]>("/roster/saved-views?screen=ROSTER_GRID");
export const createScheduleView = (body: T.ScheduleSavedViewInput) => rosterPost<T.ScheduleSavedView>("/roster/saved-views", body);
export const updateScheduleView = (viewId: number, body: T.ScheduleSavedViewInput) => rosterPut<T.ScheduleSavedView>(`/roster/saved-views/${viewId}`, body);
export const deleteScheduleView = (viewId: number) => rosterDelete<unknown>(`/roster/saved-views/${viewId}`);

// #9–#13 edit
export const changeCells = (p: number, body: T.CellChangesRequest) => rosterPost<T.CellChangesResponse>(`${period(p)}/cell-changes`, body);
export const swapCells = (p: number, body: T.SwapRequest) => rosterPost<T.SwapResponse>(`${period(p)}/swaps`, body);
export const lockCells = (p: number, body: T.CellLocksRequest) => rosterPost<{ cells: T.GridCell[]; lockedCellCountInPeriod: number }>(`${period(p)}/cell-locks`, body);
export function importCsv(p: number, file: File, options: T.ImportOptions) {
  const form = new FormData();
  form.append("file", file);
  form.append("options", JSON.stringify(options));
  return rosterPost<T.ImportResult>(`${period(p)}/imports`, form);
}
export const searchChangeLog = (p: number, body: T.ChangeLogRequest) => rosterPost<T.ChangeLogItem[]>(`${period(p)}/change-log/search`, body);

// #14–#23 training and rotation
export const searchTrainingBookings = (body: { stationCode: string; from: string; to: string; staffIds: number[]; statuses: string[] }) =>
  rosterPost<T.TrainingBooking[]>("/roster/training-bookings/search", body);
export const bookTraining = (body: T.TrainingBookingRequest) => rosterPost<T.TrainingWriteResponse>("/roster/training-bookings", body);
export const cancelTrainingBooking = (id: number, body: { reason: Reason; rowVersion: number }) => rosterPost<T.TrainingBooking>(`/roster/training-bookings/${id}/cancel`, body);
export const createTrainingBlock = (body: T.TrainingBlockRequest) => rosterPost<T.TrainingWriteResponse>("/roster/training-blocks", body);
export const deleteTrainingBlock = (id: number) => rosterDelete<unknown>(`/roster/training-blocks/${id}`);
export const searchRotations = (body: T.RotationSearch) => rosterPost<T.Rotation[]>("/roster/rotations/search", body);
export const createRotation = (body: T.RotationRequest) => rosterPost<T.RotationResponse>("/roster/rotations", body);
export const updateRotation = (id: number, body: { startDate: string; endDate: string; rowVersion: number }) => rosterPut<T.Rotation>(`/roster/rotations/${id}`, body);
export const cancelRotation = (id: number, body: { reason: Reason; rowVersion: number }) => rosterPost<T.Rotation>(`/roster/rotations/${id}/cancel`, body);

// #24–#28 summary and export
export const getSummary = (body: T.SummaryRequest) => rosterPost<T.RosterSummary>("/roster/summary", body);
export const createExport = (body: T.ExportRequest) => rosterPost<T.ExportJob>("/roster/exports", body);
export const getExport = (id: number) => rosterGet<T.ExportJob>(`/roster/exports/${id}`);
export const getCalendarFeed = () => rosterGet<T.CalendarFeed>("/roster/calendar-feeds/me");
export const resetCalendarFeed = () => rosterPost<T.CalendarFeed>("/roster/calendar-feeds/me/rotate", {});

// #40–#55 draft and publish
export const searchPeriods = (body: T.PeriodSearchRequest) => rosterPost<T.PeriodSearchResult>("/roster/periods/search", body);
export const createPeriod = (body: T.CreatePeriodRequest) => rosterPost<T.PeriodDetail>("/roster/periods", body);
export const getPeriod = (p: number) => rosterGet<T.PeriodDetail>(period(p));
export const getVersions = (p: number) => rosterGet<T.RosterVersion[]>(`${period(p)}/versions`);
export const compareVersions = (p: number, base: number, target: number) => rosterGet<T.VersionCompare>(`${period(p)}/versions/compare${toQuery({ base, target, includeCells: true })}`);
export const newVersion = (p: number, body: T.NewVersionRequest) => rosterPost<T.RosterVersion>(`${period(p)}/versions`, body);
export const getChecklist = (p: number, versionNo: number) => rosterGet<T.PublishChecklist>(`${period(p)}/publish-checklist${toQuery({ versionNo })}`);
export const submitPeriod = (p: number, body: T.SubmitRequest) => rosterPost<T.RosterPeriod>(`${period(p)}/submit`, body);
export const approvePeriod = (p: number, body: { versionNo: number; comment?: string }) => rosterPost<T.RosterPeriod>(`${period(p)}/approve`, body);
export const rejectPeriod = (p: number, body: { versionNo: number; reason: Reason }) => rosterPost<T.RosterPeriod>(`${period(p)}/reject`, body);
export const publishPeriod = (p: number, body: { versionNo: number; expectedVersionNo: number; notify: boolean }) => rosterPost<T.PublishResponse>(`${period(p)}/publish`, body);
export const searchAcks = (p: number, statuses: T.AckStatus[] = []) => rosterPost<T.AckSearchResult>(`${period(p)}/acknowledgements/search`, { statuses, teamIds: [], page: 1, perPage: 200 });
export const remindAcks = (p: number, staffIds: number[] = []) => rosterPost<{ remindedCount: number }>(`${period(p)}/acknowledgements/remind`, { staffIds });
export const getShiftEditSummary = (stationCode: string, date: string, shiftCode: string) =>
  rosterGet<T.ShiftEditSummary>(`/roster/shift-edit-summaries${toQuery({ stationCode, date, shiftCode })}`);

// #56–#58 Human OS, phase 1
export const pullHumanOs = (p: number) => rosterPost<T.HumanOsPullResult>(`${period(p)}/human-os/pull`, { keepProposals: true });
export const getProposals = (p: number) => rosterGet<T.HumanOsProposals>(`${period(p)}/human-os/proposals`);
export const sendProposals = (p: number) => rosterPost<{ sentCount: number }>(`${period(p)}/human-os/proposals/send`, { proposalIds: [], channel: "API" });
