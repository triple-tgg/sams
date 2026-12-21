import { MENU, MENU_REF, type MenuCodeRef } from "@/lib/permission-codes";
import { ROSTER_REPORT_SECTIONS, ROSTER_SETTINGS_SECTIONS } from "@/lib/roster/sections";


export type SubChildren = {
  href: string;
  label: string;
  active: boolean;
  permCode?: MenuCodeRef; // API menuCode(s) for permission check
  children?: SubChildren[];
  badge?: string;
};
export type Submenu = {
  href: string;
  label: string;
  active: boolean;
  icon: any;
  permCode?: MenuCodeRef; // API menuCode(s) for permission check
  submenus?: Submenu[];
  children?: SubChildren[];
  badge?: string;
  hasDivider?: boolean;        // render a divider line above this item
};

export type Menu = {
  href: string;
  label: string;
  active: boolean;
  icon: any;
  submenus: Submenu[];
  id: string;
  /**
   * API menuCode(s) for permission check. Leave it off group menus: a group
   * row's permission in the DB is only derived from its children, so the
   * sidebar shows a group when any child is viewable.
   */
  permCode?: MenuCodeRef;
  badge?: string;
};

export type Group = {
  groupLabel: string;
  menus: Menu[];
  id: string;
};

export function getMenuList(pathname: string, t: any): Group[] {

  return [
    {
      groupLabel: t("aircraftMaintenance"),
      id: "aircraft-maintenance",
      menus: [
        {
          id: "flight",
          permCode: MENU.FLIGHT_LIST,
          href: "/flight",
          label: t("flightList"),
          active: pathname.includes("/flight"),
          icon: "heroicons-outline:document-text",
          submenus: [],
        },
        {
          id: "contract",
          permCode: MENU.CONTRACT,
          href: "/contract",
          label: t("contract"),
          active: pathname.includes("/contract"),
          icon: "heroicons-outline:folder-open",
          submenus: [],
        },
        {
          id: "invoice",
          permCode: MENU.INVOICE,
          href: "/invoice",
          label: t("invoice"),
          active: pathname.includes("/invoice"),
          icon: "heroicons-outline:document-chart-bar",
          submenus: [],
        },
        {
          id: "report",
          permCode: MENU.REPORT,
          href: "/report",
          label: t("report"),
          active: pathname.includes("/report"),
          icon: "heroicons-outline:chart-pie",
          submenus: [],
        },
      ],
    },

    {
      groupLabel: "Production Planner",
      id: "production-planner",
      menus: [
        {
          id: "production-planner",
          href: "/production-planner/dashboard",
          label: "Production Planner",
          active: pathname.includes("/production-planner"),
          icon: "heroicons-outline:presentation-chart-line",
          submenus: [
            {
              permCode: MENU.PRODUCTION_DASHBOARD,
              href: "/production-planner/dashboard",
              label: "Dashboard",
              active: pathname.includes("/production-planner/dashboard"),
              icon: "heroicons-outline:squares-2x2",
              badge: "LIVE",
            },

            {
              permCode: MENU.PRODUCTION_PLAN,
              href: "/production-planner/production-plan",
              label: "Production Plan",
              active: pathname.includes("/production-planner/production-plan"),
              icon: "heroicons-outline:paper-airplane",
              badge: "NEW",
            },
            {
              permCode: MENU.REVENUE_PLAN,
              href: "/production-planner/revenue-plan",
              label: "Revenue Plan",
              active: pathname.includes("/production-planner/revenue-plan"),
              icon: "heroicons-outline:currency-dollar",
              badge: "NEW",
            },
            {
              permCode: MENU.CUSTOMER_SERVICE_TYPE,
              href: "/production-planner/customer-service-type",
              label: "Customer Service",
              active: pathname.includes("/production-planner/customer-service-type"),
              icon: "heroicons-outline:clipboard-document-list",
              badge: "NEW",
              hasDivider: true, // divider line after Revenue Plan
            },
          ]
        }
      ]
    },

    {
      groupLabel: t("QualityAssurance"),
      id: "qa",
      menus: [
        {
          id: "qa",
          href: "/qa/monitoring",
          label: t("QA"),
          active: pathname.includes("/qa"),
          icon: "heroicons-outline:clipboard-document-check",
          submenus: [
            {
              href: "/qa/monitoring",
              label: t("training"),
              active: pathname.includes("/qa/monitoring") || pathname.includes("/qa/course-management") || pathname.includes("/qa/training-scheduler") || pathname.includes("/qa/instructor"),
              icon: "heroicons-outline:academic-cap",
              children: [
                {
                  permCode: MENU.QA_TRAINING_MONITORING,
                  href: "/qa/monitoring",
                  label: t("monitoring"),
                  active: pathname.includes("/qa/monitoring"),
                },
                {
                  permCode: MENU.QA_COURSE_MANAGEMENT,
                  href: "/qa/course-management",
                  label: t("courseManagement"),
                  active: pathname.includes("/qa/course-management"),
                },
                {
                  permCode: MENU.QA_TRAINING_SCHEDULER,
                  href: "/qa/training-scheduler",
                  label: t("trainingScheduler"),
                  active: pathname.includes("/qa/training-scheduler"),
                },
                {
                  permCode: MENU.QA_INSTRUCTOR,
                  href: "/qa/instructor",
                  label: t("instructor"),
                  active: pathname.includes("/qa/instructor"),
                },
              ],
            },
            {
              permCode: MENU.QA_AUTHORIZATION,
              href: "/qa/authorization",
              label: t("authorization"),
              active: pathname.includes("/qa/authorization"),
              icon: "heroicons-outline:shield-check",
              children: [],
            },
            {
              href: "/qa/qa-document/work-experience-records",
              label: t("qaDocument"),
              active: pathname.includes("/qa/qa-document"),
              icon: "heroicons-outline:document-text",
              children: [
                {
                  permCode: MENU.QA_DOC_WORK_EXPERIENCE,
                  href: "/qa/qa-document/work-experience-records",
                  label: t("workExperienceRecords"),
                  active: pathname.includes("/qa/qa-document/work-experience-records"),
                },
                {
                  permCode: MENU.QA_DOC_EMPLOYEE_HISTORY,
                  href: "/qa/qa-document/employee-history-training",
                  label: t("employeeHistoryTraining"),
                  active: pathname.includes("/qa/qa-document/employee-history-training"),
                },
              ],
            },
          ],
        },
      ],
    },

    {
      groupLabel: t("HumanResources"),
      id: "hr",
      menus: [
        {
          id: "hr",
          href: "/hr/staff",
          label: t("HR"),
          active: pathname.includes("/hr"),
          icon: "heroicons-outline:user-group",
          submenus: [
            {
              permCode: MENU.HR_STAFF,
              href: "/hr/staff",
              label: t("hrStaffList"),
              active: pathname.includes("/hr/staff"),
              icon: "heroicons-outline:users",
              children: [],
            },
            {
              permCode: MENU.HR_STAFF_INCOME,
              href: "/hr/employee-income",
              label: t("hrStaffIncome"),
              active: pathname.includes("/hr/employee-income"),
              icon: "heroicons-outline:banknotes",
              children: [],
            },
            {
              permCode: MENU.HR_DOCUMENT_VERIFICATION,
              href: "/hr/document-verification",
              label: t("hrDocumentVerification"),
              active: pathname.includes("/hr/document-verification"),
              icon: "heroicons-outline:document-check",
              children: [],
            },
            {
              permCode: MENU.HR_WORKLOAD,
              href: "/hr/workload",
              label: t("hrWorkload"),
              active: pathname.includes("/hr/workload"),
              icon: "heroicons-outline:chart-bar",
              children: [],
            },
            {
              permCode: MENU_REF.HR_SHIFT_SCHEDULE,
              href: "/hr/shift-schedule",
              label: t("hrShiftSchedule"),
              active: pathname.includes("/hr/shift-schedule"),
              icon: "heroicons-outline:calendar-days",
              children: [],
            },
            {
              permCode: MENU_REF.HR_LEAVE,
              href: "/hr/leave",
              label: t("hrLeave"),
              active: pathname.includes("/hr/leave"),
              icon: "heroicons-outline:sun",
              children: [],
            },
          ],
        },
      ],
    },

    {
      groupLabel: t("Roster"),
      id: "roster",
      menus: [
        {
          id: "roster",
          href: "/roster/flight-roster",
          label: t("Roster"),
          active: pathname.includes("/roster"),
          icon: "heroicons-outline:calendar-days",
          // Roster Platform layout (documents/roster-platform/02-roster-changes.md §2.2).
          // Group rows carry no permCode: they show when any child is viewable.
          submenus: [
            {
              href: "/roster/today",
              label: t("rosterOverview"),
              active: pathname.includes("/roster/today") || pathname.includes("/roster/my-work"),
              icon: "heroicons-outline:squares-2x2",
              children: [
                {
                  permCode: MENU.ROSTER_TODAY,
                  href: "/roster/today",
                  label: t("rosterToday"),
                  active: pathname.includes("/roster/today"),
                },
                {
                  permCode: MENU.ROSTER_MY_WORK,
                  href: "/roster/my-work",
                  label: t("rosterMyWork"),
                  active: pathname.includes("/roster/my-work"),
                },
              ],
            },
            {
              href: "/roster/flight-roster",
              label: t("rosterOperations"),
              active:
                pathname.includes("/roster/flight-roster") ||
                pathname.includes("/roster/flights") ||
                pathname.includes("/roster/schedule") ||
                pathname.includes("/roster/auto-roster") ||
                pathname.includes("/roster/publish"),
              icon: "heroicons-outline:calendar",
              children: [
                {
                  permCode: MENU.FLIGHT_ROSTER,
                  href: "/roster/flight-roster",
                  label: t("rosterFlightRoster"),
                  active: pathname.includes("/roster/flight-roster"),
                },
                {
                  // New Flight Roster, kept beside the current page until it replaces it
                  permCode: MENU.FLIGHT_ROSTER,
                  href: "/roster/flights",
                  label: t("rosterFlightRosterNew"),
                  active: pathname.includes("/roster/flights"),
                },
                {
                  permCode: MENU.ROSTER_SCHEDULE,
                  href: "/roster/schedule",
                  label: t("rosterSchedule"),
                  active: pathname.includes("/roster/schedule"),
                },
                {
                  permCode: MENU.ROSTER_AUTO_ROSTER,
                  href: "/roster/auto-roster",
                  label: t("rosterAutoRoster"),
                  active: pathname.includes("/roster/auto-roster"),
                },
                {
                  permCode: MENU.ROSTER_PUBLISH,
                  href: "/roster/publish",
                  label: t("rosterPublish"),
                  active: pathname.includes("/roster/publish"),
                },
              ],
            },
            {
              permCode: MENU.ROSTER_REQUESTS,
              href: "/roster/requests",
              label: t("rosterRequests"),
              active: pathname.includes("/roster/requests"),
              icon: "heroicons-outline:inbox-stack",
              children: [],
            },
            {
              href: "/roster/certifying-staff",
              label: t("rosterStaffQualifications"),
              active:
                pathname.includes("/roster/certifying-staff") ||
                pathname.includes("/roster/mech-staff") ||
                pathname.includes("/roster/aircraft-type-summary") ||
                pathname.includes("/roster/qualifications") ||
                pathname.includes("/roster/staff/"),
              icon: "heroicons-outline:identification",
              children: [
                {
                  permCode: MENU.CERTIFYING_STAFF,
                  href: "/roster/certifying-staff",
                  label: t("rosterCertifyingStaff"),
                  active: pathname.includes("/roster/certifying-staff"),
                },
                {
                  permCode: MENU.MECH_STAFF,
                  href: "/roster/mech-staff",
                  label: t("rosterMechStaff"),
                  active: pathname.includes("/roster/mech-staff"),
                },
                {
                  permCode: MENU.AIRCRAFT_TYPE_SUMMARY,
                  href: "/roster/aircraft-type-summary",
                  label: t("rosterAircraftTypeSummary"),
                  active: pathname.includes("/roster/aircraft-type-summary"),
                },
                {
                  permCode: MENU.ROSTER_QUALIFICATIONS,
                  href: "/roster/qualifications",
                  label: t("rosterQualifications"),
                  active: pathname.includes("/roster/qualifications"),
                },
              ],
            },
            {
              permCode: MENU.MANPOWER_ANALYSIS,
              href: "/roster/manpower/planning",
              label: t("rosterManpower"),
              active: pathname.includes("/roster/manpower") || pathname.includes("/roster/manpower-analysis"),
              icon: "heroicons-outline:user-group",
              children: [
                {
                  href: "/roster/manpower/planning",
                  label: t("rosterManpowerPlanning"),
                  active: pathname.includes("/roster/manpower/planning") || pathname.includes("/roster/manpower-analysis"),
                },
                {
                  href: "/roster/manpower/scheduling",
                  label: t("rosterManpowerScheduling"),
                  active: pathname.includes("/roster/manpower/scheduling"),
                },
              ],
            },
            {
              href: "/roster/reports/coverage",
              label: t("rosterReports"),
              active: pathname.includes("/roster/reports"),
              icon: "heroicons-outline:chart-bar",
              children: ROSTER_REPORT_SECTIONS.map((section) => ({
                permCode: section.slug === "audit" ? MENU.ROSTER_AUDIT_LOG : MENU.ROSTER_REPORTS,
                href: `/roster/reports/${section.slug}`,
                label: t(section.labelKey),
                active: pathname.includes(`/roster/reports/${section.slug}`),
              })),
            },
            {
              href: "/roster/settings/rules",
              label: t("rosterSettings"),
              active: pathname.includes("/roster/settings"),
              icon: "heroicons-outline:cog-6-tooth",
              children: [
                ...ROSTER_SETTINGS_SECTIONS.map((section) => ({
                  permCode: MENU.ROSTER_SETTINGS,
                  href: `/roster/settings/${section.slug}`,
                  label: t(section.labelKey),
                  active: pathname.includes(`/roster/settings/${section.slug}`),
                })),
                {
                  permCode: MENU.ROSTER_ROLES,
                  href: "/roster/settings/roles",
                  label: t("rosterSettingsRoles"),
                  active: pathname.includes("/roster/settings/roles"),
                },
              ],
            },
          ],
        },
      ],
    },

    {
      groupLabel: t("masterData"),
      id: "master-data",
      menus: [
        {
          id: "master-data",
          href: "/master-data/customer-airline",
          label: t("master-data"),
          active: pathname.includes("/master-data"),
          icon: "heroicons-outline:cog-6-tooth",
          submenus: [
            {
              href: "/master-data/department",
              label: t("mdOrganization"),
              active: pathname.includes("/master-data/department") || pathname.includes("/master-data/staff-unit") || pathname.includes("/master-data/staff-division") || pathname.includes("/master-data/staff-job-title") || pathname.includes("/master-data/position-level") || pathname.includes("/master-data/staff-department-mapping"),
              icon: "heroicons-outline:building-office-2",
              children: [
                {
                  permCode: MENU.MASTER_DATA_STAFF_DEPARTMENT_MAPPING,
                  href: "/master-data/staff-department-mapping",
                  label: t("mdStaffDepartmentMapping"),
                  active: pathname.includes("/master-data/staff-department-mapping"),
                },
                {
                  permCode: MENU.MASTER_DATA_DEPARTMENT,
                  href: "/master-data/department",
                  label: t("mdDepartment"),
                  // Company also holds the Job Titles, Levels, Units and Divisions tabs (their own routes redirect here)
                  active: (pathname.includes("/master-data/department") && !pathname.includes("/master-data/department-amo145")) || pathname.includes("/master-data/staff-unit") || pathname.includes("/master-data/staff-division") || pathname.includes("/master-data/staff-job-title") || (pathname.includes("/master-data/position-level") && !pathname.includes("/master-data/position-level-amo145")),
                },
                {
                  permCode: MENU.MASTER_DATA_DEPARTMENT_AMO145,
                  href: "/master-data/department-amo145",
                  label: t("mdDepartmentAmo145"),
                  active: pathname.includes("/master-data/department-amo145") || pathname.includes("/master-data/position-level-amo145"),
                },
              ]
            },
            {
              href: "/master-data/aircraft-engine",
              label: t("mdAircraftManagement"),
              active: pathname.includes("/master-data/aircraft-engine"),
              icon: "heroicons-outline:paper-airplane",
              children: [
                {
                  permCode: MENU.MASTER_DATA_AIRCRAFT_ENGINE,
                  href: "/master-data/aircraft-engine",
                  label: t("mdAircraftEngine"),
                  active: pathname.includes("/master-data/aircraft-engine"),
                },
              ]
            },
            {
              href: "/master-data/customer-airline",
              label: t("airlineAndAuthority"),
              active: pathname.includes("/master-data/customer-airline"),
              icon: "heroicons-outline:identification",
              children: [
                {
                  permCode: MENU.MASTER_DATA_CUSTOMER_AIRLINE,
                  href: "/master-data/customer-airline",
                  label: t("customer-airline"),
                  active: pathname.includes("/master-data/customer-airline") && !pathname.includes("/authority"),
                  children: [],
                },
                {
                  permCode: MENU.MASTER_DATA_AUTHORITY,
                  href: "/master-data/customer-airline/authority",
                  label: t("authorityMaster"),
                  active: pathname.includes("/master-data/customer-airline/authority"),
                  children: [],
                },
              ]
            },
            {
              href: "/master-data/role",
              label: t("System Function"),
              active: pathname.includes("/master-data/role") || pathname.includes("/master-data/station") || pathname.includes("/master-data/user-login") || pathname.includes("/master-data/set-permission") || pathname.includes("/master-data/permission-menu"),
              icon: "heroicons-outline:cog-6-tooth",
              children: [
                {
                  permCode: MENU.MASTER_DATA_STATION,
                  href: "/master-data/station",
                  label: t("station"),
                  active: pathname.includes("/master-data/station"),
                  children: [],
                },
                {
                  permCode: MENU.MASTER_DATA_USER_LOGIN,
                  href: "/master-data/user-login",
                  label: t("user-login"),
                  active: pathname.includes("/master-data/user-login"),
                },
                {
                  permCode: MENU.MASTER_DATA_ROLE,
                  href: "/master-data/role",
                  label: t("role"),
                  active: pathname.includes("/master-data/role") || pathname.includes("/master-data/set-permission"),
                },
                {
                  permCode: MENU.MASTER_DATA_ROLE,
                  href: "/master-data/permission-menu",
                  label: t("mdPermissionMenu"),
                  active: pathname.includes("/master-data/permission-menu"),
                },
              ]
            },
            {
              href: "/master-data/training-venues",
              label: t("mdTraining"),
              active: pathname.includes("/master-data/training-venues"),
              icon: "heroicons-outline:academic-cap",
              children: [
                {
                  permCode: MENU.MASTER_DATA_TRAINING_VENUE,
                  href: "/master-data/training-venues",
                  label: t("mdTrainingVenues"),
                  active: pathname.includes("/master-data/training-venues"),
                },
              ]
            },
            {
              href: "/master-data/career-track",
              label: t("mdHr"),
              active: pathname.includes("/master-data/career-track") || pathname.includes("/master-data/job-grade") || pathname.includes("/master-data/national-type") || pathname.includes("/master-data/employment-status") || pathname.includes("/master-data/time-table") || pathname.includes("/master-data/leave-type"),
              icon: "heroicons-outline:user-group",
              children: [
                {
                  permCode: MENU.MASTER_DATA_CAREER_TRACK,
                  href: "/master-data/career-track",
                  label: t("mdCareerTrack"),
                  active: pathname.includes("/master-data/career-track"),
                },
                {
                  permCode: MENU.MASTER_DATA_JOB_GRADE,
                  href: "/master-data/job-grade",
                  label: t("mdJobGrade"),
                  active: pathname.includes("/master-data/job-grade"),
                },
                {
                  permCode: MENU.MASTER_DATA_NATIONAL_TYPE,
                  href: "/master-data/national-type",
                  label: t("mdNationalType"),
                  active: pathname.includes("/master-data/national-type"),
                },
                {
                  permCode: MENU.MASTER_DATA_EMPLOYMENT_STATUS,
                  href: "/master-data/employment-status",
                  label: t("mdEmploymentStatus"),
                  active: pathname.includes("/master-data/employment-status"),
                },
                {
                  permCode: MENU_REF.MASTER_DATA_TIME_TABLE,
                  href: "/master-data/time-table",
                  label: t("mdTimeTable"),
                  active: pathname.includes("/master-data/time-table"),
                },
                {
                  permCode: MENU_REF.MASTER_DATA_LEAVE_TYPE,
                  href: "/master-data/leave-type",
                  label: t("mdLeaveType"),
                  active: pathname.includes("/master-data/leave-type"),
                },
              ]
            },
          ],
        },
      ],
    },
  ];
}
export function getHorizontalMenuList(pathname: string, t: any): Group[] {
  return [];
}