import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Roster › Certifying Staff (/roster/certifying-staff).
 * Read-only page and read-only tour: every step only highlights.
 * Content: messages/en.json › Tutorials.roster-certifying-staff-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const rosterCertifyingStaffIntroduction: Tutorial = {
    id: "roster-certifying-staff-introduction",
    module: "roster",
    feature: "certifying-staff",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Certifying Staff › View"],
    permissions: { allOf: [{ menuCodes: MENU.CERTIFYING_STAFF, action: "canView" }] },
    entryRoute: "/roster/certifying-staff",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/roster/certifying-staff/page.tsx",
        "app/[locale]/(protected)/roster/certifying-staff/CertifyingStaffView.tsx",
        "app/[locale]/(protected)/roster/certifying-staff/amelMatrix.ts",
        "app/[locale]/(protected)/roster/certifying-staff/authMatrix.ts",
        "app/[locale]/(protected)/roster/components/RosterUi.tsx",
        "lib/api/roster/certifyingStaff.ts",
        "lib/roster/useRosterData.ts",
    ],
    relatedComponents: ["CertifyingStaffView", "AircraftEngineFilter", "StatTile", "StationSelect"],
    relatedBusinessRules: [
        "AMEL tab: aircraft & engine licence per person (True = qualified)",
        "Aircraft Licence tab: customer airline authorizations per aircraft subtype",
        "Read-only page: no create, edit or delete",
    ],
    steps: [
        { id: "overview" },
        { id: "kpis", target: "roster.staff.kpis", placement: "bottom" },
        { id: "tabs", target: "roster.staff.tabs", placement: "bottom-left" },
        { id: "filters", target: "roster.staff.filters", placement: "bottom" },
        { id: "matrix", target: "roster.staff.matrix-title", placement: "bottom", timeoutMs: 10000 },
        { id: "legend", target: "roster.staff.legend", placement: "top", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Certifying Staff page introduction." }],
};
