import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Interactive tutorial: find a flight. Every action is read-only — typing in
 * the search box and running the list query (GET-style list request). No
 * record is created, changed or deleted.
 * Content: messages/en.json › Tutorials.flight-list-search-practice
 */
export const flightListSearchPractice: Tutorial = {
    id: "flight-list-search-practice",
    module: "flight",
    feature: "flight-list",
    version: "1.0.0",
    type: "interactive",
    status: "active",
    roles: ["Any role with Flight List › View"],
    permissions: { allOf: [{ menuCodes: MENU.FLIGHT_LIST, action: "canView" }] },
    entryRoute: "/flight/list",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/flight/list/components/list-table.tsx",
        "app/[locale]/(protected)/flight/list/page.tsx",
    ],
    relatedComponents: ["ListTable"],
    relatedBusinessRules: ["Search submits the filter form and reloads the list from page 1 (onSubmit)"],
    steps: [
        {
            id: "type-flight-number",
            target: "flight.list.search",
            placement: "bottom",
            requiredAction: { completion: { type: "input-value", pattern: "\\S" }, safety: "read-only" },
        },
        {
            id: "run-search",
            target: "flight.list.search-button",
            placement: "bottom",
            requiredAction: { completion: { type: "click" }, safety: "read-only", autoAdvance: true },
        },
        { id: "read-results", target: "flight.list.table", placement: "top", timeoutMs: 10000 },
        { id: "clear-search", target: "flight.list.search-actions", placement: "bottom" },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "Pilot: interactive flight search." }],
};
