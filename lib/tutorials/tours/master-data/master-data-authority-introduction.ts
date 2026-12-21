import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Master Data › Authority (/master-data/customer-airline/authority).
 * Read-only: every step only highlights (no requiredAction); add, edit,
 * delete and save buttons are explained, never clicked.
 * Content: messages/en.json › Tutorials.master-data-authority-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const masterDataAuthorityIntroduction: Tutorial = {
    id: "master-data-authority-introduction",
    module: "master-data",
    feature: "authority",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Authority › View"],
    permissions: { allOf: [{ menuCodes: MENU.MASTER_DATA_AUTHORITY, action: "canView" }] },
    entryRoute: "/master-data/customer-airline/authority",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/master-data/customer-airline/authority/page.tsx",
    ],
    relatedComponents: ["AuthorityPage"],
    relatedBusinessRules: [
        "Add needs Create; Edit / Delete need Edit / Delete",
    ],
    steps: [
        { id: "overview" },
        {
            id: "add",
            target: "master-data.authority.header-actions",
            placement: "bottom-right",
            // The only button here is behind canCreate: without it the area is empty.
            permissions: { anyOf: [{ menuCodes: MENU.MASTER_DATA_AUTHORITY, action: "canCreate" }] },
        },
        { id: "search", target: "master-data.authority.search", placement: "bottom-left" },
        { id: "table", target: "master-data.authority.table-header", placement: "bottom", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Authority page introduction." }],
};
