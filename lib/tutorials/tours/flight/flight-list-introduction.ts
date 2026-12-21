import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction + guided tour of Flight List (/flight/list).
 * Content: messages/en.json › Tutorials.flight-list-introduction
 * Behaviour described here was read from list-table.tsx (2026-12-21).
 */
export const flightListIntroduction: Tutorial = {
    id: "flight-list-introduction",
    module: "flight",
    feature: "flight-list",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Flight List › View"],
    permissions: { allOf: [{ menuCodes: MENU.FLIGHT_LIST, action: "canView" }] },
    entryRoute: "/flight/list",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/flight/list/page.tsx",
        "app/[locale]/(protected)/flight/list/components/list-table.tsx",
        "app/[locale]/(protected)/flight/list/components/DateRange.tsx",
        "app/[locale]/(protected)/flight/list/components/FilterRange.tsx",
        "app/[locale]/(protected)/flight/list/components/columns.tsx",
    ],
    relatedComponents: ["ListTable", "DateRangeFilter", "FilterRange", "PermissionActionGuard"],
    relatedBusinessRules: [
        "Station / Airline / Date Range changes run the search immediately (list-table.tsx)",
        "Reset sets the date range to yesterday–today (handleResetFilters)",
        "Cancelled rows: red left border; Revision Required rows: amber (lib/utils/thfStatus.ts)",
        "Add Flight / Import need Flight List › Create; Template needs Create or Export; Timeline needs Flight Timeline › View",
    ],
    steps: [
        { id: "overview", target: "flight.list.header", placement: "bottom" },
        { id: "flight-number", target: "flight.list.search", placement: "bottom" },
        { id: "station", target: "flight.list.station-filter", placement: "bottom" },
        { id: "airline", target: "flight.list.airline-filter", placement: "bottom" },
        { id: "date-range", target: "flight.list.date-filter", placement: "bottom" },
        { id: "search-reset", target: "flight.list.search-actions", placement: "bottom" },
        { id: "quick-range", target: "flight.list.quick-range", placement: "bottom" },
        {
            id: "results",
            target: "flight.list.table",
            placement: "top",
            // The table only renders after the list query finishes (TableSkeleton before).
            timeoutMs: 10000,
        },
        {
            id: "actions",
            target: "flight.list.actions",
            responsiveTargets: [{ below: 1024, target: "flight.list.actions-mobile" }],
            placement: "bottom-right",
            permissions: {
                anyOf: [
                    { menuCodes: MENU.FLIGHT_LIST, action: ["canCreate", "canExport"] },
                    { menuCodes: MENU.FLIGHT_TIMELINE, action: "canView" },
                ],
            },
        },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "Pilot: Flight List page introduction." }],
};
