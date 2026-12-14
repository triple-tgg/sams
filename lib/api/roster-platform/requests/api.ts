/** Requests & events and My Work endpoints. Numbers are the ones in api-spec/03 §2. */
import { rosterGet, rosterPost, toQuery } from "../common/client";
import { registerMockLoader } from "../common/mockServer";
import type { Reason } from "../common/types";
import type * as T from "./types";

registerMockLoader(() => import("./mock"));

const req = (id: number) => `/roster/requests/${id}`;

// #1–#6 inbox
export const searchRequests = (body: T.RequestSearch) => rosterPost<T.RequestSearchResult>("/roster/requests/search", { page: 1, perPage: 100, ...body });
export const getRequest = (id: number) => rosterGet<T.RequestDetail>(req(id));
export const approveRequest = (id: number, body: T.CheckedBody) => rosterPost<T.CheckedResponse>(`${req(id)}/approve`, body);
export const rejectRequest = (id: number, body: { rowVersion: number; reason: Reason }) => rosterPost<unknown>(`${req(id)}/reject`, body);
export const cancelRequest = (id: number, body: { rowVersion: number; reason: Reason }) => rosterPost<unknown>(`${req(id)}/cancel`, body);

// #7–#8 leave
export const getLeaveImpact = (leaveRef: string, refresh = false) => rosterGet<T.LeaveImpact>(`/roster/leaves/${encodeURIComponent(leaveRef)}/impact${toQuery({ refresh: refresh || undefined })}`);
export const shareLeaveImpact = (leaveRef: string, note: string) => rosterPost<{ notificationIds: number[] }>(`/roster/leaves/${encodeURIComponent(leaveRef)}/impact/share`, { note });

// #10–#12 swap
export const getSwapCandidates = (body: { staffId: number; date: string; targetDateFrom: string; targetDateTo: string; sameQualificationOnly: boolean }) =>
  rosterPost<{ items: T.SwapCandidate[] }>("/roster/requests/swaps/candidates", body);
export const createSwap = (body: T.SwapCreate) => rosterPost<T.SwapCreateResponse>("/roster/requests/swaps", body);
export const respondSwap = (id: number, body: { rowVersion: number; decision: "ACCEPTED" | "DECLINED"; text?: string }) => rosterPost<{ autoApproved: boolean }>(`${req(id)}/respond`, body);

// #15–#20 open shift
export const createOpenShift = (body: T.OpenShiftCreate) => rosterPost<T.OpenShiftCreateResponse>("/roster/requests/open-shifts", body);
export const getCandidates = (id: number, includeIneligible: boolean) => rosterGet<T.CandidateList>(`${req(id)}/candidates${toQuery({ includeIneligible })}`);
export const getCalloutCandidates = (id: number) => rosterGet<T.CalloutCandidateList>(`${req(id)}/candidates`);
export const offerShift = (id: number, mode: "ALL_ELIGIBLE" | "REMIND") => rosterPost<{ offeredCount: number }>(`${req(id)}/offer`, { mode, staffIds: [] });
export const claimShift = (id: number, decision: "INTERESTED" | "DECLINED" | "WITHDRAW") => rosterPost<{ result: "INTEREST_RECORDED" | "ASSIGNED" | "DECLINED" }>(`${req(id)}/claim`, { decision });
export const assignShift = (id: number, body: T.CheckedBody & { staffId: number }) => rosterPost<T.CheckedResponse>(`${req(id)}/assign`, body);
export const closeRequest = (id: number, body: { rowVersion: number; reason: Reason; fallback?: "NONE" | "CREATE_OT" | "OPEN_URGENT_EVENT"; outcome?: T.CalloutOutcome }) =>
  rosterPost<{ followUpRequestId?: number }>(`${req(id)}/close`, body);

// #21–#23 OT
export const createOt = (body: T.OtCreate) => rosterPost<T.CheckedResponse>("/roster/requests/ot", body);
export const confirmActualOt = (items: T.OtActualItem[]) => rosterPost<{ results: { requestId: number; ok: boolean; errorCode?: string }[] }>("/roster/requests/ot/actuals/confirm", { items });
export const exportOt = (id: number) => rosterPost<{ exportStatus: string }>(`${req(id)}/export-human-os`, { force: false });

// #24–#28 urgent events and schedule changes
export const createUrgent = (body: T.UrgentCreate) => rosterPost<{ request: T.RosterRequest }>("/roster/requests/urgent-events", body);
export const callPeople = (id: number, body: T.CallBody) => rosterPost<T.CheckedResponse>(`${req(id)}/call`, body);
export const saveProgress = (id: number, body: { staffId: number; event: T.ProgressEvent; text?: string }) => rosterPost<unknown>(`${req(id)}/progress`, body);
export const applySuggestion = (id: number, suggestionId: string, body: T.CheckedBody) => rosterPost<{ applied: boolean; checkResult: T.CheckedResponse["checkResult"]; createdRequestIds: number[] }>(`${req(id)}/suggestions/${suggestionId}/apply`, body);
export const createScheduleChange = (body: T.ScheduleChangeCreate) => rosterPost<T.CheckedResponse>("/roster/requests/schedule-changes", body);

// #29–#39 My Work
export const getMyWork = () => rosterGet<T.MyWork>("/roster/me/work");
export const getMyRoster = (from: string, to: string) => rosterGet<T.MyRoster>(`/roster/me/roster${toQuery({ from, to })}`);
export const ackRoster = (periodId: number, version: number) => rosterPost<unknown>(`/roster/me/roster-periods/${periodId}/acknowledge`, { version });
export const reportProblem = (periodId: number, body: { version: number; dates: string[]; category: T.ProblemCategory; text: string }) => rosterPost<unknown>(`/roster/me/roster-periods/${periodId}/problems`, body);
export const getMyOpenShifts = () => rosterGet<{ items: T.MyOpenShift[] }>("/roster/me/open-shifts");
export const searchMyNotifications = () => rosterPost<{ items: T.MyNotification[] }>("/roster/me/notifications/search", { unreadOnly: false, ackPendingOnly: false, page: 1, perPage: 30 });
export const readNotification = (id: number) => rosterPost<unknown>(`/roster/me/notifications/${id}/read`);
export const ackNotification = (id: number, response: "ACK" | "DECLINE", text?: string) => rosterPost<unknown>(`/roster/me/notifications/${id}/acknowledge`, { response, text });
export const getMyCalendar = () => rosterGet<T.CalendarSubscription>("/roster/me/calendar-subscription");
export const rotateMyCalendar = () => rosterPost<T.CalendarSubscription>("/roster/me/calendar-subscription/rotate", { includes: ["SHIFTS", "TRAINING", "FLIGHTS_CONFIRMED"] });

// #43–#44 LINE messages sent by hand
export const renderMessage = (requestId: number, recipientIds: number[]) =>
  rosterPost<{ messages: { recipientId: number; text: string }[] }>("/roster/notifications/render-message", { template: "CALLOUT", relatedEntity: { entity: "RosterRequest", entityId: requestId }, recipientIds });
export const recordManualDelivery = (requestId: number, recipientIds: number[], text: string) =>
  rosterPost<unknown>("/roster/notifications/manual-deliveries", { channel: "LINE", template: "CALLOUT", relatedEntity: { entity: "RosterRequest", entityId: requestId }, recipientIds, sentAt: new Date().toISOString(), text });
