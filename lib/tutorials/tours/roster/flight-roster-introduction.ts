import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Roster › Flight Roster (/roster/flight-roster) on main.
 * The Roster Platform rebuild (feat/roster-platform, /roster/flights) is not
 * merged; when it replaces this page, retire or replace this tutorial.
 *
 * Read-only: every step only highlights (no requiredAction). Add Flight is
 * shown but cannot be clicked during the tour.
 *
 * Content: messages/en.json › Tutorials.flight-roster-introduction
 * Behaviour read from flight-roster/page.tsx, RosterUi.tsx,
 * flight-timeline/utils.ts (getMissingStaff) and TimelineLegend.tsx (2026-12-21).
 */
export const flightRosterIntroduction: Tutorial = {
    id: "flight-roster-introduction",
    module: "roster",
    feature: "flight-roster",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Flight Roster › View"],
    permissions: { allOf: [{ menuCodes: MENU.FLIGHT_ROSTER, action: "canView" }] },
    entryRoute: "/roster/flight-roster",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/roster/flight-roster/page.tsx",
        "app/[locale]/(protected)/roster/components/RosterUi.tsx",
        "components/flight-timeline/TimelineLegend.tsx",
        "components/flight-timeline/utils.ts",
        "lib/roster/useRosterData.ts",
    ],
    relatedComponents: ["FlightRosterPage", "RosterHeader", "StationSelect", "WeekNav", "StatTile", "ChipRow", "WeekFlightTimeline", "CustomFlightTimeline", "TimelineLegend"],
    relatedBusinessRules: [
        "Opens on station BKK (DEFAULT_ROSTER_STATION) and the current week (Mon–Sun); times are local",
        "Missing CS / Missing MECH = active (not cancelled) flights with no certifying staff / mechanic assigned (getMissingStaff)",
        "Planning and Current can't both be off; chips filter by carrier and aircraft type, none selected = all",
        "Add Flight needs Flight Roster › Create; the Edit button in Table view needs Flight Roster › Edit and an unlocked THF",
    ],
    steps: [
        { id: "overview" },
        { id: "station", target: "roster.flight-roster.station", placement: "bottom" },
        { id: "week", target: "roster.flight-roster.week", placement: "bottom" },
        { id: "view", target: "roster.flight-roster.view", placement: "bottom" },
        {
            id: "add-flight",
            target: "roster.flight-roster.add-flight",
            placement: "bottom-right",
            permissions: { allOf: [{ menuCodes: MENU.FLIGHT_ROSTER, action: "canCreate" }] },
        },
        { id: "stats", target: "roster.flight-roster.stats", placement: "bottom" },
        { id: "filters", target: "roster.flight-roster.filters", placement: "bottom" },
        {
            id: "legend",
            target: "roster.flight-roster.legend",
            placement: "top",
            // Shown only after the flights load, in Week or Day view, when at least one flight matches.
            timeoutMs: 10000,
        },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Flight Roster page introduction." }],
};
