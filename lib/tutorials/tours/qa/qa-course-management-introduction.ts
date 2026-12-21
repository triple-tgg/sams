import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of QA › Training › Course Management (/qa/course-management).
 * Read-only: every step only highlights (no requiredAction); buttons that
 * change data are explained, never clicked.
 * Content: messages/en.json › Tutorials.qa-course-management-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const qaCourseManagementIntroduction: Tutorial = {
    id: "qa-course-management-introduction",
    module: "qa",
    feature: "course-management",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Course Management › View"],
    permissions: { allOf: [{ menuCodes: MENU.QA_COURSE_MANAGEMENT, action: "canView" }] },
    entryRoute: "/qa/course-management",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/qa/course-management/page.tsx",
        "app/[locale]/(protected)/qa/course-management/components/CourseTable.tsx",
        "app/[locale]/(protected)/qa/course-management/components/TrainingNeedsMatrix.tsx",
    ],
    relatedComponents: ["CourseManagementPage", "CourseTable", "TrainingNeedsMatrix"],
    relatedBusinessRules: [
        "Export needs canExport; Template, Import and Add Course need canCreate",
        "Row Edit needs canEdit, Delete needs canDelete (with confirmation)",
        "Matrix filters by department only; positions are listed but not selectable",
        "Matrix cells are editable only with canEdit",
    ],
    steps: [
        { id: "overview" },
        {
            id: "header-actions",
            target: "qa.course-management.header-actions",
            placement: "bottom-right",
            // The buttons here are permission-guarded: without them the area is empty.
            permissions: { anyOf: [{ menuCodes: MENU.QA_COURSE_MANAGEMENT, action: ["canExport", "canCreate"] }] },
        },
        { id: "view-toggle", target: "qa.course-management.view-toggle", placement: "right" },
        { id: "sidebar", target: "qa.course-management.sidebar", placement: "right" },
        { id: "stats", target: "qa.course-management.stats", placement: "bottom" },
        { id: "search", target: "qa.course-management.search", placement: "bottom" },
        { id: "table", target: "qa.course-management.table-header", placement: "bottom" },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Course Management page introduction." }],
};
