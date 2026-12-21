import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of QA › QA Document › Logbook Records (/qa/qa-document/employee-history-training).
 * Read-only: every step only highlights (no requiredAction); buttons that
 * change data are explained, never clicked.
 * Content: messages/en.json › Tutorials.qa-logbook-records-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const qaLogbookRecordsIntroduction: Tutorial = {
    id: "qa-logbook-records-introduction",
    module: "qa",
    feature: "logbook-records",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Logbook Records › View"],
    permissions: { allOf: [{ menuCodes: MENU.QA_DOC_EMPLOYEE_HISTORY, action: "canView" }] },
    entryRoute: "/qa/qa-document/employee-history-training",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/qa/qa-document/employee-history-training/page.tsx",
        "app/[locale]/(protected)/qa/qa-document/employee-history-training/components/DateRange.tsx",
    ],
    relatedComponents: ["EmployeeHistoryTrainingPage", "DateRangeFilter"],
    relatedBusinessRules: [
        "Read-only list; the Attachment column opens the file in a new tab",
        "Reset Filter appears when a filter is set",
    ],
    steps: [
        { id: "overview" },
        { id: "filters", target: "qa.employee-history.filters", placement: "bottom" },
        { id: "table", target: "qa.employee-history.table-header", placement: "bottom-left" },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Logbook Records page introduction." }],
};
