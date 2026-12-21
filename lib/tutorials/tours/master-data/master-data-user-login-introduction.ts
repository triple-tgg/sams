import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Master Data › User Login (/master-data/user-login).
 * Read-only: every step only highlights (no requiredAction); add, edit,
 * delete and save buttons are explained, never clicked.
 * Content: messages/en.json › Tutorials.master-data-user-login-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const masterDataUserLoginIntroduction: Tutorial = {
    id: "master-data-user-login-introduction",
    module: "master-data",
    feature: "user-login",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with User Login › View"],
    permissions: { allOf: [{ menuCodes: MENU.MASTER_DATA_USER_LOGIN, action: "canView" }] },
    entryRoute: "/master-data/user-login",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/master-data/user-login/page.tsx",
    ],
    relatedComponents: ["UserLoginPage"],
    relatedBusinessRules: [
        "Add needs Create; Edit / Delete need Edit / Delete",
    ],
    steps: [
        { id: "overview" },
        { id: "header-actions", target: "master-data.user-login.header-actions", placement: "bottom-right" },
        { id: "filters", target: "master-data.user-login.filters", placement: "bottom" },
        { id: "table", target: "master-data.user-login.table-header", placement: "bottom", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: User Login page introduction." }],
};
