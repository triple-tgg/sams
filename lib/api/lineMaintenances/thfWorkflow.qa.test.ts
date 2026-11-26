import { beforeEach, describe, expect, it, vi } from "vitest";

const axiosMock = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }));
vi.mock("@/lib/axios.config", () => ({ default: axiosMock }));

import { getThfStatesApi, requestRevisionApi, requestUnlockApi, reviewUnlockApi } from "./thfRevision";
import { mapDoneOrMappedToFlightItem, type DoneOrMappedItem } from "./listDoneOrMapped";
import { getThfStatus } from "@/lib/utils/thfStatus";

const ok = { data: { message: "success", responseData: {}, error: "" } };
const rejected = (error: string) => ({ data: { message: "error", responseData: null, error } });

describe("THF workflow API calls", () => {
    beforeEach(() => vi.clearAllMocks());

    it("rejects an unlock request with action REJECT", async () => {
        axiosMock.post.mockResolvedValue(ok);
        await reviewUnlockApi(2, { action: "REJECT", reviewedBy: "Accounting Department" });
        expect(axiosMock.post.mock.calls).toEqual([
            ["/lineMaintenances/2/review-unlock", { action: "REJECT", reviewedBy: "Accounting Department" }],
        ]);
    });

    it("fails a review when the API answers 200 with message 'error'", async () => {
        axiosMock.post.mockResolvedValue(rejected("No pending unlock request."));
        await expect(reviewUnlockApi(2, { action: "REJECT", reviewedBy: "x" })).rejects.toThrow("No pending unlock request.");
    });

    it("sends Accounting's revision request with category, reason and requester", async () => {
        axiosMock.post.mockResolvedValue(ok);
        await requestRevisionApi(1, { category: "Manpower", reason: "Hours wrong", requestedBy: "Accounting Department" });
        expect(axiosMock.post.mock.calls).toEqual([
            ["/lineMaintenances/1/request-revision", { category: "Manpower", reason: "Hours wrong", requestedBy: "Accounting Department" }],
        ]);
    });

    it("fails a revision request rejected in a 200 envelope (e.g. THF already LOCKED)", async () => {
        axiosMock.post.mockResolvedValue(rejected("THF is locked."));
        await expect(requestRevisionApi(1, { category: "c", reason: "r", requestedBy: "a" })).rejects.toThrow("THF is locked.");
    });

    it("uses a generic message when the error envelope has no detail", async () => {
        axiosMock.post.mockResolvedValue(rejected(""));
        await expect(requestUnlockApi(1, { reason: "r", requestedBy: "e" })).rejects.toThrow("The request was rejected by the server.");
    });

    it("fails loading THF states on an error envelope instead of returning an empty list", async () => {
        axiosMock.get.mockResolvedValue(rejected("boom"));
        await expect(getThfStatesApi()).rejects.toThrow("boom");
    });
});

const STATES = new Map([
    [1, "plan"], [2, "draft"], [3, "submitted"], [4, "revision_required"], [5, "pending_unlock"], [6, "locked"],
]);

const row = (mappingStatus: string | null, thfStateId: number | null) =>
    ({
        flightsObj: null,
        contractsObj: null,
        isMapping: mappingStatus !== null && mappingStatus !== "NONE",
        mappingStatus,
        lineMaintenancesObj: { id: 9, thfStateId },
    }) as unknown as DoneOrMappedItem;

describe("THF Document rows: state from thfStateId (ids as on staging /master/ThfStates)", () => {
    it.each([
        [4, "revision_required"],
        [5, "pending_unlock"],
        [6, "locked"],
    ])("maps thfStateId %i to state %s", (id, state) => {
        expect(mapDoneOrMappedToFlightItem(row("MAPPED", id), { thfStateCodeById: STATES }).state).toBe(state);
    });

    it("treats other states, and an unknown or missing lookup, as save", () => {
        expect(mapDoneOrMappedToFlightItem(row("MAPPED", 3), { thfStateCodeById: STATES }).state).toBe("save");
        expect(mapDoneOrMappedToFlightItem(row("MAPPED", 99), { thfStateCodeById: STATES }).state).toBe("save");
        expect(mapDoneOrMappedToFlightItem(row("MAPPED", 5)).state).toBe("save");
    });

    it("accepts upper-case state codes", () => {
        const upper = new Map([[5, "PENDING_UNLOCK"]]);
        expect(mapDoneOrMappedToFlightItem(row("MAPPED", 5), { thfStateCodeById: upper }).state).toBe("pending_unlock");
    });

    it("gives the statuses that drive selection, Lock and Review actions", () => {
        const map = (ms: string, id: number) => getThfStatus(mapDoneOrMappedToFlightItem(row(ms, id), { thfStateCodeById: STATES }));
        expect(map("MAPPED", 5)).toMatchObject({ mappingStatus: "MAPPED", isPendingUnlock: true, isLocked: false });
        expect(map("REVISION_REQUESTED", 4)).toMatchObject({ isRevisionRequired: true, isPendingUnlock: false });
        expect(map("LOCKED", 6)).toMatchObject({ isLocked: true, isPendingUnlock: false, isRevisionRequired: false });
        // After Accounting rejects an unlock request the API returns thf_state = save, mapping MAPPED
        expect(map("MAPPED", 3)).toMatchObject({ mappingStatus: "MAPPED", isPendingUnlock: false, isRevisionRequired: false, isLocked: false });
    });

    it("treats a row mapped from the locked state id as LOCKED even without a mapping status", () => {
        expect(getThfStatus({ state: "locked", mappingStatus: null, isMapping: true }).isLocked).toBe(true);
    });
});
