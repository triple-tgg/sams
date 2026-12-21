import { MENU_REF } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Master Data › Leave Type (/master-data/leave-type).
 * Read-only: every step only highlights (no requiredAction); add, edit,
 * delete and save buttons are explained, never clicked.
 * Content: messages/en.json › Tutorials.master-data-leave-type-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const masterDataLeaveTypeIntroduction: Tutorial = {
    id: "master-data-leave-type-introduction",
    module: "master-data",
    feature: "leave-type",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Leave Type › View"],
    permissions: { allOf: [{ menuCodes: MENU_REF.MASTER_DATA_LEAVE_TYPE, action: "canView" }] },
    entryRoute: "/master-data/leave-type",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/master-data/leave-type/page.tsx",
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
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Leave Type page introduction." }],
};
