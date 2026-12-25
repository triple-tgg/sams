import { MENU_REF } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of HR › Leave (/hr/leave).
 * Read-only: every step only highlights (no requiredAction); buttons that
 * change data are explained, never clicked.
 * Content: messages/en.json › Tutorials.hr-leave-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const hrLeaveIntroduction: Tutorial = {
    id: "hr-leave-introduction",
    module: "hr",
    feature: "leave",
    version: "1.3.3",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Leave (or HR Staff while the DB menu row is pending) › View"],
    permissions: { allOf: [{ menuCodes: MENU_REF.HR_LEAVE, action: "canView" }] },
    entryRoute: "/hr/leave",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/hr/leave/page.tsx",
        "app/[locale]/(protected)/hr/leave/LeaveFormDialog.tsx",
        "app/[locale]/(protected)/hr/_components/useReAutoRoster.tsx",
        "app/[locale]/(protected)/hr/_components/ReAutoRosterDialog.tsx",
        "lib/api/migration/hrTimeLeaveFiles.ts",
        "lib/api/migration/hrTimeLeaveImport.ts",
        "app/[locale]/(protected)/hr/_components/ExcelImportPreviewDialog.tsx",
    ],
    relatedComponents: ["LeavePage", "LeaveFormDialog", "ReAutoRosterDialog"],
    relatedBusinessRules: [
        "Re-auto Roster follows the Shift Schedule permission (Create and Edit) and asks before it runs",
        "Leave statuses Pending (2) / Approved (3) / Rejected (4) are fixed in the frontend to match the backend until it provides a list; there is no Cancelled status",
        "Edit, Approve, Reject only for Pending; all need Leave › Edit; Delete needs Leave › Delete",
        "Clicking a row opens the leave details",
    ],
    steps: [
        { id: "overview" },
        { id: "header-actions", target: "hr.leave.header-actions", placement: "bottom-right" },
        { id: "filters", target: "hr.leave.filters", placement: "bottom" },
        { id: "table", target: "hr.leave.table-header", placement: "bottom" },
    ],
    lastUpdated: "2026-12-25",
    changelog: [
        { version: "1.3.3", date: "2026-12-25", summary: "Header actions step: Re-auto Roster in the ⋮ menu, which asks before it runs the automatic roster again." },
        { version: "1.3.2", date: "2026-12-22", summary: "Header actions step: ⋮ menu order is now Import Excel, Export, Template." },
        { version: "1.3.1", date: "2026-12-22", summary: "Header actions step: Refresh, Export, Template and Import Excel moved into the ⋮ menu." },
        { version: "1.3.0", date: "2026-12-22", summary: "Statuses match the backend (no Cancelled); Cancel Leave action removed." },
        { version: "1.2.0", date: "2026-12-22", summary: "Header actions step mentions the new Import Excel button and its preview." },
        { version: "1.1.0", date: "2026-12-22", summary: "Header actions step mentions the new Export and Template buttons." },
        { version: "1.0.0", date: "2026-12-21", summary: "New: Leave page introduction." },
    ],
};
