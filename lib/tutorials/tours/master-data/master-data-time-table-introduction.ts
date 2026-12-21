import { MENU_REF } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Master Data › Time Table (/master-data/time-table).
 * Read-only: every step only highlights (no requiredAction); add, edit,
 * delete and save buttons are explained, never clicked.
 * Content: messages/en.json › Tutorials.master-data-time-table-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const masterDataTimeTableIntroduction: Tutorial = {
    id: "master-data-time-table-introduction",
    module: "master-data",
    feature: "time-table",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Time Table › View"],
    permissions: { allOf: [{ menuCodes: MENU_REF.MASTER_DATA_TIME_TABLE, action: "canView" }] },
    entryRoute: "/master-data/time-table",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/master-data/time-table/page.tsx",
        "app/[locale]/(protected)/master-data/time-table/TimeTableFormDialog.tsx",
    ],
    relatedComponents: ["TimeTablePage", "TimeTableFormDialog"],
    relatedBusinessRules: [
        "Time tables are the shifts used by HR \u203a Shift Schedule",
        "Add needs Create; Edit / Delete need Edit / Delete",
    ],
    steps: [
        { id: "overview" },
        { id: "header-actions", target: "master-data.time-table.header-actions", placement: "bottom-right" },
        { id: "search", target: "master-data.time-table.search", placement: "bottom" },
        { id: "table", target: "master-data.time-table.table-header", placement: "bottom", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Time Table page introduction." }],
};
