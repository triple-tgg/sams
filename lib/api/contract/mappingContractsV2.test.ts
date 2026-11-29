import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/axios.config", () => ({ default: {} }));

import { getContractOverlapWarnings, type MappingContractResultItem } from "./mappingContractsV2";

const result = (id: number, extra: Partial<MappingContractResultItem> = {}): MappingContractResultItem => ({
    lineMaintenanceId: id,
    thfNumber: `THF-${id}`,
    contractNo: "LG-1",
    isContractOverlap: false,
    contractOverlapList: [],
    ...extra,
});
const overlap = (...numbers: string[]) => ({
    isContractOverlap: true,
    contractOverlapList: numbers.map((contractNo) => ({ contractNo })),
});

describe("getContractOverlapWarnings", () => {
    it("says nothing without an overlap", () => {
        expect(getContractOverlapWarnings([result(1)])).toEqual([]);
        expect(getContractOverlapWarnings(null)).toEqual([]);
        expect(getContractOverlapWarnings(undefined)).toEqual([]);
    });

    it("names the THF, the contract used and the others that matched", () => {
        expect(getContractOverlapWarnings([result(1), result(2, overlap("LG-1", "LG-2", "LG-3", "LG-2"))])).toEqual([
            "THF-2 used contract LG-1, but LG-2, LG-3 also matched.",
        ]);
    });

    it("still warns when the list adds no other contract number", () => {
        expect(getContractOverlapWarnings([result(1, overlap("LG-1", "LG-1"))])).toEqual([
            "THF-1 used contract LG-1, which matched more than once.",
        ]);
    });

    it("shortens a long list", () => {
        const items = Array.from({ length: 7 }, (_, i) => result(i + 1, overlap("LG-2")));

        const warnings = getContractOverlapWarnings(items);

        expect(warnings).toHaveLength(6);
        expect(warnings[5]).toBe("And 2 more THF.");
    });
});
