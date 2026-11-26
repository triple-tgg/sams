import { beforeEach, describe, expect, it, vi } from "vitest";

const axiosMock = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }));
vi.mock("@/lib/axios.config", () => ({ default: axiosMock }));

import { lockThfApi } from "./thfRevision";

describe("lockThfApi", () => {
    beforeEach(() => vi.clearAllMocks());

    it("posts to the locked endpoint without a request body", async () => {
        axiosMock.post.mockResolvedValue({ data: { message: "success", responseData: 1234, error: "" } });
        await expect(lockThfApi(1234)).resolves.toEqual({ message: "success", responseData: 1234, error: "" });
        expect(axiosMock.post.mock.calls).toEqual([["/lineMaintenances/1234/locked", undefined]]);
    });

    it("surfaces the backend error from a 200 { message: 'error' } envelope", async () => {
        axiosMock.post.mockResolvedValue({ data: { message: "error", responseData: 0, error: "THF is not mapped." } });
        await expect(lockThfApi(1234)).rejects.toThrow("THF is not mapped.");
    });
});
