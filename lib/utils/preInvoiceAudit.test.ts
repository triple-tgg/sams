import { describe, expect, it } from "vitest";
import type { PreInvoiceContractPricing, PreInvoicePricingLog } from "@/lib/api/contract/invoiceApi";
import { canLockThf } from "./thfStatus";
import {
    buildPricingComparison,
    countChangedRates,
    countHiddenChangedRates,
    getPreInvoiceThfStatus,
    getVisibleLogIndexes,
} from "./preInvoiceAudit";

const mappingStatuses = [
    { id: 2, code: "MAPPED", name: "Mapped" },
    { id: 5, code: "LOCKED", name: "Locked" },
];
const thfStates = [
    { id: 3, code: "save", name: "Save" },
    { id: 5, code: "pending_unlock", name: "Pending Unlock" },
    { id: 6, code: "locked", name: "Locked" },
];

const statusOf = (mappingStatusId: number | null, thfStateId: number | null) =>
    getPreInvoiceThfStatus({ mappingStatusId, thfStateId }, mappingStatuses, thfStates);

describe("getPreInvoiceThfStatus", () => {
    it("allows locking a MAPPED row with no open request", () => {
        expect(canLockThf(statusOf(2, 3))).toBe(true);
    });

    it("does not allow locking a locked or pending-unlock row", () => {
        expect(canLockThf(statusOf(5, 6))).toBe(false);
        expect(canLockThf(statusOf(2, 6))).toBe(false);
        expect(canLockThf(statusOf(2, 5))).toBe(false);
    });

    it("does not allow locking when the mapping status is missing or unknown", () => {
        expect(canLockThf(statusOf(null, 3))).toBe(false);
        expect(canLockThf(statusOf(99, 3))).toBe(false);
        expect(canLockThf(getPreInvoiceThfStatus(null, mappingStatuses, thfStates))).toBe(false);
    });
});

const contractPricing = {
    id: 54,
    contractId: 43,
    tsChkUnder2hrsCert: 220,
    towingPerService: 75,
    escalation: 3,
} as PreInvoiceContractPricing;

const log = (id: number, createdDate: string, values: Partial<PreInvoicePricingLog>) =>
    ({ id, createdDate, ...values }) as PreInvoicePricingLog;

describe("buildPricingComparison", () => {
    const rowsOf = (result: ReturnType<typeof buildPricingComparison>) =>
        Object.fromEntries(result.groups.flatMap((group) => group.rows).map((row) => [row.key, row]));

    it("orders the logs oldest first, then by id", () => {
        const { logs } = buildPricingComparison(contractPricing, [
            log(17, "2026-11-27T01:00:00", {}),
            log(16, "2026-11-26T01:00:00", {}),
            log(15, "2026-11-26T01:00:00", {}),
        ]);
        expect(logs.map((item) => item.id)).toEqual([15, 16, 17]);
    });

    it("marks the log values that differ from the contract pricing", () => {
        const rows = rowsOf(
            buildPricingComparison(contractPricing, [
                log(1, "2026-11-26T01:00:00", { tsChkUnder2hrsCert: 220, towingPerService: 80 }),
                log(2, "2026-11-26T02:00:00", { tsChkUnder2hrsCert: null, towingPerService: 75 }),
            ]),
        );
        expect(rows.tsChkUnder2hrsCert.logs.map((cell) => cell.changed)).toEqual([false, true]);
        expect(rows.towingPerService.logs.map((cell) => cell.changed)).toEqual([true, false]);
    });

    it("never marks the rates that only the contract has", () => {
        const rows = rowsOf(buildPricingComparison(contractPricing, [log(1, "2026-11-26T01:00:00", {})]));
        expect(rows.escalation.contract).toBe(3);
        expect(rows.escalation.logs).toEqual([{ value: null, changed: false }]);
    });

    it("keeps a zero rate and leaves out rates with no value anywhere", () => {
        const rows = rowsOf(
            buildPricingComparison(contractPricing, [log(1, "2026-11-26T01:00:00", { marshalling: 0 })]),
        );
        expect(rows.marshalling.logs[0]).toEqual({ value: 0, changed: true });
        expect(rows.brakeRpl).toBeUndefined();
    });

    it("works without contract pricing or logs", () => {
        expect(buildPricingComparison(null, null)).toEqual({ logs: [], groups: [] });
        const rows = rowsOf(
            buildPricingComparison(null, [log(1, "2026-11-26T01:00:00", { towingPerService: 80 })]),
        );
        expect(rows.towingPerService).toMatchObject({ contract: null, logs: [{ value: 80, changed: false }] });
    });

    it("counts the changed rates of a category once, however many logs differ", () => {
        const { groups } = buildPricingComparison(contractPricing, [
            log(1, "2026-11-26T01:00:00", { tsChkUnder2hrsCert: 200, towingPerService: 75 }),
            log(2, "2026-11-26T02:00:00", { tsChkUnder2hrsCert: 210, towingPerService: 75 }),
        ]);
        expect(Object.fromEntries(groups.map((group) => [group.title, countChangedRates(group)]))).toEqual({
            "Transit Checks - With Certificate": 1,
            "Ground Services": 0,
            "Other Charges": 0,
        });
    });

    it("counts the rates that differ only in logs that are not shown", () => {
        const { groups } = buildPricingComparison(contractPricing, [
            log(1, "2026-11-26T01:00:00", { tsChkUnder2hrsCert: 200, towingPerService: 90 }),
            log(2, "2026-11-26T02:00:00", { tsChkUnder2hrsCert: 220, towingPerService: 90 }),
        ]);
        // Only the newest log shown: the transit check differs in the hidden one only
        expect(countHiddenChangedRates(groups, [1])).toBe(1);
        expect(countHiddenChangedRates(groups, [1, 0])).toBe(0);
    });
});

describe("getVisibleLogIndexes", () => {
    it("lists the newest logs first, up to the limit", () => {
        expect(getVisibleLogIndexes(7, 5)).toEqual([6, 5, 4, 3, 2]);
    });

    it("lists every log without a limit or when there are fewer than the limit", () => {
        expect(getVisibleLogIndexes(3, null)).toEqual([2, 1, 0]);
        expect(getVisibleLogIndexes(2, 5)).toEqual([1, 0]);
        expect(getVisibleLogIndexes(0, 5)).toEqual([]);
    });
});
