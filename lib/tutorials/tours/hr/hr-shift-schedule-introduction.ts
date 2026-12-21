import { MENU_REF } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of HR › Shift Schedule (/hr/shift-schedule).
 * Read-only: every step only highlights (no requiredAction); buttons that
 * change data are explained, never clicked.
 * Content: messages/en.json › Tutorials.hr-shift-schedule-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const hrShiftScheduleIntroduction: Tutorial = {
    id: "hr-shift-schedule-introduction",
    module: "hr",
    feature: "shift-schedule",
    version: "1.2.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Shift Schedule (or HR Staff while the DB menu row is pending) › View"],
    permissions: { allOf: [{ menuCodes: MENU_REF.HR_SHIFT_SCHEDULE, action: "canView" }] },
    entryRoute: "/hr/shift-schedule",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/hr/shift-schedule/page.tsx",
        "app/[locale]/(protected)/hr/shift-schedule/ShiftAssignDialog.tsx",
        "lib/api/migration/hrTimeLeaveFiles.ts",
        "lib/api/migration/hrTimeLeaveImport.ts",
        "app/[locale]/(protected)/hr/_components/ExcelImportPreviewDialog.tsx",
    ],
    relatedComponents: ["ShiftSchedulePage", "ShiftAssignDialog"],
    relatedBusinessRules: [
        "Opens in Week view on the current week",
        "Click a day: assign a shift (Create) or open the day's shifts (View)",
        "Assign Shift needs Create; List view Change / Remove need Edit / Delete",
    ],
    steps: [
        { id: "overview" },
        { id: "header-actions", target: "hr.shift-schedule.header-actions", placement: "bottom-right" },
        { id: "week-filters", target: "hr.shift-schedule.week-filters", placement: "bottom" },
        { id: "grid", target: "hr.shift-schedule.grid-header", placement: "bottom", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-22",
    changelog: [
        { version: "1.2.0", date: "2026-12-22", summary: "Header actions step mentions the new Import Excel button and its preview." },
        { version: "1.1.0", date: "2026-12-22", summary: "Header actions step mentions the new Export and Template buttons." },
        { version: "1.0.0", date: "2026-12-21", summary: "New: Shift Schedule page introduction." },
    ],
};
