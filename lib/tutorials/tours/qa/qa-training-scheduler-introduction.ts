import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of QA › Training › Training Scheduler (/qa/training-scheduler).
 * Read-only: every step only highlights (no requiredAction); buttons that
 * change data are explained, never clicked.
 * Content: messages/en.json › Tutorials.qa-training-scheduler-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const qaTrainingSchedulerIntroduction: Tutorial = {
    id: "qa-training-scheduler-introduction",
    module: "qa",
    feature: "training-scheduler",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Training Scheduler › View"],
    permissions: { allOf: [{ menuCodes: MENU.QA_TRAINING_SCHEDULER, action: "canView" }] },
    entryRoute: "/qa/training-scheduler",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/qa/training-scheduler/page.tsx",
        "app/[locale]/(protected)/qa/training-scheduler/components/CalendarView.tsx",
        "app/[locale]/(protected)/qa/training-scheduler/components/SessionDetail.tsx",
    ],
    relatedComponents: ["TrainingSchedulerPage", "CalendarView", "SessionDetail"],
    relatedBusinessRules: [
        "Views: Calendar (default), List, Timeline",
        "New Session needs canCreate; Edit / Delete in the session panel need canEdit / canDelete",
    ],
    steps: [
        { id: "overview" },
        { id: "stats", target: "qa.training-scheduler.stats", placement: "bottom" },
        { id: "toolbar", target: "qa.training-scheduler.toolbar", placement: "bottom" },
        { id: "month-nav", target: "qa.training-scheduler.month-nav", placement: "bottom" },
        { id: "calendar", target: "qa.training-scheduler.day-headers", placement: "bottom" },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Training Scheduler page introduction." }],
};
