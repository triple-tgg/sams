import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Guided tour of the PRE-INVOICE tab on Invoice (/invoice).
 *
 * The user switches to PRE-INVOICE, picks an airline and presses Search. Both
 * only change filters and read the Pre-Invoice list. Everything after that is
 * highlight-only: Export downloads a file, Edit Price and Lock THF change
 * finance data and Print prints, so the tour explains them and never lets the
 * user press them. The DRAFT-INVOICE tab is pointed at but not opened.
 *
 * Content: messages/en.json › Tutorials.invoice-pre-invoice-tour
 * Behaviour read from invoice/page.tsx, InvoiceFilters.tsx, InvoiceTabs.tsx,
 * PreInvoiceTable.tsx, PreInvoiceColumns.tsx, PreInvoiceAuditModal.tsx and
 * PrintPreviewModal.tsx (2026-12-22).
 */
export const invoicePreInvoiceTour: Tutorial = {
    id: "invoice-pre-invoice-tour",
    module: "invoice",
    feature: "pre-invoice",
    version: "1.0.0",
    type: "guided-tour",
    status: "active",
    roles: ["Any role with Invoice › View"],
    permissions: { allOf: [{ menuCodes: MENU.INVOICE, action: "canView" }] },
    entryRoute: "/invoice",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/invoice/page.tsx",
        "app/[locale]/(protected)/invoice/components/InvoiceFilters.tsx",
        "app/[locale]/(protected)/invoice/components/InvoiceTabs.tsx",
        "app/[locale]/(protected)/invoice/components/PreInvoiceTable.tsx",
        "app/[locale]/(protected)/invoice/components/PreInvoiceColumns.tsx",
        "app/[locale]/(protected)/invoice/components/PreInvoiceAuditModal.tsx",
        "app/[locale]/(protected)/invoice/components/PrintPreviewModal.tsx",
    ],
    relatedComponents: ["InvoicePage", "InvoiceFilters", "InvoiceTabs", "PreInvoiceTable", "PreInvoiceColumnsButton", "PrintPreviewModal"],
    relatedBusinessRules: [
        "PRE-INVOICE and DRAFT-INVOICE need an Airline; Search is disabled until one is picked",
        "Currency filter only on PRE-INVOICE; changing it filters the loaded list at once",
        "Export needs Invoice › Export and at least one row",
        "Row menu: Preview THF (THF › View), Audit (read-only), Edit Price (Invoice › Edit, disabled on a locked THF), Lock THF (Invoice › Edit, mapped THF with no open request)",
        "DRAFT-INVOICE opens a print preview over the current tab; Print needs Invoice › Export",
    ],
    steps: [
        { id: "overview" },
        {
            id: "open-tab",
            target: "invoice.page.tab-pre-invoice",
            placement: "bottom",
            // Switching tabs only changes which list is shown.
            requiredAction: {
                completion: { type: "element-visible", target: "invoice.pre-invoice.header-actions" },
                safety: "read-only",
                autoAdvance: true,
            },
        },
        {
            id: "search",
            target: "invoice.page.filters",
            placement: "bottom",
            // Search only reads the Pre-Invoice list; the table appears once an airline is searched.
            requiredAction: {
                completion: { type: "element-visible", target: "invoice.pre-invoice.first-column" },
                safety: "read-only",
                autoAdvance: true,
            },
        },
        { id: "header-actions", target: "invoice.pre-invoice.header-actions", placement: "bottom-right" },
        { id: "table", target: "invoice.pre-invoice.first-column", placement: "bottom-left", timeoutMs: 10000 },
        { id: "row-menu", target: "invoice.pre-invoice.action-column", placement: "bottom-right" },
        // Only when the search found rows.
        { id: "totals", target: "invoice.pre-invoice.totals", placement: "top" },
        { id: "draft-invoice", target: "invoice.page.tab-draft-invoice", placement: "bottom" },
    ],
    lastUpdated: "2026-12-22",
    changelog: [{ version: "1.0.0", date: "2026-12-22", summary: "New: guided tour of the PRE-INVOICE tab." }],
};
