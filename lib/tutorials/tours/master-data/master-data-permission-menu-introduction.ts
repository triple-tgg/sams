import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Master Data › Permission Menus (/master-data/permission-menu).
 * Read-only: every step only highlights (no requiredAction); add, edit,
 * delete and save buttons are explained, never clicked.
 * Content: messages/en.json › Tutorials.master-data-permission-menu-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const masterDataPermissionMenuIntroduction: Tutorial = {
    id: "master-data-permission-menu-introduction",
    module: "master-data",
    feature: "permission-menu",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Permission Menus › View"],
    permissions: { allOf: [{ menuCodes: MENU.MASTER_DATA_ROLE, action: "canView" }] },
    entryRoute: "/master-data/permission-menu",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/master-data/permission-menu/page.tsx",
    ],
    relatedComponents: ["PermissionMenuPage", "MenuRow"],
    relatedBusinessRules: [
        "Uses the Role permission code",
        "Drag to reorder needs Edit; the new order is saved only with Save Order; the sidebar follows the saved order",
    ],
    steps: [
        { id: "overview" },
        {
            id: "add",
            target: "master-data.permission-menu.add",
            placement: "bottom-right",
            // The only button here is behind canCreate: without it the area is empty.
            permissions: { anyOf: [{ menuCodes: MENU.MASTER_DATA_ROLE, action: "canCreate" }] },
        },
        { id: "toolbar", target: "master-data.permission-menu.toolbar", placement: "bottom" },
        { id: "columns", target: "master-data.permission-menu.columns", placement: "bottom", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Permission Menus page introduction." }],
};
