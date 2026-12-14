import { beforeEach, describe, expect, it, vi } from "vitest";

const axiosMock = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("@/lib/axios.config", () => ({ default: axiosMock }));

import { findLockedThfs } from "./findLockedThfs";
import { buildListDoneOrMappedRequest } from "./listDoneOrMapped";

const request = buildListDoneOrMappedRequest(
    { dateStart: "2026-12-01", dateEnd: "2026-12-11", mappingStatusList: ["MAPPED", "LOCKED"] },
    3,
    50,
);
const states = new Map([[3, "submitted"], [6, "locked"]]);
const row = (id: number, mappingStatus = "MAPPED", thfStateId = 3) => ({
    flightsObj: null,
    contractsObj: null,
    isMapping: true,
    mappingStatus,
    lineMaintenancesObj: { id, thfNumber: `THF-${id}`, thfStateId },
});
const mapped = (count: number, from = 1) => Array.from({ length: count }, (_, i) => row(from + i));
const serverPages = (totalAll: number, ...pages: unknown[][]) =>
    axiosMock.post.mockImplementation(async (_url: string, body: { page: number }) => ({
        data: { message: "success", responseData: pages[body.page - 1] ?? [], totalAll, error: "" },
    }));

describe("findLockedThfs", () => {
    beforeEach(() => vi.resetAllMocks());

    it("reads every page with the search filters", async () => {
        serverPages(60, mapped(50), mapped(10, 51));
        await expect(findLockedThfs(request, states)).resolves.toEqual({ locked: [], total: 60 });
        expect(axiosMock.post.mock.calls.map(([, body]) => body)).toEqual([
            { ...request, page: 1, perPage: 50 },
            { ...request, page: 2, perPage: 50 },
        ]);
    });

    it("finds a locked THF that is not on the first page", async () => {
        serverPages(51, mapped(50), [row(51, "LOCKED")]);
        expect((await findLockedThfs(request, states)).locked).toEqual(["THF-51"]);
    });

    it("finds a THF that only its state says is locked", async () => {
        serverPages(1, [row(1, "MAPPED", 6)]);
        expect((await findLockedThfs(request, states)).locked).toEqual(["THF-1"]);
    });

    it("accepts an empty result", async () => {
        serverPages(0);
        await expect(findLockedThfs(request, states)).resolves.toEqual({ locked: [], total: 0 });
    });

    it("fails when not every THF could be read", async () => {
        serverPages(60, mapped(50));
        await expect(findLockedThfs(request, states)).rejects.toThrow("every THF");
    });

    it("fails when the server answers 200 with an error", async () => {
        axiosMock.post.mockResolvedValue({ data: { message: "error", error: "boom" } });
        await expect(findLockedThfs(request, states)).rejects.toThrow("boom");
    });
});
