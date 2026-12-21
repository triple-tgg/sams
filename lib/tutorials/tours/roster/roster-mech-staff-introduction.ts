import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Roster › Mech Staff (/roster/mech-staff).
 * Read-only page and read-only tour: every step only highlights.
 * Content: messages/en.json › Tutorials.roster-mech-staff-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const rosterMechStaffIntroduction: Tutorial = {
    id: "roster-mech-staff-introduction",
    module: "roster",
    feature: "mech-staff",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Mech Staff › View"],
    permissions: { allOf: [{ menuCodes: MENU.MECH_STAFF, action: "canView" }] },
    entryRoute: "/roster/mech-staff",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/roster/mech-staff/page.tsx",
        "app/[locale]/(protected)/roster/certifying-staff/CertifyingStaffView.tsx",
        "app/[locale]/(protected)/roster/certifying-staff/amelMatrix.ts",
        "app/[locale]/(protected)/roster/certifying-staff/authMatrix.ts",
        "app/[locale]/(protected)/roster/components/RosterUi.tsx",
        "lib/api/roster/certifyingStaff.ts",
        "lib/roster/useRosterData.ts",
    ],
    relatedComponents: ["CertifyingStaffView", "AircraftEngineFilter", "StatTile", "StationSelect"],
    relatedBusinessRules: [
        "Same view as Certifying Staff with variant \"mech\": AMEL tab only, no Valid CS tile",
        "Read-only page: no create, edit or delete",
    ],
    steps: [
        { id: "overview" },
        { id: "kpis", target: "roster.staff.kpis", placement: "bottom" },
        { id: "filters", target: "roster.staff.filters", placement: "bottom" },
        { id: "matrix", target: "roster.staff.matrix-title", placement: "bottom", timeoutMs: 10000 },
        { id: "legend", target: "roster.staff.legend", placement: "top", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Mech Staff page introduction." }],
};
