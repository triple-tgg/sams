/**
 * Route → permission mapping for route protection (RoutePermissionGuard).
 *
 * Each entry maps a pathname (after the locale, e.g. "/flight") to the menu
 * code the user needs, and the action required (canView by default).
 *
 * Routes are matched in order, first match wins — keep more specific paths
 * first. A route not listed here is open to any authenticated user, so every
 * new page must get an entry. Keep in sync with the DB `menus` table and
 * lib/menus.ts.
 */
import { MENU, MENU_REF, type MenuCodeRef } from "@/lib/permission-codes";
import { hasPermission, type PermissionAction, type PermissionIndex } from "@/lib/permission-utils";

export interface RoutePermission {
    /** Pathname to match: exact, or as a prefix followed by "/" */
    path: string;
    /** Menu code, or ordered fallback list (first code present in the DB decides) */
    menuCodes: MenuCodeRef;
    /** Required action; a list means "any of them". Defaults to "canView". */
    action?: PermissionAction | readonly PermissionAction[];
    /**
     * Treat `menuCodes` as "any of these codes" instead of an ordered fallback.
     * For pages opened from several menus (e.g. a staff profile).
     */
    anyOf?: boolean;
}

export const ROUTE_PERMISSION_MAP: RoutePermission[] = [
    // ── Flight ──────────────────────────────────────────────
    { path: "/views-flight-timeline", menuCodes: MENU.FLIGHT_TIMELINE },
    // THF create page is used both to create and to edit a THF
    { path: "/flight/thf/create", menuCodes: MENU.THF, action: ["canCreate", "canEdit"] },
    { path: "/flight", menuCodes: MENU.FLIGHT_LIST },

    // ── Contract / Invoice / Report ─────────────────────────
    { path: "/contract", menuCodes: MENU.CONTRACT },
    { path: "/invoice", menuCodes: MENU.INVOICE },
    { path: "/report", menuCodes: MENU.REPORT },

    // ── Production Planner ──────────────────────────────────
    { path: "/production-planner/dashboard", menuCodes: MENU.PRODUCTION_DASHBOARD },
    { path: "/production-planner/production-plan", menuCodes: MENU.PRODUCTION_PLAN },
    { path: "/production-planner/revenue-plan", menuCodes: MENU.REVENUE_PLAN },
    { path: "/production-planner/customer-service-type", menuCodes: MENU.CUSTOMER_SERVICE_TYPE },
    { path: "/production-planner", menuCodes: MENU.PRODUCTION_PLANNER },

    // ── HR ───────────────────────────────────────────────────
    { path: "/hr/employee-income", menuCodes: MENU.HR_STAFF_INCOME },
    { path: "/hr/document-verification", menuCodes: MENU.HR_DOCUMENT_VERIFICATION },
    { path: "/hr/workload", menuCodes: MENU.HR_WORKLOAD },
    { path: "/hr/shift-schedule", menuCodes: MENU_REF.HR_SHIFT_SCHEDULE },
    { path: "/hr/leave", menuCodes: MENU_REF.HR_LEAVE },
    { path: "/hr/staff/new", menuCodes: MENU.HR_STAFF, action: "canCreate" },
    { path: "/hr/staff", menuCodes: MENU.HR_STAFF },
    { path: "/hr", menuCodes: MENU.HR },

    // ── QA ──────────────────────────────────────────────────
    { path: "/qa/monitoring", menuCodes: MENU.QA_TRAINING_MONITORING },
    { path: "/qa/course-management", menuCodes: MENU.QA_COURSE_MANAGEMENT },
    { path: "/qa/training-scheduler", menuCodes: MENU.QA_TRAINING_SCHEDULER },
    { path: "/qa/instructor", menuCodes: MENU.QA_INSTRUCTOR },
    { path: "/qa/authorization", menuCodes: MENU.QA_AUTHORIZATION },
    { path: "/qa/qa-document/work-experience-records", menuCodes: MENU.QA_DOC_WORK_EXPERIENCE },
    { path: "/qa/qa-document/employee-history-training", menuCodes: MENU.QA_DOC_EMPLOYEE_HISTORY },
    { path: "/qa", menuCodes: MENU.QA },

    // ── Roster ──────────────────────────────────────────────
    // Roster Platform (documents/roster-platform/02-roster-changes.md §2.2)
    { path: "/roster/today", menuCodes: MENU.ROSTER_TODAY },
    { path: "/roster/my-work", menuCodes: MENU.ROSTER_MY_WORK },
    { path: "/roster/flights", menuCodes: MENU.FLIGHT_ROSTER },
    { path: "/roster/schedule", menuCodes: MENU.ROSTER_SCHEDULE },
    { path: "/roster/auto-roster", menuCodes: MENU.ROSTER_AUTO_ROSTER },
    { path: "/roster/publish", menuCodes: MENU.ROSTER_PUBLISH },
    { path: "/roster/requests", menuCodes: MENU.ROSTER_REQUESTS },
    { path: "/roster/qualifications", menuCodes: MENU.ROSTER_QUALIFICATIONS },
    // A person's profile opens from the staff and qualification pages
    { path: "/roster/staff", menuCodes: [MENU.CERTIFYING_STAFF, MENU.MECH_STAFF, MENU.ROSTER_QUALIFICATIONS], anyOf: true },
    { path: "/roster/reports/audit", menuCodes: MENU.ROSTER_AUDIT_LOG },
    { path: "/roster/reports", menuCodes: MENU.ROSTER_REPORTS },
    { path: "/roster/settings/roles", menuCodes: MENU.ROSTER_ROLES },
    { path: "/roster/settings", menuCodes: MENU.ROSTER_SETTINGS },
    { path: "/roster/flight-roster", menuCodes: MENU.FLIGHT_ROSTER },
    { path: "/roster/certifying-staff", menuCodes: MENU.CERTIFYING_STAFF },
    { path: "/roster/mech-staff", menuCodes: MENU.MECH_STAFF },
    { path: "/roster/aircraft-type-summary", menuCodes: MENU.AIRCRAFT_TYPE_SUMMARY },
    { path: "/roster/manpower-analysis", menuCodes: MENU.MANPOWER_ANALYSIS },
    { path: "/roster/manpower", menuCodes: MENU.MANPOWER_ANALYSIS },
    { path: "/roster", menuCodes: MENU.ROSTER },

    // ── Master Data ─────────────────────────────────────────
    { path: "/master-data/department-amo145", menuCodes: MENU.MASTER_DATA_DEPARTMENT_AMO145 },
    { path: "/master-data/department", menuCodes: MENU.MASTER_DATA_DEPARTMENT },
    // Old pages of the Company / AMO145 tabs: they only redirect, each tab checks its own code
    { path: "/master-data/staff-unit", menuCodes: MENU.MASTER_DATA_STAFF_UNIT },
    { path: "/master-data/staff-division", menuCodes: MENU_REF.MASTER_DATA_STAFF_DIVISION },
    { path: "/master-data/staff-job-title", menuCodes: MENU_REF.MASTER_DATA_STAFF_JOB_TITLE },
    { path: "/master-data/position-level-amo145", menuCodes: MENU.MASTER_DATA_POSITION_LEVEL_AMO145 },
    { path: "/master-data/position-level", menuCodes: MENU.MASTER_DATA_POSITION_LEVEL },
    { path: "/master-data/aircraft-engine", menuCodes: MENU.MASTER_DATA_AIRCRAFT_ENGINE },
    { path: "/master-data/customer-airline/authority", menuCodes: MENU.MASTER_DATA_AUTHORITY },
    { path: "/master-data/customer-airline", menuCodes: MENU.MASTER_DATA_CUSTOMER_AIRLINE },
    { path: "/master-data/station", menuCodes: MENU.MASTER_DATA_STATION },
    { path: "/master-data/user-login", menuCodes: MENU.MASTER_DATA_USER_LOGIN },
    { path: "/master-data/role", menuCodes: MENU.MASTER_DATA_ROLE },
    { path: "/master-data/set-permission", menuCodes: MENU.MASTER_DATA_ROLE },
    { path: "/master-data/permission-menu", menuCodes: MENU.MASTER_DATA_ROLE },
    { path: "/master-data/training-venues", menuCodes: MENU.MASTER_DATA_TRAINING_VENUE },
    { path: "/master-data/staff-department-mapping", menuCodes: MENU.MASTER_DATA_STAFF_DEPARTMENT_MAPPING },
    { path: "/master-data/career-track", menuCodes: MENU.MASTER_DATA_CAREER_TRACK },
    { path: "/master-data/job-grade", menuCodes: MENU.MASTER_DATA_JOB_GRADE },
    { path: "/master-data/national-type", menuCodes: MENU.MASTER_DATA_NATIONAL_TYPE },
    { path: "/master-data/employment-status", menuCodes: MENU.MASTER_DATA_EMPLOYMENT_STATUS },
    { path: "/master-data/time-table", menuCodes: MENU_REF.MASTER_DATA_TIME_TABLE },
    { path: "/master-data/leave-type", menuCodes: MENU_REF.MASTER_DATA_LEAVE_TYPE },
    { path: "/master-data", menuCodes: MENU.MASTER_DATA },
];

/**
 * Find the first route entry matching a pathname (already stripped of the
 * locale prefix). Returns null if nothing matches → no restriction.
 */
export function findRoutePermission(pathname: string): RoutePermission | null {
    const normalised = pathname.endsWith("/") && pathname.length > 1
        ? pathname.slice(0, -1)
        : pathname;

    for (const entry of ROUTE_PERMISSION_MAP) {
        if (normalised === entry.path || normalised.startsWith(entry.path + "/")) {
            return entry;
        }
    }
    return null;
}

/** True if the user may open the given (locale-stripped) pathname. */
export function canAccessRoute(index: PermissionIndex, pathname: string): boolean {
    const entry = findRoutePermission(pathname);
    if (!entry) return true;
    const action = entry.action ?? "canView";
    if (entry.anyOf && typeof entry.menuCodes !== "string") {
        return entry.menuCodes.some((code) => hasPermission(index, code, action));
    }
    return hasPermission(index, entry.menuCodes, action);
}
