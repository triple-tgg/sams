import { locales } from "@/config";

/** "/en/flight/list" → "/flight/list"; "/en" → "/". Unknown prefixes are kept. */
export function stripLocale(pathname: string): string {
    const [, first, ...rest] = pathname.split("/");
    if (first && locales.includes(first)) return "/" + rest.join("/").replace(/\/$/, "");
    return pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
}

const PARAM_SEGMENT = /^\[[^/\]]+\]$/;

/** True for a route with a dynamic segment, e.g. "/qa/training-scheduler/[id]". */
export function isRoutePattern(route: string): boolean {
    return route.split("/").some((seg) => PARAM_SEGMENT.test(seg));
}

/**
 * True when a locale-stripped pathname is the route, or fills its dynamic
 * segments: "/qa/training-scheduler/12" matches "/qa/training-scheduler/[id]".
 */
export function matchesRoute(route: string, pathname: string): boolean {
    if (route === pathname) return true;
    if (!isRoutePattern(route)) return false;
    const rp = route.split("/");
    const pp = pathname.split("/");
    return rp.length === pp.length && rp.every((seg, i) => seg === pp[i] || (PARAM_SEGMENT.test(seg) && pp[i].length > 0));
}
