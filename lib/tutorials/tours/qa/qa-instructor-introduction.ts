import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of QA › Training › Instructor (/qa/instructor).
 * Read-only: every step only highlights (no requiredAction); buttons that
 * change data are explained, never clicked.
 * Content: messages/en.json › Tutorials.qa-instructor-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const qaInstructorIntroduction: Tutorial = {
    id: "qa-instructor-introduction",
    module: "qa",
    feature: "instructor",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Instructor › View"],
    permissions: { allOf: [{ menuCodes: MENU.QA_INSTRUCTOR, action: "canView" }] },
    entryRoute: "/qa/instructor",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/qa/instructor/page.tsx",
        "app/[locale]/(protected)/qa/instructor/components/InstructorFormModal.tsx",
        "app/[locale]/(protected)/qa/instructor/components/InstructorProfileModal.tsx",
    ],
    relatedComponents: ["InstructorPage", "InstructorFormModal", "InstructorProfileModal"],
    relatedBusinessRules: [
        "Add Instructor needs canCreate; Edit and the Active switch need canEdit; Delete needs canDelete",
        "A warning banner lists instructors expired or expiring soon, with a filter to show only them",
    ],
    steps: [
        { id: "overview" },
        {
            id: "add",
            target: "qa.instructor.add",
            placement: "bottom-right",
            // The buttons here are permission-guarded: without them the area is empty.
            permissions: { anyOf: [{ menuCodes: MENU.QA_INSTRUCTOR, action: "canCreate" }] },
        },
        { id: "stats", target: "qa.instructor.stats", placement: "bottom" },
        { id: "filters", target: "qa.instructor.filters", placement: "bottom-right" },
        { id: "table", target: "qa.instructor.table-header", placement: "bottom" },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Instructor page introduction." }],
};
