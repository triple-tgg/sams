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
    version: "1.3.1",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Shift Schedule (or HR Staff while the DB menu row is pending) › View"],
    permissions: { allOf: [{ menuCodes: MENU_REF.HR_SHIFT_SCHEDULE, action: "canView" }] },
    entryRoute: "/hr/shift-schedule",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/hr/shift-schedule/page.tsx",
        "app/[locale]/(protected)/hr/shift-schedule/ShiftAssignDialog.tsx",
        "app/[locale]/(protected)/hr/_components/useReAutoRoster.tsx",
        "app/[locale]/(protected)/hr/_components/ReAutoRosterDialog.tsx",
        "lib/api/migration/hrTimeLeaveFiles.ts",
        "lib/api/migration/hrTimeLeaveImport.ts",
        "app/[locale]/(protected)/hr/_components/ExcelImportPreviewDialog.tsx",
    ],
    relatedComponents: ["ShiftSchedulePage", "ShiftAssignDialog", "ReAutoRosterDialog"],
    relatedBusinessRules: [
        "Opens in Week view on the current week",
        "Click a day: assign a shift (Create) or open the day's shifts (View)",
        "Assign Shift needs Create; List view Change / Remove need Edit / Delete",
        "Re-auto Roster needs Create and Edit and asks before it runs",
    ],
    steps: [
        { id: "overview" },
        { id: "header-actions", target: "hr.shift-schedule.header-actions", placement: "bottom-right", since: "1.3.0" },
        { id: "week-filters", target: "hr.shift-schedule.week-filters", placement: "bottom", since: "1.3.0" },
        { id: "grid", target: "hr.shift-schedule.grid-header", placement: "bottom", timeoutMs: 10000, since: "1.3.0" },
    ],
    lastUpdated: "2026-12-25",
    changelog: [
        { version: "1.3.1", date: "2026-12-25", summary: "Header actions step: Re-auto Roster in the ⋮ menu, which asks before it runs the automatic roster again." },
        { version: "1.3.0", date: "2026-12-25", summary: "Day and Month views next to Week, a date picker to jump to any day, and the Day view shift counts." },
        { version: "1.2.9", date: "2026-12-25", summary: "Table step: the staff station and time tables filtered by station." },
        { version: "1.2.8", date: "2026-12-23", summary: "Header actions step: the Day off switch is turned off for now, so it is no longer mentioned." },
        { version: "1.2.7", date: "2026-12-23", summary: "Header actions step: the Assign Shift form has a Day off switch (saved as * + code)." },
        { version: "1.2.6", date: "2026-12-23", summary: "Week grid step: shifts are coloured green (work day), red (* day off) and blue ((LE) leave)." },
        { version: "1.2.5", date: "2026-12-23", summary: "Header actions step: the import preview warns about shifts already saved on that date and still imports them as updates." },
        { version: "1.2.4", date: "2026-12-22", summary: "Header actions step: Assign Shift asks before it replaces a shift the staff member already has that day." },
        { version: "1.2.3", date: "2026-12-22", summary: "Header actions step: Import Excel also reads a monthly grid (one row per staff member, one column per day)." },
        { version: "1.2.2", date: "2026-12-22", summary: "Header actions step: ⋮ menu order is now Import Excel, Export, Template." },
        { version: "1.2.1", date: "2026-12-22", summary: "Header actions step: Refresh, Export, Template and Import Excel moved into the ⋮ menu." },
        { version: "1.2.0", date: "2026-12-22", summary: "Header actions step mentions the new Import Excel button and its preview." },
        { version: "1.1.0", date: "2026-12-22", summary: "Header actions step mentions the new Export and Template buttons." },
        { version: "1.0.0", date: "2026-12-21", summary: "New: Shift Schedule page introduction." },
    ],
};
