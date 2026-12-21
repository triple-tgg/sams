import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Master Data › Training Venues (/master-data/training-venues).
 * Read-only: every step only highlights (no requiredAction); add, edit,
 * delete and save buttons are explained, never clicked.
 * Content: messages/en.json › Tutorials.master-data-training-venues-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const masterDataTrainingVenuesIntroduction: Tutorial = {
    id: "master-data-training-venues-introduction",
    module: "master-data",
    feature: "training-venues",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Training Venues › View"],
    permissions: { allOf: [{ menuCodes: MENU.MASTER_DATA_TRAINING_VENUE, action: "canView" }] },
    entryRoute: "/master-data/training-venues",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/master-data/training-venues/page.tsx",
    ],
    relatedComponents: ["TrainingVenuesPage"],
    relatedBusinessRules: [
        "Add needs Create; Edit / Delete need Edit / Delete",
    ],
    steps: [
        { id: "overview" },
        { id: "header-actions", target: "master-data.training-venues.header-actions", placement: "bottom-right" },
        { id: "search", target: "master-data.training-venues.search", placement: "bottom-left" },
        { id: "table", target: "master-data.training-venues.table-header", placement: "bottom", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Training Venues page introduction." }],
};
