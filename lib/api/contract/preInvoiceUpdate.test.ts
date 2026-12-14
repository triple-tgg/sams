import { beforeEach, describe, expect, it, vi } from "vitest";

const axiosMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/axios.config", () => ({ default: axiosMock }));

import {
    buildPreInvoiceUpdate,
    getChangedPrices,
    getPreInvoiceId,
    getPreInvoiceRecord,
    getPriceError,
    getUpdatedTotal,
    toPriceInputs,
    updatePreInvoicePrices,
    type PreInvoiceRecord,
} from "./preInvoiceUpdate";

const record = {
    id: 7,
    mappingThfContractId: 70,
    flightNo: "TG100",
    activityDate: "2026-12-01T00:00:00",
    remark: "keep",
    retentionFee: 900,
    marshallingCounting: 2,
    tsChkUnder2hrsCert: 100,
    marshalling: 50,
    engineOilQuad: 12.5,
    weeklyCheck: null,
    totalServicePrice: 162.5,
    createdBy: "someone",
} as unknown as PreInvoiceRecord;
const edit = (changes: object) => getChangedPrices(record, { ...toPriceInputs(record), ...changes });

describe("price editing", () => {
    it("finds only real changes", () => {
        expect(edit({})).toEqual({});
        expect(edit({ engineOilQuad: "12.50" })).toEqual({});
        expect(edit({ marshalling: "60", weeklyCheck: "5" })).toEqual({ marshalling: 60, weeklyCheck: 5 });
        expect(edit({ marshalling: "" })).toEqual({ marshalling: null });
    });

    it("moves the total by the difference", () => {
        expect(getUpdatedTotal(record, {})).toBe(162.5);
        expect(getUpdatedTotal(record, { marshalling: 60, engineOilQuad: 12.6 })).toBe(172.6);
        expect(getUpdatedTotal(record, { marshalling: null })).toBe(112.5);
    });

    it("sends everything else back as it was read", () => {
        const body = buildPreInvoiceUpdate(record, { marshalling: 60 });
        expect(body).toMatchObject({
            id: 7,
            flightNo: "TG100",
            activityDate: "2026-12-01T00:00:00",
            remark: "keep",
            retentionFee: 900,
            marshallingCounting: 2,
            tsChkUnder2hrsCert: 100,
            marshalling: 60,
            totalServicePrice: 172.5,
        });
        // The 55 fields of ReqPreInvoiceUpdate, nothing more
        expect(Object.keys(body)).toHaveLength(55);
        expect(body).not.toHaveProperty("createdBy");
        expect(body).not.toHaveProperty("mappingThfContractId");
    });

    it("allows decimals only where the API stores them", () => {
        expect(getPriceError("marshalling", "10")).toBeNull();
        expect(getPriceError("marshalling", "")).toBeNull();
        expect(getPriceError("marshalling", "10.5")).toContain("whole number");
        expect(getPriceError("engineOilQuad", "10.55")).toBeNull();
        expect(getPriceError("engineOilQuad", "10.555")).toContain("decimals");
        expect(getPriceError("engineOilQuad", "-1")).toContain("decimals");
    });
});

describe("pre-invoice API", () => {
    beforeEach(() => vi.resetAllMocks());

    it("takes the id from the pricing record", () => {
        expect(getPreInvoiceId({ preInvoicePricingObj: { preInvoiceId: 7 }, preInvoicePricingLogList: null } as never)).toBe(7);
        expect(getPreInvoiceId({ preInvoicePricingObj: null, preInvoicePricingLogList: [] })).toBeNull();
    });

    it("rejects a record that is not the one behind the row", async () => {
        axiosMock.get.mockResolvedValue({ data: { message: "success", responseData: record } });
        await expect(getPreInvoiceRecord(7, 70)).resolves.toBe(record);
        await expect(getPreInvoiceRecord(7, 71)).rejects.toThrow("could not be found");
        await expect(getPreInvoiceRecord(8)).rejects.toThrow("could not be found");
    });

    const thf = { lineMaintenancesId: 2, thfNumber: "THF-2" };
    const server = (mappingStatus: string, update: object) => {
        axiosMock.get.mockResolvedValue({ data: { message: "success", responseData: [] } });
        axiosMock.post.mockImplementation(async (url: string) =>
            url === "/contract/pre-invoice/update"
                ? { data: update }
                : { data: { message: "success", responseData: [{ isMapping: true, mappingStatus, lineMaintenancesObj: { id: 2 } }] } },
        );
    };
    const updates = () => axiosMock.post.mock.calls.filter(([url]) => url === "/contract/pre-invoice/update");

    it("saves a THF that is not locked", async () => {
        server("MAPPED", { message: "success", responseData: record });
        await updatePreInvoicePrices(record, { marshalling: 60 }, thf);
        expect(updates()).toHaveLength(1);
        expect(updates()[0][1]).toMatchObject({ id: 7, marshalling: 60 });
    });

    it("does not save a THF that was locked meanwhile", async () => {
        server("LOCKED", { message: "success" });
        await expect(updatePreInvoicePrices(record, { marshalling: 60 }, thf)).rejects.toThrow("locked");
        expect(updates()).toHaveLength(0);
    });

    it("fails when the server answers 200 with an error", async () => {
        server("MAPPED", { message: "error", error: "boom" });
        await expect(updatePreInvoicePrices(record, {}, thf)).rejects.toThrow("boom");
    });
});
