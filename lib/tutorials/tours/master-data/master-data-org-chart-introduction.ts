import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Master Data › Organization Chart (/master-data/staff-department-mapping).
 * Read-only: every step only highlights (no requiredAction); add, edit,
 * delete and save buttons are explained, never clicked.
 * Content: messages/en.json › Tutorials.master-data-org-chart-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const masterDataOrgChartIntroduction: Tutorial = {
    id: "master-data-org-chart-introduction",
    module: "master-data",
    feature: "org-chart",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Organization Chart › View"],
    permissions: { allOf: [{ menuCodes: MENU.MASTER_DATA_STAFF_DEPARTMENT_MAPPING, action: "canView" }] },
    entryRoute: "/master-data/staff-department-mapping",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/master-data/staff-department-mapping/page.tsx",
    ],
    relatedComponents: ["StaffDepartmentMappingPage", "OrgChartDialog"],
    relatedBusinessRules: [
        "Each Position ID links unit, division, department, position and level",
        "Add Mapping needs Create; Edit / Delete need Edit / Delete",
    ],
    steps: [
        { id: "overview" },
        { id: "header-actions", target: "master-data.org-chart.header-actions", placement: "bottom-right" },
        { id: "filters", target: "master-data.org-chart.filters", placement: "bottom" },
        { id: "table", target: "master-data.org-chart.table-header", placement: "bottom", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Organization Chart page introduction." }],
};
