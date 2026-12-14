/** Report and audit endpoints. R-nn = the row in api-spec/06 §1.1. */
import { rosterDelete, rosterGet, rosterPost, rosterPut, rosterRequest, toQuery } from "../common/client";
import { registerMockLoader } from "../common/mockServer";
import type { ExportJob } from "../schedule/types";
import type * as T from "./types";

registerMockLoader(() => import("./mock"));

const r = "/roster/reports";
const paged = async <R>(path: string, body: object) => {
  const res = await rosterRequest<R[]>("POST", path, body);
  return { items: res.responseData, total: res.total ?? res.responseData.length };
};

export const getCoverage = (f: T.ReportFilter) => rosterPost<T.CoverageReport>(`${r}/coverage-sla`, f); // R-01
export const getOt = (f: T.ReportFilter) => rosterPost<T.OtReport>(`${r}/ot-hours`, { ...f, topN: 10 }); // R-02
export const getOtByPerson = async (f: T.ReportFilter, page: number, perPage: number) => {
  const res = await rosterRequest<T.OtByPerson>("POST", `${r}/ot-by-person`, { ...f, page, perPage, sort: [{ field: "otTotalMin", dir: "desc" }] }); // R-03
  return { ...res.responseData, total: res.total ?? res.responseData.rows.length };
};
export const getOtPerson = (id: number, from: string, to: string) => rosterGet<T.OtPersonDetail>(`${r}/ot-by-person/${id}${toQuery({ from, to })}`); // R-04
export const getPayCycles = (countryCode: string, year: number) => rosterGet<T.PayCycle[]>(`/roster/pay-cycles${toQuery({ countryCode, year })}`); // R-05
export const previewPayroll = (body: T.PayrollRequest) => rosterPost<T.PayrollPreview>(`${r}/hr-payroll/preview`, body); // R-06
export const getFairness = (f: T.ReportFilter) => rosterPost<T.FairnessReport>(`${r}/fairness`, f); // R-07
export const getFatigue = (f: T.ReportFilter) => rosterPost<T.FatigueReport>(`${r}/fatigue`, f); // R-08
export const searchFatigueEvents = (f: T.ReportFilter, type: T.FatigueEventType, page: number, perPage: number) => paged<T.FatigueEvent>(`${r}/fatigue/events/search`, { ...f, eventTypes: [type], page, perPage }); // R-09
export const getQualificationReport = (f: T.ReportFilter) => rosterPost<T.QualificationReport>(`${r}/qualifications`, f); // R-10

export const searchAudit = (body: T.AuditSearch) => paged<T.AuditRow>("/roster/audit-logs/search", { ...body, sort: [{ field: "at", dir: "desc" }] }); // R-11
export const getAudit = (id: number) => rosterGet<T.AuditDetail>(`/roster/audit-logs/${id}`); // R-12
export const pointInTime = (registration: string, at: string) => rosterPost<T.PointInTime>("/roster/audit-logs/point-in-time", { registration, at }); // R-13

export const createReportExport = (body: T.ReportExport) => rosterPost<ExportJob>("/roster/exports", body); // R-14; R-15 is schedule/api getExport

const sub = "/roster/report-subscriptions";
export const searchSubscriptions = () => rosterPost<T.Subscription[]>(`${sub}/search`, { mineOnly: false }); // R-16
export const saveSubscription = ({ id, ...body }: T.SubscriptionInput & { id?: number; rowVersion?: number }) => (id ? rosterPut<T.Subscription>(`${sub}/${id}`, body) : rosterPost<T.Subscription>(sub, body)); // R-17, R-18
export const deleteSubscription = (id: number) => rosterDelete<null>(`${sub}/${id}`); // R-19
