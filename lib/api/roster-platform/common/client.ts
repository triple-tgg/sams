/**
 * Roster Platform API client. Every module calls the API through these helpers so the
 * envelope, errors and the mock switch are handled in one place
 * (documents/roster-platform/api-spec/00-conventions-and-data-model.md §1, §6).
 */
import axiosConfig from "@/lib/axios.config";
import type { CheckResult, RosterEnvelope } from "./types";
import type { HttpMethod } from "./mockServer";

/** Mock mode: NEXT_PUBLIC_ROSTER_MOCK=1 (set in .env while the backend is not ready) */
export const isRosterMock = () => process.env.NEXT_PUBLIC_ROSTER_MOCK === "1";

export class RosterApiError extends Error {
  readonly status: number;
  readonly errorCode: string;
  /** responseData of the error (e.g. a CheckResult for RULE_BLOCKED, latest data for VERSION_CONFLICT) */
  readonly data: unknown;

  constructor(status: number, errorCode: string, message: string, data: unknown) {
    super(message || errorCode || `Request failed (${status})`);
    this.name = "RosterApiError";
    this.status = status;
    this.errorCode = errorCode;
    this.data = data;
  }

  /** The rule check that blocked the request, when there is one */
  get checkResult(): CheckResult | null {
    const d = this.data as CheckResult | null;
    return d && typeof d === "object" && "outcome" in d && Array.isArray(d.items) ? d : null;
  }
}

const toError = (status: number, envelope: Partial<RosterEnvelope<unknown>> | undefined, fallback: string) =>
  new RosterApiError(
    status,
    envelope?.errorCode ?? (status === 403 ? "FORBIDDEN" : ""),
    envelope?.error || fallback,
    envelope?.responseData ?? null,
  );

/** Sends a request and returns the whole envelope (use for paged lists). Throws RosterApiError. */
export async function rosterRequest<T>(method: HttpMethod, path: string, body?: unknown): Promise<RosterEnvelope<T>> {
  let status: number;
  let envelope: RosterEnvelope<T>;

  if (isRosterMock()) {
    const { handleMockRequest } = await import("./mockServer");
    const res = await handleMockRequest(method, path, body);
    status = res.status;
    envelope = res.body as RosterEnvelope<T>;
  } else {
    try {
      const res = await axiosConfig.request<RosterEnvelope<T>>({
        method,
        url: path,
        data: body,
        // The instance defaults to JSON, which would turn an uploaded file into text
        ...(typeof FormData !== "undefined" && body instanceof FormData ? { headers: { "Content-Type": "multipart/form-data" } } : {}),
      });
      status = res.status;
      envelope = res.data;
    } catch (err: any) {
      const res = err?.response;
      if (!res) throw new RosterApiError(0, "NETWORK_ERROR", err?.message ?? "Network error", null);
      throw toError(res.status, res.data, err.message);
    }
  }

  // The existing SAMS API can answer 200 with message "error"
  if (status >= 400 || envelope?.message === "error") throw toError(status, envelope, `Request failed (${status})`);
  return envelope;
}

/** Sends a request and returns responseData. Throws RosterApiError. */
export async function rosterCall<T>(method: HttpMethod, path: string, body?: unknown): Promise<T> {
  return (await rosterRequest<T>(method, path, body)).responseData;
}

export const rosterGet = <T>(path: string) => rosterCall<T>("GET", path);
export const rosterPost = <T>(path: string, body?: unknown) => rosterCall<T>("POST", path, body);
export const rosterPut = <T>(path: string, body?: unknown) => rosterCall<T>("PUT", path, body);
export const rosterDelete = <T>(path: string, body?: unknown) => rosterCall<T>("DELETE", path, body);

/** Builds "?a=1&b=2" from defined values */
export const toQuery = (params: Record<string, string | number | boolean | null | undefined>) => {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "");
  return entries.length ? `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString()}` : "";
};
