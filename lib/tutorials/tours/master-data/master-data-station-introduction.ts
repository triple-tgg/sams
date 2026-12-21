import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Master Data › Station (/master-data/station).
 * Read-only: every step only highlights (no requiredAction); add, edit,
 * delete and save buttons are explained, never clicked.
 * Content: messages/en.json › Tutorials.master-data-station-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const masterDataStationIntroduction: Tutorial = {
    id: "master-data-station-introduction",
    module: "master-data",
    feature: "station",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Station › View"],
    permissions: { allOf: [{ menuCodes: MENU.MASTER_DATA_STATION, action: "canView" }] },
    entryRoute: "/master-data/station",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/master-data/station/page.tsx",
    ],
    relatedComponents: ["StationPage"],
    relatedBusinessRules: [
        "Add needs Create; Edit / Delete need Edit / Delete",
    ],
    steps: [
        { id: "overview" },
        { id: "header-actions", target: "master-data.station.header-actions", placement: "bottom-right" },
        { id: "filters", target: "master-data.station.filters", placement: "bottom" },
        { id: "table", target: "master-data.station.table-header", placement: "bottom", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Station page introduction." }],
};
