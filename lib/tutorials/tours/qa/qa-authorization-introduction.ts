import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of QA › Authorization (/qa/authorization).
 * Read-only: every step only highlights (no requiredAction); buttons that
 * change data are explained, never clicked.
 * Content: messages/en.json › Tutorials.qa-authorization-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const qaAuthorizationIntroduction: Tutorial = {
    id: "qa-authorization-introduction",
    module: "qa",
    feature: "authorization",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Authorization › View"],
    permissions: { allOf: [{ menuCodes: MENU.QA_AUTHORIZATION, action: "canView" }] },
    entryRoute: "/qa/authorization",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/qa/authorization/page.tsx",
        "app/[locale]/(protected)/qa/authorization/components/tabs/OverviewTab.tsx",
        "app/[locale]/(protected)/qa/authorization/components/tabs/MonitoringCrsTab.tsx",
        "app/[locale]/(protected)/qa/authorization/components/tabs/CustomerAuthTab.tsx",
        "app/[locale]/(protected)/qa/authorization/components/tabs/AuthorityAuthTab.tsx",
    ],
    relatedComponents: ["AuthorizationPage", "OverviewTab", "MonitoringCrsTab", "CustomerAuthTab", "AuthorityAuthTab"],
    relatedBusinessRules: [
        "Visible tabs: Dashboard, Monitoring CRS, Customer, Authority (SAMS Auth and Mech are hidden)",
        "CRS ready = valid SAMS and at least 1 valid customer authorization",
    ],
    steps: [
        { id: "overview" },
        { id: "tabs", target: "qa.authorization.tabs", placement: "bottom-left" },
        { id: "metrics", target: "qa.authorization.metrics", placement: "bottom" },
        { id: "health", target: "qa.authorization.health", placement: "left" },
        { id: "expiry", target: "qa.authorization.expiry-outlook", placement: "top" },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Authorization page introduction." }],
};
