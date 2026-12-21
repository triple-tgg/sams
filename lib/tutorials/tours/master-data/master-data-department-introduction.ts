import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Master Data › Company Organization (/master-data/department).
 * Read-only: every step only highlights (no requiredAction); add, edit,
 * delete and save buttons are explained, never clicked.
 * Content: messages/en.json › Tutorials.master-data-department-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const masterDataCompanyOrganizationIntroduction: Tutorial = {
    id: "master-data-department-introduction",
    module: "master-data",
    feature: "department",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Company Organization › View"],
    permissions: { allOf: [{ menuCodes: MENU.MASTER_DATA_DEPARTMENT, action: "canView" }] },
    entryRoute: "/master-data/department",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/master-data/department/page.tsx",
        "app/[locale]/(protected)/master-data/_components/organization/OrganizationSetupPage.tsx",
        "app/[locale]/(protected)/master-data/_components/organization/DepartmentsPanel.tsx",
        "app/[locale]/(protected)/master-data/_components/CodeNameMasterPage.tsx",
        "lib/api/master/organization-setup.ts",
    ],
    relatedComponents: ["OrganizationSetupPage", "DepartmentsPanel", "CodeNameMasterPage"],
    relatedBusinessRules: [
        "Each tab is guarded by its own menu code; a role sees only the tabs it can view",
        "Position IDs are linked to department, level, job title, unit and division in the Organization Chart (Staff Department Mapping)",
    ],
    steps: [
        { id: "overview" },
        { id: "header-actions", target: "master-data.organization.header-actions", placement: "bottom-right" },
        { id: "tabs", target: "master-data.organization.tabs", placement: "bottom-left" },
        { id: "note", target: "master-data.organization.note", placement: "bottom" },
        { id: "departments", target: "master-data.organization.departments", placement: "right", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Company Organization page introduction." }],
};
