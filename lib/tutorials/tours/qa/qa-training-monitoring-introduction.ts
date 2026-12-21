import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of QA › Training › Monitoring (/qa/monitoring).
 * Read-only: every step only highlights (no requiredAction); buttons that
 * change data are explained, never clicked.
 * Content: messages/en.json › Tutorials.qa-training-monitoring-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const qaTrainingMonitoringIntroduction: Tutorial = {
    id: "qa-training-monitoring-introduction",
    module: "qa",
    feature: "training-monitoring",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Monitoring › View"],
    permissions: { allOf: [{ menuCodes: MENU.QA_TRAINING_MONITORING, action: "canView" }] },
    entryRoute: "/qa/monitoring",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/qa/monitoring/page.tsx",
        "app/[locale]/(protected)/qa/monitoring/components/TrainingCalendar.tsx",
        "app/[locale]/(protected)/qa/monitoring/components/TrainingRecordTab.tsx",
    ],
    relatedComponents: ["TrainingMonitoringPage", "TrainingCalendar", "TrainingRecordTab"],
    relatedBusinessRules: [
        "Expiry bands: Expired, Critical (< 30 days), Warning (30–90 days)",
        "Clicking a month card opens a read-only list of the staff whose training expires that month",
    ],
    steps: [
        { id: "overview" },
        { id: "tabs", target: "qa.monitoring.tabs", placement: "bottom-left" },
        { id: "year", target: "qa.monitoring.year-nav", placement: "bottom-right" },
        { id: "kpis", target: "qa.monitoring.kpis", placement: "bottom" },
        { id: "course-filter", target: "qa.monitoring.course-filter", placement: "bottom-left" },
        { id: "expiry-summary", target: "qa.monitoring.expiry-summary", placement: "bottom" },
        { id: "months", target: "qa.monitoring.month-grid", placement: "top" },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Monitoring page introduction." }],
};
