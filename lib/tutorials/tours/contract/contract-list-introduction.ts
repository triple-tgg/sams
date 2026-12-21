import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Contract (/contract).
 * Read-only: every step only highlights (no requiredAction); New Contract,
 * Edit and Delete are explained, never clicked, and the contract dialog is
 * never opened (its first Next uploads the attached file).
 * Content: messages/en.json › Tutorials.contract-list-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const contractListIntroduction: Tutorial = {
    id: "contract-list-introduction",
    module: "contract",
    feature: "list",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Contract › View"],
    permissions: { allOf: [{ menuCodes: MENU.CONTRACT, action: "canView" }] },
    entryRoute: "/contract",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/contract/page.tsx",
        "app/[locale]/(protected)/contract/components/ContractFilters.tsx",
        "app/[locale]/(protected)/contract/components/ContractTable.tsx",
        "app/[locale]/(protected)/contract/components/ContractDialog.tsx",
        "lib/utils/contractExpiry.ts",
    ],
    relatedComponents: ["ContractPage", "ContractFilters", "ContractTable", "ContractDialog"],
    relatedBusinessRules: [
        "New Contract needs Contract › Create; Edit needs Contract › Edit; Delete needs Contract › Delete and asks for the user's credentials",
        "View and View Log are available to everyone who can open the page",
        "Contracts expiring within 3 or 6 months get a warning badge (lib/utils/contractExpiry.ts)",
        "Contract No. applies 400 ms after typing stops (Search / Enter at once); the other filters apply at once",
    ],
    steps: [
        { id: "overview" },
        {
            id: "new-contract",
            target: "contract.list.header-actions",
            placement: "bottom-right",
            // The only button here is behind canCreate: without it the area is empty.
            permissions: { anyOf: [{ menuCodes: MENU.CONTRACT, action: "canCreate" }] },
        },
        { id: "filters", target: "contract.list.filters", placement: "bottom" },
        { id: "table", target: "contract.list.table-header", placement: "bottom" },
        { id: "row-actions", target: "contract.list.row-actions", placement: "left", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Contract page introduction." }],
};
