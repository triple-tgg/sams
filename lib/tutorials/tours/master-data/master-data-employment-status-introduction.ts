import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Master Data › Employment Status (/master-data/employment-status).
 * Read-only: every step only highlights (no requiredAction); add, edit,
 * delete and save buttons are explained, never clicked.
 * Content: messages/en.json › Tutorials.master-data-employment-status-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const masterDataEmploymentStatusIntroduction: Tutorial = {
    id: "master-data-employment-status-introduction",
    module: "master-data",
    feature: "employment-status",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Employment Status › View"],
    permissions: { allOf: [{ menuCodes: MENU.MASTER_DATA_EMPLOYMENT_STATUS, action: "canView" }] },
    entryRoute: "/master-data/employment-status",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/master-data/employment-status/page.tsx",
        "app/[locale]/(protected)/master-data/_components/CodeNameMasterPage.tsx",
        "app/[locale]/(protected)/master-data/_components/CodeNameMasterFormDialog.tsx",
        "lib/api/master/code-name-master.ts",
    ],
    relatedComponents: ["CodeNameMasterPage", "CodeNameMasterFormDialog"],
    relatedBusinessRules: [
        "Add needs Create; Edit and Delete in the row menu need Edit / Delete",
        "Search matches code, name or description; 10 rows per page",
    ],
    steps: [
        { id: "overview" },
        { id: "header-actions", target: "master-data.code-name.header-actions", placement: "bottom-right" },
        { id: "search", target: "master-data.code-name.search", placement: "bottom-left" },
        { id: "table", target: "master-data.code-name.table-header", placement: "bottom", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Employment Status page introduction." }],
};
