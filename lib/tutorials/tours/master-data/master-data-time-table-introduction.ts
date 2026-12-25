import { MENU_REF } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Master Data › Time Table (/master-data/time-table).
 * Read-only: every step only highlights (no requiredAction); add, edit,
 * delete and save buttons are explained, never clicked.
 * Content: messages/en.json › Tutorials.master-data-time-table-introduction
 * Behaviour read from the related source files (2026-12-21; station 2026-12-25).
 */
export const masterDataTimeTableIntroduction: Tutorial = {
    id: "master-data-time-table-introduction",
    module: "master-data",
    feature: "time-table",
    version: "1.0.2",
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
        "Station is optional: empty = the shift is used at every station",
        "Import / Template need Create, Export needs Export; an imported row that updates a saved code needs Edit",
    ],
    steps: [
        { id: "overview" },
        { id: "header-actions", target: "master-data.time-table.header-actions", placement: "bottom-right" },
        { id: "search", target: "master-data.time-table.search", placement: "bottom" },
        { id: "table", target: "master-data.time-table.table-header", placement: "bottom", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-25",
    changelog: [
        { version: "1.0.2", date: "2026-12-25", summary: "Header actions step: the \u22ee menu (Import Excel, Export, Template)." },
        { version: "1.0.1", date: "2026-12-25", summary: "Wording: Station column and Station filter." },
        { version: "1.0.0", date: "2026-12-21", summary: "New: Time Table page introduction." },
    ],
};
