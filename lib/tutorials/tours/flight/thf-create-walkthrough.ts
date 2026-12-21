import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Guided tour: open the THF form for a flight and learn its parts.
 *
 * Users open a THF from a Flight List row (row menu › Create THF / Edit THF),
 * which shows CreateThfModal. The /flight/thf/create page is not linked from
 * anywhere, so the tour follows the modal.
 *
 * Safety: the user only opens the row menu and the form. Opening the form
 * reads the flight and master data and saves nothing. Inside the form every
 * step is highlight-only (disableInteraction): Next Step saves the current
 * THF step to the server (usePushThf on Flight Info), Draft and Submit save
 * too, so the tour never lets the user press them.
 *
 * Content: messages/en.json › Tutorials.thf-create-walkthrough
 * Behaviour read from columns.tsx, CreateThfModal.tsx, modal-step-wrapper.tsx
 * and FlightStep/index.tsx (2026-12-21).
 */
export const thfCreateWalkthrough: Tutorial = {
    id: "thf-create-walkthrough",
    module: "flight",
    feature: "thf-create",
    version: "1.0.0",
    type: "guided-tour",
    status: "active",
    roles: ["Any role with Flight List › View and THF › Create or Edit"],
    permissions: {
        allOf: [{ menuCodes: MENU.FLIGHT_LIST, action: "canView" }],
        anyOf: [{ menuCodes: MENU.THF, action: ["canCreate", "canEdit"] }],
    },
    entryRoute: "/flight/list",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/flight/list/components/columns.tsx",
        "app/[locale]/(protected)/flight/list/components/list-table.tsx",
        "app/[locale]/(protected)/flight/thf/create/components/CreateThfModal.tsx",
        "app/[locale]/(protected)/flight/thf/create/components/modal-step-wrapper.tsx",
        "app/[locale]/(protected)/flight/thf/create/components/FlightStep/index.tsx",
        "app/[locale]/(protected)/flight/thf/create/components/FlightStep/useFlightSubmission.ts",
    ],
    relatedComponents: ["FlightActionsMenu", "CreateThfModal", "ModalStepWrapper", "VerticalStepper", "MobileStepper", "FlightStep"],
    relatedBusinessRules: [
        "Row menu shows Create THF when the flight state is plan (THF › Create), otherwise Edit THF (THF › Edit); hidden once a Pre-Invoice is issued or the THF is locked (columns.tsx showThf)",
        "New THF: steps open in order; Edit THF: any step can be opened from the stepper (canNavigate = isEdit)",
        "Next Step saves the current step before moving on; Draft is on the last step only and hidden while a revision is requested",
        "Required fields are marked * (FlightStep/schema.ts)",
    ],
    steps: [
        // Not the whole table: with many rows it is taller than the screen and the card ends up off-screen.
        { id: "find-flight", target: "flight.list.search", placement: "bottom" },
        {
            id: "open-row-menu",
            target: "flight.list.row-actions",
            placement: "left",
            timeoutMs: 10000,
            // Radix opens the menu on pointerdown and then blocks pointer events, so the click
            // never reaches the button: wait for the menu's THF item instead.
            requiredAction: {
                completion: { type: "element-visible", target: "flight.list.row-thf" },
                safety: "read-only",
                autoAdvance: true,
            },
        },
        {
            id: "choose-thf",
            target: "flight.list.row-thf",
            placement: "left",
            // Opening the form only loads the flight and master data.
            requiredAction: {
                completion: { type: "element-visible", target: "flight.thf-form.actions" },
                safety: "read-only",
                autoAdvance: true,
            },
        },
        {
            id: "form-steps",
            target: "flight.thf-form.stepper",
            responsiveTargets: [{ below: 1024, target: "flight.thf-form.stepper-mobile" }],
            placement: "right",
            timeoutMs: 10000,
        },
        {
            id: "airlines-info",
            target: "flight.thf-form.airlines-info",
            placement: "bottom",
            // FlightStep shows a spinner until the flight detail has loaded.
            timeoutMs: 10000,
        },
        { id: "aircraft-engine", target: "flight.thf-form.aircraft-engine", placement: "bottom" },
        { id: "schedule", target: "flight.thf-form.schedule", placement: "top" },
        { id: "document-info", target: "flight.thf-form.document-info", placement: "top" },
        { id: "form-actions", target: "flight.thf-form.actions", placement: "top" },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: guided tour of creating a THF from a Flight List row." }],
};
