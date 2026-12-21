import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Master Data › Job Grade (/master-data/job-grade).
 * Read-only: every step only highlights (no requiredAction); add, edit,
 * delete and save buttons are explained, never clicked.
 * Content: messages/en.json › Tutorials.master-data-job-grade-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const masterDataJobGradeIntroduction: Tutorial = {
    id: "master-data-job-grade-introduction",
    module: "master-data",
    feature: "job-grade",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Job Grade › View"],
    permissions: { allOf: [{ menuCodes: MENU.MASTER_DATA_JOB_GRADE, action: "canView" }] },
    entryRoute: "/master-data/job-grade",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/master-data/job-grade/page.tsx",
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
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Job Grade page introduction." }],
};
