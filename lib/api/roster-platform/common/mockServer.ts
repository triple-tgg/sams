/**
 * In-browser mock of the Roster Platform API, used while the backend is being built.
 * Turned on with NEXT_PUBLIC_ROSTER_MOCK=1 (see client.ts). Responses follow the API
 * spec exactly (envelope, HTTP status, errorCode) so screens behave the same against
 * the real API.
 *
 * Each module registers a loader in its api file:
 *   registerMockLoader(() => import("./mock"));
 * and its mock.ts calls mockRoute(...) for every endpoint it fakes. Loaders only run
 * when mock mode is on, so mock data stays out of normal page loads.
 */
import type { RosterEnvelope } from "./types";

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

export interface MockRequest {
  method: HttpMethod;
  path: string;
  params: Record<string, string>;
  query: Record<string, string>;
  body: any;
}

export interface MockResponse {
  status: number;
  body: RosterEnvelope<unknown>;
}

type Handler = (req: MockRequest) => MockResponse | Promise<MockResponse>;

interface Route {
  method: HttpMethod;
  pattern: RegExp;
  keys: string[];
  handler: Handler;
}

const routes: Route[] = [];
const loaders = new Set<() => Promise<unknown>>();
let loaded: Promise<unknown> | null = null;

/** Registers a module's mock file; it is imported on the first mocked request. */
export function registerMockLoader(loader: () => Promise<unknown>) {
  loaders.add(loader);
  loaded = null;
}

/** Path pattern like "/roster/flights/:flightId/assign". Later registrations win. */
export function mockRoute(method: HttpMethod, path: string, handler: Handler) {
  const keys: string[] = [];
  const source = path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\?:([A-Za-z]+)/g, (_, key: string) => {
    keys.push(key);
    return "([^/]+)";
  });
  routes.unshift({ method, pattern: new RegExp(`^${source}$`), keys, handler });
}

export const mockOk = <T>(responseData: T, paging?: { page: number; perPage: number; total: number }): MockResponse => ({
  status: 200,
  body: { message: "success", responseData, error: "", ...(paging ?? {}) },
});

export const mockError = (status: number, errorCode: string, error: string, responseData: unknown = null): MockResponse => ({
  status,
  body: { message: "error", responseData, error, errorCode },
});

/** Simulated network latency so loading states are visible */
const LATENCY_MS = 250;

export async function handleMockRequest(method: HttpMethod, url: string, body: unknown): Promise<MockResponse> {
  if (!loaded) loaded = Promise.all(Array.from(loaders, (load) => load()));
  await loaded;
  await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));

  const [path, search = ""] = url.split("?");
  const query = Object.fromEntries(new URLSearchParams(search));
  for (const route of routes) {
    if (route.method !== method) continue;
    const match = route.pattern.exec(path);
    if (!match) continue;
    const params = Object.fromEntries(route.keys.map((key, i) => [key, decodeURIComponent(match[i + 1])]));
    // Copy the body so a handler cannot mutate the caller's object (an upload cannot be cloned)
    return route.handler({ method, path, params, query, body: body === undefined || body instanceof FormData ? body : structuredClone(body) });
  }
  return mockError(404, "NOT_FOUND", `No mock for ${method} ${path}`);
}

/** For tests: forget every route and loader */
export function resetMockServer() {
  routes.length = 0;
  loaders.clear();
  loaded = null;
}
