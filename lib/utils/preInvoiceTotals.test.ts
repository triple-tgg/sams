import { describe, expect, it } from "vitest";
import { getPreInvoiceTotals } from "./preInvoiceTotals";

const row = (totalServicePrice: number | null, ...fees: [string | null, number | null][]) => ({
    totalServicePrice,
    contractObj: null,
    retentionFeeObj: fees.map(([contractNo, retentionFee]) => ({ contractNo, retentionFee })),
});

describe("getPreInvoiceTotals", () => {
    it("counts a contract's retention fee once however many rows repeat it", () => {
        expect(getPreInvoiceTotals([row(640, ["C-1", 500]), row(500, ["C-1", 500])])).toEqual({
            retentionFee: 500,
            service: 1140,
            grand: 1640,
        });
    });

    it("adds the fees of different contracts, even when the amounts match", () => {
        expect(getPreInvoiceTotals([row(100, ["C-1", 500], ["C-2", 500])]).retentionFee).toBe(1000);
    });

    it("treats missing values as zero", () => {
        const noFees = { totalServicePrice: null, contractObj: null, retentionFeeObj: null };
        expect(getPreInvoiceTotals([noFees, row(null, [null, null])])).toEqual({ retentionFee: 0, service: 0, grand: 0 });
        expect(getPreInvoiceTotals([])).toEqual({ retentionFee: 0, service: 0, grand: 0 });
    });
});
