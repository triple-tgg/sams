import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Guided tour: the ⋯ menu at the end of a Flight List row.
 *
 * Safety: the user only opens the menu. The tour explains the items and never
 * selects one: Edit Flight, Create / Edit THF and Request Edit open forms that
 * save, Cancel Flight and Delete Flight change data. The menu closes when the
 * user presses Esc, clicks outside it or finishes the tour.
 *
 * On Flight List the menu gets no Pre-Invoice, Lock THF, Request Revision or
 * Review Edit Request handlers (list-table.tsx), so those items never show
 * here and the text does not mention them.
 *
 * Content: messages/en.json › Tutorials.flight-list-row-actions
 * Behaviour read from columns.tsx (FlightActionsMenu) and list-table.tsx (2026-12-21).
 */
export const flightListRowActions: Tutorial = {
    id: "flight-list-row-actions",
    module: "flight",
    feature: "row-actions",
    version: "1.0.0",
    type: "guided-tour",
    status: "active",
    roles: ["Any role with Flight List › View"],
    permissions: { allOf: [{ menuCodes: MENU.FLIGHT_LIST, action: "canView" }] },
    entryRoute: "/flight/list",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/flight/list/components/columns.tsx",
        "app/[locale]/(protected)/flight/list/components/list-table.tsx",
        "lib/utils/thfStatus.ts",
    ],
    relatedComponents: ["FlightActionsMenu"],
    relatedBusinessRules: [
        "Edit Flight: Flight List › Edit, hidden once the THF is locked",
        "Create THF for a planned flight (THF › Create), otherwise Edit THF (THF › Edit); hidden once a Pre-Invoice is issued or the THF is locked; marked Revision Required or Pending Approval",
        "Request Edit: THF › Edit, only after a Pre-Invoice is issued and before the THF is locked",
        "Preview THF: THF › View, not for planned flights; View Attachment only when the flight has a file",
        "Cancel Flight and Delete Flight: Flight List › Delete; Delete is disabled once a Pre-Invoice is issued or the THF is locked",
        "Cancelled flights have a disabled menu",
    ],
    steps: [
        { id: "overview" },
        {
            id: "open-menu",
            target: "flight.list.row-menu-trigger",
            placement: "left",
            timeoutMs: 10000,
            // Radix opens the menu on pointerdown and then blocks pointer events,
            // so wait for the menu itself instead of a click on the button.
            requiredAction: {
                completion: { type: "element-visible", target: "flight.list.row-menu" },
                safety: "read-only",
                autoAdvance: true,
            },
        },
        { id: "menu-items", target: "flight.list.row-menu", placement: "left" },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Flight List row menu tour." }],
};
