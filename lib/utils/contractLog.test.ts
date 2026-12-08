import { describe, expect, it } from "vitest";
import type { ContractLog, ContractLogEntry, ContractPricingLog } from "@/lib/api/contract/contractLog";
import { buildContractLogEvents, groupContractLogEvents, type ContractLogLookups } from "./contractLog";

const lookups: ContractLogLookups = {
    airlines: new Map([[1, "Air Busan"]]),
    statuses: new Map([[1, "Active"], [2, "On Hold"]]),
    contractTypes: new Map([[1, "SGHA"]]),
};

const log = (over: Partial<ContractLog>): ContractLog => ({
    id: 1,
    contractId: 10,
    action: "new",
    contractNo: "LG019/26",
    airlineId: 1,
    effectiveFrom: "2026-01-01T00:00:00",
    validFrom: "2026-01-01T00:00:00",
    expiresOn: "2026-12-31T00:00:00",
    escalationDate: null,
    lastEscalationAppliedDate: null,
    isNoExpiryDate: false,
    creditTerms: "30 days",
    retentionFeeType: null,
    retentionFee: 8000,
    statusId: 1,
    contractTypeId: 1,
    isDelete: false,
    createdDate: "2026-12-01T10:00:00",
    createdBy: "alice",
    domicileCountry: null,
    currencyType: "USD",
    ...over,
});

const pricing = (over: Partial<ContractPricingLog>): ContractPricingLog =>
    ({ id: 1, action: "new", contractPricing: 100, contractId: 10, contractLogId: 1, tsChkUnder2hrsCert: 100, ...over }) as ContractPricingLog;

const entry = (l: Partial<ContractLog>, p: Partial<ContractPricingLog>[] = []): ContractLogEntry => ({
    contractLog: log(l),
    contractPricingLogs: p.map(pricing),
});

// One save = an "old" log (before) and a "new" log (after) written at the same time
const oldLog = entry({ id: 1, action: "old", createdDate: "2026-12-03T19:27:42.026" }, [{ id: 1, action: "old" }]);
const newLog = entry(
    { id: 2, action: "new", createdDate: "2026-12-03T19:27:42.092", statusId: 2, creditTerms: "45 days" },
    [{ id: 2, contractLogId: 2, tsChkUnder2hrsCert: 120 }],
);

describe("groupContractLogEvents", () => {
    it("pairs an old log with the new log after it as one save", () => {
        const events = groupContractLogEvents([newLog, oldLog]);
        expect(events).toHaveLength(1);
        expect(events[0]).toMatchObject({ kind: "updated" });
        expect(events[0].before?.contractLog.id).toBe(1);
        expect(events[0].after.contractLog.id).toBe(2);
    });

    it("treats a new log with no old log before it as the first version", () => {
        const events = groupContractLogEvents([entry({ id: 5, action: "new" })]);
        expect(events).toEqual([expect.objectContaining({ kind: "created", before: null })]);
    });

    it("keeps saves in time order and compares other actions with the previous state", () => {
        const later = entry({ id: 9, action: "delete", createdDate: "2026-12-05T10:00:00" });
        const events = groupContractLogEvents([later, oldLog, newLog]);
        expect(events.map((e) => e.kind)).toEqual(["updated", "other"]);
        expect(events[1].before?.contractLog.id).toBe(2);
    });
});

describe("buildContractLogEvents", () => {
    it("lists only the contract fields that changed in the save, with names instead of ids", () => {
        const [event] = buildContractLogEvents([oldLog, newLog], lookups);
        expect(event.contractFields).toEqual([
            { key: "statusId", label: "Status", before: "Active", after: "On Hold", changed: true },
            { key: "creditTerms", label: "Credit Terms", before: "30 days", after: "45 days", changed: true },
        ]);
    });

    it("compares a rate set with the same pricing row before the save", () => {
        const [event] = buildContractLogEvents([oldLog, newLog], lookups);
        expect(event.pricing).toHaveLength(1);
        expect(event.pricing[0]).toMatchObject({ pricingId: 100, status: "changed" });
        expect(event.pricing[0].fields).toEqual([
            expect.objectContaining({ key: "tsChkUnder2hrsCert", before: 100, after: 120, changed: true }),
        ]);
    });

    it("reports rate sets added and removed by the save", () => {
        const before = entry({ id: 1, action: "old" }, [{ id: 1, contractPricing: 100 }, { id: 2, contractPricing: 300, tsChkUnder2hrsCert: 50 }]);
        const after = entry({ id: 2, action: "new" }, [{ id: 3, contractPricing: 100 }, { id: 4, contractPricing: 200, tsChkUnder2hrsCert: 90 }]);
        const [event] = buildContractLogEvents([before, after], lookups);
        expect(event.pricing.map((p) => [p.pricingId, p.status])).toEqual([[200, "added"], [300, "removed"]]);
    });

    it("leaves zero rates out of an added rate set unless all values are asked for", () => {
        const before = entry({ id: 1, action: "old" }, []);
        const after = entry({ id: 2, action: "new" }, [{ id: 3, contractPricing: 66, tsChkUnder2hrsCert: 0, tsChk2to3hrsCert: 150 }]);
        const [event] = buildContractLogEvents([before, after], lookups);
        expect(event.pricing[0].status).toBe("added");
        expect(event.pricing[0].fields.map((f) => f.key)).toEqual(["tsChk2to3hrsCert"]);
        const [all] = buildContractLogEvents([before, after], lookups, true);
        expect(all.pricing[0].fields.map((f) => f.key)).toEqual(["tsChkUnder2hrsCert", "tsChk2to3hrsCert"]);
    });

    it("shows nothing changed when the save kept every value", () => {
        const same = entry({ id: 2, action: "new", createdDate: "2026-12-03T19:27:42.092" }, [{ id: 2 }]);
        const [event] = buildContractLogEvents([oldLog, same], lookups);
        expect(event.contractFields).toEqual([]);
        expect(event.pricing).toEqual([]);
    });

    it("shows every value of the first version", () => {
        const [event] = buildContractLogEvents([entry({ id: 5, action: "new" })], lookups);
        expect(event.kind).toBe("created");
        expect(event.contractFields.find((f) => f.key === "effectiveFrom")).toMatchObject({ after: "01-Jan-2026", before: null });
        expect(event.contractFields.find((f) => f.key === "airlineId")?.after).toBe("Air Busan");
    });

    it("keeps unchanged fields when asked for all values", () => {
        const [event] = buildContractLogEvents([oldLog, newLog], lookups, true);
        expect(event.contractFields.find((f) => f.key === "currencyType")).toMatchObject({ before: "USD", after: "USD", changed: false });
    });

    it("shows an unknown id as #id and lists saves newest first", () => {
        const second = entry({ id: 7, action: "new", createdDate: "2026-12-04T10:00:00", statusId: 9 });
        const events = buildContractLogEvents([oldLog, newLog, second], lookups);
        expect(events[0].after.contractLog.id).toBe(7);
        expect(events[0].contractFields.find((f) => f.key === "statusId")?.after).toBe("#9");
    });
});
