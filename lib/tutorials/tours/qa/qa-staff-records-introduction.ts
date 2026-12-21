import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of QA › QA Document › Staff Records (/qa/qa-document/work-experience-records).
 * Read-only: every step only highlights (no requiredAction); buttons that
 * change data are explained, never clicked.
 * Content: messages/en.json › Tutorials.qa-staff-records-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const qaStaffRecordsIntroduction: Tutorial = {
    id: "qa-staff-records-introduction",
    module: "qa",
    feature: "staff-records",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Staff Records › View"],
    permissions: { allOf: [{ menuCodes: MENU.QA_DOC_WORK_EXPERIENCE, action: "canView" }] },
    entryRoute: "/qa/qa-document/work-experience-records",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/qa/qa-document/work-experience-records/page.tsx",
        "app/[locale]/(protected)/qa/qa-document/work-experience-records/components/CertifyingStaffPreview.tsx",
        "app/[locale]/(protected)/qa/qa-document/work-experience-records/components/WorkExperiencePreview.tsx",
    ],
    relatedComponents: ["WorkExperienceRecordsPage", "CertifyingStaffPreview", "WorkExperiencePreview"],
    relatedBusinessRules: [
        "Documents menu opens previews: Employee Profile, Certifying Staff, Work Experience",
        "Below xl width the Department / Position filters move into a Filters button",
    ],
    steps: [
        { id: "overview" },
        { id: "filters", target: "qa.staff-records.filters", placement: "bottom" },
        { id: "table", target: "qa.staff-records.table-header", placement: "bottom" },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Staff Records page introduction." }],
};
