import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Invoice (/invoice).
 *
 * Read-only: every step only highlights (no requiredAction). The page holds
 * finance actions — Create Invoice (maps services and creates the
 * Pre-Invoice / Draft Invoice), Request Revision, Lock THF, Review Edit
 * Request — so the tour only explains them and never lets the user click.
 *
 * Content: messages/en.json › Tutorials.invoice-introduction
 * Behaviour read from invoice/page.tsx, InvoiceFilters.tsx, InvoiceTabs.tsx,
 * ThfDocumentTable.tsx (STATUS_DESCRIPTIONS) and flight/list/components/columns.tsx
 * (row menu) (2026-12-21).
 */
export const invoiceIntroduction: Tutorial = {
    id: "invoice-introduction",
    module: "invoice",
    feature: "invoice",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Invoice › View"],
    permissions: { allOf: [{ menuCodes: MENU.INVOICE, action: "canView" }] },
    entryRoute: "/invoice",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/invoice/page.tsx",
        "app/[locale]/(protected)/invoice/components/InvoiceFilters.tsx",
        "app/[locale]/(protected)/invoice/components/InvoiceTabs.tsx",
        "app/[locale]/(protected)/invoice/components/ThfDocumentTable.tsx",
        "app/[locale]/(protected)/flight/list/components/columns.tsx",
        "lib/utils/thfStatus.ts",
    ],
    relatedComponents: ["InvoicePage", "InvoiceFilters", "InvoiceTabs", "ThfDocumentTable", "PreInvoiceTable", "PrintPreviewModal"],
    relatedBusinessRules: [
        "Date range defaults to today; Airline is optional on THF DOCUMENT but required for PRE-INVOICE and DRAFT-INVOICE",
        "THF Number and Status filters only on THF DOCUMENT; Currency only on PRE-INVOICE; Locations / Aircraft under the filter button",
        "DRAFT-INVOICE opens a print preview over the current tab (Print needs Invoice › Export)",
        "THF statuses: None, Revision Requested, Revised, Mapped, Locked, plus Unlock Requested (STATUS_DESCRIPTIONS)",
        "Create Invoice needs Invoice › Create; Request Revision, Review Edit Request and Lock THF need Invoice › Edit",
    ],
    steps: [
        { id: "overview" },
        { id: "filters", target: "invoice.page.filters", placement: "bottom" },
        { id: "tabs", target: "invoice.page.tabs", placement: "bottom" },
        {
            id: "status-summary",
            target: "invoice.thf-document.status-summary",
            placement: "bottom",
            // THF DOCUMENT shows a spinner until the list and THF states load.
            timeoutMs: 10000,
        },
        { id: "thf-table", target: "invoice.thf-document.table-header", placement: "bottom" },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Invoice page introduction." }],
};
