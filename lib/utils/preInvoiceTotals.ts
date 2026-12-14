import type { PreInvoiceItem } from "@/lib/api/contract/invoiceApi";

export interface PreInvoiceTotals {
    retentionFee: number;
    service: number;
    grand: number;
}

/**
 * Footer totals of the pre-invoice.
 * The API repeats a contract's retention fee on each of its rows, so the same contract and amount counts once.
 */
export const getPreInvoiceTotals = (
    invoices: Pick<PreInvoiceItem, "totalServicePrice" | "retentionFeeObj" | "contractObj">[]
): PreInvoiceTotals => {
    const fees = new Map<string, number>();
    let service = 0;

    for (const inv of invoices) {
        service += inv.totalServicePrice ?? 0;
        for (const { contractNo, retentionFee } of inv.retentionFeeObj ?? []) {
            const amount = retentionFee ?? 0;
            fees.set(`${contractNo?.trim() || inv.contractObj?.contractNo?.trim() || ""}|${amount}`, amount);
        }
    }

    const retentionFee = Array.from(fees.values()).reduce((sum, fee) => sum + fee, 0);
    return { retentionFee, service, grand: retentionFee + service };
};
