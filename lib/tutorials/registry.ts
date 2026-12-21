/**
 * Tutorial registry — the single list of tutorials in the app.
 * Add a tutorial: create it under ./tours/<module>/, add its texts to
 * messages/en.json › Tutorials.<id>, register it here, run `npm run tutorial:validate`.
 */
import type { Tutorial } from "./types";
import { appGettingStarted } from "./tours/app/app-getting-started";
import { whatsNewTutorials } from "./tours/app/whats-new-tutorials";
import { flightListIntroduction } from "./tours/flight/flight-list-introduction";
import { flightListSearchPractice } from "./tours/flight/flight-list-search-practice";
import { thfCreateWalkthrough } from "./tours/flight/thf-create-walkthrough";
import { flightListRowActions } from "./tours/flight/flight-list-row-actions";
import { flightRosterIntroduction } from "./tours/roster/flight-roster-introduction";
import { invoiceIntroduction } from "./tours/invoice/invoice-introduction";
import { invoicePreInvoiceTour } from "./tours/invoice/invoice-pre-invoice-tour";
import { hrStaffListIntroduction } from "./tours/hr/hr-staff-list-introduction";
import { hrStaffIncomeIntroduction } from "./tours/hr/hr-staff-income-introduction";
import { hrDocumentVerificationIntroduction } from "./tours/hr/hr-document-verification-introduction";
import { hrShiftScheduleIntroduction } from "./tours/hr/hr-shift-schedule-introduction";
import { hrLeaveIntroduction } from "./tours/hr/hr-leave-introduction";
import { qaTrainingMonitoringIntroduction } from "./tours/qa/qa-training-monitoring-introduction";
import { qaCourseManagementIntroduction } from "./tours/qa/qa-course-management-introduction";
import { qaTrainingSchedulerIntroduction } from "./tours/qa/qa-training-scheduler-introduction";
import { qaTrainingSessionIntroduction } from "./tours/qa/qa-training-session-introduction";
import { qaInstructorIntroduction } from "./tours/qa/qa-instructor-introduction";
import { qaAuthorizationIntroduction } from "./tours/qa/qa-authorization-introduction";
import { qaStaffRecordsIntroduction } from "./tours/qa/qa-staff-records-introduction";
import { qaLogbookRecordsIntroduction } from "./tours/qa/qa-logbook-records-introduction";
import { reportIntroduction } from "./tours/report/report-introduction";
import { contractListIntroduction } from "./tours/contract/contract-list-introduction";
import { contractLogIntroduction } from "./tours/contract/contract-log-introduction";
import { rosterCertifyingStaffIntroduction } from "./tours/roster/roster-certifying-staff-introduction";
import { rosterMechStaffIntroduction } from "./tours/roster/roster-mech-staff-introduction";
import { rosterEngineSummaryIntroduction } from "./tours/roster/roster-engine-summary-introduction";
import { masterDataCareerTrackIntroduction } from "./tours/master-data/master-data-career-track-introduction";
import { masterDataEmploymentStatusIntroduction } from "./tours/master-data/master-data-employment-status-introduction";
import { masterDataJobGradeIntroduction } from "./tours/master-data/master-data-job-grade-introduction";
import { masterDataNationalTypeIntroduction } from "./tours/master-data/master-data-national-type-introduction";
import { masterDataLeaveTypeIntroduction } from "./tours/master-data/master-data-leave-type-introduction";
import { masterDataCompanyOrganizationIntroduction } from "./tours/master-data/master-data-department-introduction";
import { masterDataAmo145OrganizationIntroduction } from "./tours/master-data/master-data-department-amo145-introduction";
import { masterDataAircraftEngineIntroduction } from "./tours/master-data/master-data-aircraft-engine-introduction";
import { masterDataCustomerAirlineIntroduction } from "./tours/master-data/master-data-customer-airline-introduction";
import { masterDataAuthorityIntroduction } from "./tours/master-data/master-data-authority-introduction";
import { masterDataStationIntroduction } from "./tours/master-data/master-data-station-introduction";
import { masterDataTimeTableIntroduction } from "./tours/master-data/master-data-time-table-introduction";
import { masterDataTrainingVenuesIntroduction } from "./tours/master-data/master-data-training-venues-introduction";
import { masterDataOrgChartIntroduction } from "./tours/master-data/master-data-org-chart-introduction";
import { masterDataRoleIntroduction } from "./tours/master-data/master-data-role-introduction";
import { masterDataPermissionMenuIntroduction } from "./tours/master-data/master-data-permission-menu-introduction";
import { masterDataUserLoginIntroduction } from "./tours/master-data/master-data-user-login-introduction";

export const TUTORIALS: readonly Tutorial[] = [
    appGettingStarted,
    whatsNewTutorials,
    flightListIntroduction,
    flightListSearchPractice,
    thfCreateWalkthrough,
    flightListRowActions,
    flightRosterIntroduction,
    invoiceIntroduction,
    invoicePreInvoiceTour,
    hrStaffListIntroduction,
    hrStaffIncomeIntroduction,
    hrDocumentVerificationIntroduction,
    hrShiftScheduleIntroduction,
    hrLeaveIntroduction,
    qaTrainingMonitoringIntroduction,
    qaCourseManagementIntroduction,
    qaTrainingSchedulerIntroduction,
    qaTrainingSessionIntroduction,
    qaInstructorIntroduction,
    qaAuthorizationIntroduction,
    qaStaffRecordsIntroduction,
    qaLogbookRecordsIntroduction,
    reportIntroduction,
    contractListIntroduction,
    contractLogIntroduction,
    rosterCertifyingStaffIntroduction,
    rosterMechStaffIntroduction,
    rosterEngineSummaryIntroduction,
    masterDataCareerTrackIntroduction,
    masterDataEmploymentStatusIntroduction,
    masterDataJobGradeIntroduction,
    masterDataNationalTypeIntroduction,
    masterDataLeaveTypeIntroduction,
    masterDataCompanyOrganizationIntroduction,
    masterDataAmo145OrganizationIntroduction,
    masterDataAircraftEngineIntroduction,
    masterDataCustomerAirlineIntroduction,
    masterDataAuthorityIntroduction,
    masterDataStationIntroduction,
    masterDataTimeTableIntroduction,
    masterDataTrainingVenuesIntroduction,
    masterDataOrgChartIntroduction,
    masterDataRoleIntroduction,
    masterDataPermissionMenuIntroduction,
    masterDataUserLoginIntroduction,
];

export function getTutorial(id: string): Tutorial | undefined {
    return TUTORIALS.find((t) => t.id === id);
}
