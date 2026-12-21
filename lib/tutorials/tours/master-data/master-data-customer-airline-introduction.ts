import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Master Data › Customer Airline (/master-data/customer-airline).
 * Read-only: every step only highlights (no requiredAction); add, edit,
 * delete and save buttons are explained, never clicked.
 * Content: messages/en.json › Tutorials.master-data-customer-airline-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const masterDataCustomerAirlineIntroduction: Tutorial = {
    id: "master-data-customer-airline-introduction",
    module: "master-data",
    feature: "customer-airline",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Customer Airline › View"],
    permissions: { allOf: [{ menuCodes: MENU.MASTER_DATA_CUSTOMER_AIRLINE, action: "canView" }] },
    entryRoute: "/master-data/customer-airline",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/master-data/customer-airline/page.tsx",
        "app/[locale]/(protected)/master-data/customer-airline/components/AirlineFormDialog.tsx",
        "app/[locale]/(protected)/master-data/customer-airline/components/ConfirmCredentialsDialog.tsx",
    ],
    relatedComponents: ["CustomerAirlinePage", "AirlineFormDialog"],
    relatedBusinessRules: [
        "Add needs Create; Edit / Delete need Edit / Delete; Delete asks for the user's credentials",
    ],
    steps: [
        { id: "overview" },
        { id: "header-actions", target: "master-data.customer-airline.header-actions", placement: "bottom-right" },
        { id: "filters", target: "master-data.customer-airline.filters", placement: "bottom" },
        { id: "table", target: "master-data.customer-airline.table-header", placement: "bottom", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Customer Airline page introduction." }],
};
