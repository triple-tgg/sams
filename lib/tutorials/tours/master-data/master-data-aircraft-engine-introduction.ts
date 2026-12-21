import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Master Data › Aircraft-Engine (/master-data/aircraft-engine).
 * Read-only: every step only highlights (no requiredAction); add, edit,
 * delete and save buttons are explained, never clicked.
 * Content: messages/en.json › Tutorials.master-data-aircraft-engine-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const masterDataAircraftEngineIntroduction: Tutorial = {
    id: "master-data-aircraft-engine-introduction",
    module: "master-data",
    feature: "aircraft-engine",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Aircraft-Engine › View"],
    permissions: { allOf: [{ menuCodes: MENU.MASTER_DATA_AIRCRAFT_ENGINE, action: "canView" }] },
    entryRoute: "/master-data/aircraft-engine",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/master-data/aircraft-engine/page.tsx",
        "app/[locale]/(protected)/master-data/aircraft-engine/components/CombinationsTab.tsx",
        "app/[locale]/(protected)/master-data/aircraft-engine/components/SystemConfigTab.tsx",
        "app/[locale]/(protected)/master-data/aircraft-engine/components/EngineMasterTab.tsx",
        "app/[locale]/(protected)/master-data/aircraft-engine/components/DataQualityBanner.tsx",
    ],
    relatedComponents: ["CombinationsTab", "SystemConfigTab", "EngineMasterTab", "DataQualityBanner"],
    relatedBusinessRules: [
        "Aircraft-Engine combinations are the source of truth; other tables derive from them",
        "Add needs Create; Edit / Delete need Edit / Delete; a combination in use cannot simply be deleted",
    ],
    steps: [
        { id: "overview" },
        { id: "data-quality", target: "master-data.aircraft-engine.data-quality", placement: "bottom", timeoutMs: 10000 },
        { id: "tabs", target: "master-data.aircraft-engine.tabs", placement: "bottom-left" },
        { id: "toolbar", target: "master-data.aircraft-engine.toolbar", placement: "bottom" },
        { id: "table", target: "master-data.aircraft-engine.table-header", placement: "bottom", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Aircraft-Engine page introduction." }],
};
