import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Master Data › Role & Permission (/master-data/role).
 * Read-only: every step only highlights (no requiredAction); add, edit,
 * delete and save buttons are explained, never clicked.
 * Content: messages/en.json › Tutorials.master-data-role-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const masterDataRoleIntroduction: Tutorial = {
    id: "master-data-role-introduction",
    module: "master-data",
    feature: "role",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Role & Permission › View"],
    permissions: { allOf: [{ menuCodes: MENU.MASTER_DATA_ROLE, action: "canView" }] },
    entryRoute: "/master-data/role",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/master-data/role/page.tsx",
        "lib/permission-utils.ts",
    ],
    relatedComponents: ["RolePage", "PermissionPanel", "RoleFormDialog"],
    relatedBusinessRules: [
        "Permissions per menu: View, Create, Edit, Delete, Export",
        "Save Permissions needs Role \u203a Edit; Add role needs Role \u203a Create",
    ],
    steps: [
        { id: "overview" },
        { id: "manage-menus", target: "master-data.role.manage-menus", placement: "bottom-right" },
        { id: "roles", target: "master-data.role.role-list", placement: "right" },
        { id: "permission-header", target: "master-data.role.permission-header", placement: "bottom", timeoutMs: 10000 },
        { id: "permission-columns", target: "master-data.role.permission-columns", placement: "bottom", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Role & Permission page introduction." }],
};
