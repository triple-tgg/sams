import { beforeEach, describe, expect, it, vi } from "vitest";

const axiosMock = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/axios.config", () => ({ default: axiosMock }));

import { describeMissingRates, formatRate, getMissingServices, readThfServices } from "./thfServiceRates";

const thf = { lineMaintenanceId: 8, thfNumber: "THF-8", flightInfosId: 80 };
const detail = (subTypes: (string[] | null)[], id = 8) => ({
    data: {
        message: "success",
        responseData: {
            lineMaintenance: { id },
            aircraft: { aircraftCheckType: subTypes.map((checkSubType) => ({ checkType: "TR-Transit", checkSubType })) },
        },
    },
});

beforeEach(() => vi.clearAllMocks());

describe("readThfServices", () => {
    it("finds Standby and On-Call in any check row", async () => {
        axiosMock.get.mockResolvedValue(detail([["On Call"], null, ["Marshalling", "Standby"]]));

        await expect(readThfServices(thf)).resolves.toEqual({ standby: true, onCall: true });
        expect(axiosMock.get).toHaveBeenCalledWith("/lineMaintenances/flightInfo/80");
    });

    it.each(["On-Call", "ON CALL", "oncall"])("reads %s as On-Call", async (name) => {
        axiosMock.get.mockResolvedValue(detail([[name]]));

        await expect(readThfServices(thf)).resolves.toEqual({ standby: false, onCall: true });
    });

    it.each([
        ["the API reports an error", { data: { message: "error", error: "Not found" } }, "Not found"],
        ["the detail belongs to another THF", detail([["Standby"]], 9), "Could not read the services of THF-8"],
        ["it lists neither service", detail([["Marshalling"]]), "Could not read the services of THF-8"],
    ])("throws when %s", async (_case, response, message) => {
        axiosMock.get.mockResolvedValue(response);

        await expect(readThfServices(thf)).rejects.toThrow(message);
    });

    it("throws without a flight to read", async () => {
        await expect(readThfServices({ ...thf, flightInfosId: null })).rejects.toThrow(
            "Could not read the services of THF-8",
        );
        expect(axiosMock.get).not.toHaveBeenCalled();
    });
});

const engineer = { id: 1, name: "Engineer", standbyRate: 234, onCallRate: 0, isAvailable: true };
const mechanic = { id: 2, name: "Mechanic", standbyRate: null, onCallRate: 100, isAvailable: true };
const both = { standby: true, onCall: true };

describe("getMissingServices", () => {
    it("names the services of the THF that the role has no rate for", () => {
        expect(getMissingServices(engineer, both)).toEqual(["On-Call"]);
        expect(getMissingServices(mechanic, both)).toEqual(["Standby"]);
        expect(getMissingServices({ ...engineer, standbyRate: 0 }, both)).toEqual(["Standby", "On-Call"]);
    });

    it("ignores a rate for a service the THF doesn't have", () => {
        expect(getMissingServices(engineer, { standby: true, onCall: false })).toEqual([]);
    });

    it("has nothing to report when the services were not needed", () => {
        expect(getMissingServices(engineer, null)).toEqual([]);
    });
});

describe("formatRate", () => {
    it("puts the currency after the amount", () => {
        expect(formatRate(234, "USD")).toBe("234 USD");
        expect(formatRate(1234.5, "THB")).toBe("1,234.5 THB");
    });

    it("shows the amount alone while the currency is unknown", () => {
        expect(formatRate(234, "")).toBe("234");
    });

    it.each([null, 0])("shows a dash for a rate of %s", (rate) => {
        expect(formatRate(rate, "USD")).toBe("-");
    });
});

describe("describeMissingRates", () => {
    it("says what will not be charged and who has the rate", () => {
        expect(describeMissingRates(engineer, [engineer, mechanic], both)).toEqual([
            "On-Call will not be charged: Engineer has no On-Call rate (only Mechanic has one).",
        ]);
    });

    it("says when no role has the rate", () => {
        expect(describeMissingRates(engineer, [engineer, { ...mechanic, onCallRate: 0 }], both)).toEqual([
            "On-Call will not be charged: the contract has no On-Call rate.",
        ]);
    });

    it("is empty for a role that covers every service", () => {
        expect(describeMissingRates({ ...engineer, onCallRate: 195 }, [mechanic], both)).toEqual([]);
    });
});
