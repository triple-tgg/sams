import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Roster › Engine Summary (/roster/aircraft-type-summary).
 * Read-only page and read-only tour: every step only highlights.
 * Content: messages/en.json › Tutorials.roster-engine-summary-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const rosterEngineSummaryIntroduction: Tutorial = {
    id: "roster-engine-summary-introduction",
    module: "roster",
    feature: "engine-summary",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Engine Summary › View"],
    permissions: { allOf: [{ menuCodes: MENU.AIRCRAFT_TYPE_SUMMARY, action: "canView" }] },
    entryRoute: "/roster/aircraft-type-summary",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/roster/aircraft-type-summary/page.tsx",
        "lib/api/roster/engineSummary.ts",
    ],
    relatedComponents: ["AircraftTypeSummaryPage", "EngineCombinationsDrawer"],
    relatedBusinessRules: [
        "Coverage status per engine variant: NO_* = red, LOW* = amber, otherwise green",
        "Clicking an engine row shows its aircraft-engine combinations (read-only)",
    ],
    steps: [
        { id: "overview" },
        { id: "filters", target: "roster.engine-summary.filters", placement: "bottom-right" },
        { id: "kpis", target: "roster.engine-summary.kpis", placement: "bottom" },
        { id: "table", target: "roster.engine-summary.table-header", placement: "bottom", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Engine Summary page introduction." }],
};
