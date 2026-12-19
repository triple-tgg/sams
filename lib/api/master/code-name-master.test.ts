import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/axios.config", () => ({ default: {} }));

import { keepIsActive, type CodeNameMasterApi } from "./code-name-master";

const fakeApi = () => {
  const upsert = vi.fn(async () => ({ message: "success", responseData: null, error: "" }));
  const api = { basePath: "/x", getList: vi.fn(), getById: vi.fn(), upsert, remove: vi.fn() } as unknown as CodeNameMasterApi;
  return { api, upsert };
};

describe("keepIsActive", () => {
  const values = { code: "SICK", name: "Sick", description: "" };

  it("makes a new row active without reading anything", async () => {
    const { api, upsert } = fakeApi();
    const read = vi.fn();
    await keepIsActive(api, read).upsert({ id: 0, ...values });
    expect(read).not.toHaveBeenCalled();
    expect(upsert).toHaveBeenCalledWith({ id: 0, ...values, isActive: true });
  });

  it("keeps an inactive row inactive when it is edited", async () => {
    const { api, upsert } = fakeApi();
    await keepIsActive(api, async () => false).upsert({ id: 2, ...values });
    expect(upsert).toHaveBeenCalledWith({ id: 2, ...values, isActive: false });
  });

  it("treats a row without the flag as active", async () => {
    const { api, upsert } = fakeApi();
    await keepIsActive(api, async () => undefined).upsert({ id: 2, ...values });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ isActive: true }));
  });
});
