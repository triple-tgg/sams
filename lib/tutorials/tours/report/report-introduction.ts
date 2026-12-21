import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Report (/report).
 * Read-only: every step only highlights (no requiredAction); Download is
 * explained, never clicked.
 * Content: messages/en.json › Tutorials.report-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const reportIntroduction: Tutorial = {
    id: "report-introduction",
    module: "report",
    feature: "report",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Report › View"],
    permissions: { allOf: [{ menuCodes: MENU.REPORT, action: "canView" }] },
    entryRoute: "/report",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/report/page.tsx",
        "app/[locale]/(protected)/report/data.ts",
        "app/[locale]/(protected)/report/components/ReportFormFilter.tsx",
        "app/[locale]/(protected)/report/components/reportFormSchema.ts",
        "app/[locale]/(protected)/report/components/CardList.tsx",
        "components/report/ReportDownloadButton.tsx",
    ],
    relatedComponents: ["ReportPage", "ReportFormFilter", "CardList", "ReportDownloadButton"],
    relatedBusinessRules: [
        "From and To dates are required; From must be on or before To, otherwise downloads are disabled",
        "Reports: Equipment, Parts & Tools, THF Document; each downloads as Excel (.xlsx) or CSV",
        "Download needs Report › Export",
    ],
    steps: [
        { id: "overview" },
        { id: "filters", target: "report.page.filters", placement: "bottom" },
        { id: "quick-range", target: "report.page.quick-range", placement: "bottom-right" },
        { id: "reports", target: "report.page.report-list", placement: "top" },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Report page introduction." }],
};
