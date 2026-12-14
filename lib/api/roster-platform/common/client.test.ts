import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/axios.config", () => ({ default: { request: vi.fn() } }));

import axiosConfig from "@/lib/axios.config";
import { RosterApiError, rosterCall, rosterRequest, toQuery } from "./client";
import { mockError, mockOk, mockRoute, registerMockLoader, resetMockServer } from "./mockServer";

const request = axiosConfig.request as unknown as ReturnType<typeof vi.fn>;

describe("roster client · real API", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_ROSTER_MOCK", "0");
    request.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("returns responseData on success", async () => {
    request.mockResolvedValue({ status: 200, data: { message: "success", responseData: { a: 1 }, error: "" } });
    await expect(rosterCall("GET", "/roster/me")).resolves.toEqual({ a: 1 });
    expect(request).toHaveBeenCalledWith({ method: "GET", url: "/roster/me", data: undefined });
  });

  it("treats HTTP 200 with message 'error' as a failure", async () => {
    request.mockResolvedValue({ status: 200, data: { message: "error", responseData: null, error: "Bad thing" } });
    await expect(rosterCall("GET", "/roster/me")).rejects.toMatchObject({ status: 200, message: "Bad thing" });
  });

  it("keeps errorCode and the CheckResult of a blocked write", async () => {
    const check = { outcome: "BLOCK", ruleSetVersion: "v1", checkedAt: "2026-11-17T00:00:00Z", items: [] };
    request.mockRejectedValue({
      message: "Request failed",
      response: { status: 422, data: { message: "error", responseData: check, error: "Blocked", errorCode: "RULE_BLOCKED" } },
    });
    const err = (await rosterCall("POST", "/roster/x", {}).catch((e) => e)) as RosterApiError;
    expect(err).toBeInstanceOf(RosterApiError);
    expect(err.status).toBe(422);
    expect(err.errorCode).toBe("RULE_BLOCKED");
    expect(err.checkResult).toEqual(check);
  });

  it("reports a network error without a response", async () => {
    request.mockRejectedValue({ message: "Network Error" });
    await expect(rosterCall("GET", "/roster/me")).rejects.toMatchObject({ status: 0, errorCode: "NETWORK_ERROR" });
  });
});

describe("roster client · mock mode", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_ROSTER_MOCK", "1");
    request.mockReset();
    resetMockServer();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("answers from registered mock routes with path params and paging, without calling axios", async () => {
    registerMockLoader(async () => {
      mockRoute("GET", "/roster/flights/:flightId", ({ params }) => mockOk({ id: params.flightId }));
      mockRoute("POST", "/roster/flights/search", ({ body }) => mockOk([body.q], { page: 1, perPage: 50, total: 1 }));
    });
    await expect(rosterCall("GET", "/roster/flights/42")).resolves.toEqual({ id: "42" });
    const env = await rosterRequest("POST", "/roster/flights/search", { q: "PR730" });
    expect(env).toMatchObject({ responseData: ["PR730"], total: 1 });
    expect(request).not.toHaveBeenCalled();
  });

  it("returns mock errors as RosterApiError and 404 for unknown routes", async () => {
    registerMockLoader(async () => {
      mockRoute("PUT", "/roster/x/:id", () => mockError(409, "VERSION_CONFLICT", "Changed by someone else", { rowVersion: 3 }));
    });
    await expect(rosterCall("PUT", "/roster/x/1", {})).rejects.toMatchObject({
      status: 409,
      errorCode: "VERSION_CONFLICT",
      data: { rowVersion: 3 },
    });
    await expect(rosterCall("GET", "/roster/unknown")).rejects.toMatchObject({ status: 404, errorCode: "NOT_FOUND" });
  });
});

it("builds a query string from defined values only", () => {
  expect(toQuery({ a: 1, b: "", c: null, d: undefined, e: true })).toBe("?a=1&e=true");
  expect(toQuery({})).toBe("");
});
