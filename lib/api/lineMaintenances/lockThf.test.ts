import { beforeEach, describe, expect, it, vi } from "vitest";

const axiosMock = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }));
vi.mock("@/lib/axios.config", () => ({ default: axiosMock }));

import { lockMappedThf } from "./lockThf";

// ids as on staging /master/ThfStates
const states = [{ id: 3, code: "submitted" }, { id: 4, code: "revision_required" }, { id: 5, code: "pending_unlock" }, { id: 6, code: "locked" }];
const row = (id: number, mappingStatus: string, thfStateId: number | null = 3) => ({
    flightsObj: null,
    lineMaintenancesObj: { id, thfNumber: `THF-${id}`, thfStateId },
    contractsObj: null,
    isMapping: true,
    mappingStatus,
});
const thf = { lineMaintenancesId: 2, thfNumber: "THF-2" };

const serverHas = (...rows: unknown[]) => {
    axiosMock.get.mockResolvedValue({ data: { message: "success", responseData: states, error: "" } });
    axiosMock.post.mockImplementation(async (url: string) =>
        url.endsWith("/locked")
            ? { data: { message: "success", responseData: 2, error: "" } }
            : { data: { message: "success", responseData: rows, error: "" } },
    );
};
const lockCalls = () => axiosMock.post.mock.calls.filter(([url]) => String(url).endsWith("/locked"));

describe("lockMappedThf", () => {
    beforeEach(() => vi.clearAllMocks());

    it("locks a THF that is still MAPPED on the server", async () => {
        serverHas(row(2, "MAPPED"));
        await expect(lockMappedThf(thf)).resolves.toMatchObject({ responseData: 2 });
        expect(lockCalls()).toHaveLength(1);
        expect(lockCalls()[0][0]).toBe("/lineMaintenances/2/locked");
    });

    it("reads the status for this THF number over all dates", async () => {
        serverHas(row(2, "MAPPED"));
        await lockMappedThf(thf);
        expect(axiosMock.post.mock.calls[0]).toEqual([
            "/lineMaintenances/list-done-or-mapped",
            expect.objectContaining({ thfNumber: "THF-2", airline: "", station: "", acType: "", mappingStatus: [], startDate: expect.stringMatching(/^(1999|2000)-/), endDate: expect.stringMatching(/^2099-/) }),
        ]);
    });

    it("matches the THF by id, not by the first row returned", async () => {
        serverHas(row(21, "MAPPED"), row(2, "REVISED"));
        await expect(lockMappedThf(thf)).rejects.toThrow("REVISED");
        expect(lockCalls()).toHaveLength(0);
    });

    it.each([
        ["an unlock request is waiting", row(2, "MAPPED", 5), "unlock request"],
        ["a revision was requested", row(2, "REVISION_REQUESTED", 4), "revision was requested"],
        ["it is already locked", row(2, "LOCKED", 6), "already locked"],
        ["it was revised and needs re-mapping", row(2, "REVISED"), "Only a MAPPED THF can be locked. Current status: REVISED."],
    ])("does not lock when %s", async (_case, serverRow, message) => {
        serverHas(serverRow);
        await expect(lockMappedThf(thf)).rejects.toThrow(message);
        expect(lockCalls()).toHaveLength(0);
    });

    it("does not lock when the THF is not in the list", async () => {
        serverHas();
        await expect(lockMappedThf(thf)).rejects.toThrow("Could not confirm the latest status");
        expect(lockCalls()).toHaveLength(0);
    });

    it("does not lock when the status cannot be read", async () => {
        serverHas(row(2, "MAPPED"));
        axiosMock.post.mockResolvedValue({ data: { message: "error", responseData: null, error: "Database unavailable." } });
        await expect(lockMappedThf(thf)).rejects.toThrow("Database unavailable.");
        expect(lockCalls()).toHaveLength(0);
    });
});
