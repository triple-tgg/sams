/**
 * Internal tutorial → nextstepjs@2.3 tour.
 *
 * Only fields that exist on nextstepjs `Step` are emitted (checked against
 * node_modules/nextstepjs/dist/types/index.d.ts, v2.3.0). Everything SAMS-specific
 * (step id, completion condition, timeout, permissions…) stays in `ResolvedStep`,
 * which the tutorial manager and card read by step index.
 */
import type { Step } from "nextstepjs";
import type { PermissionIndex } from "@/lib/permission-utils";
import { visibleSteps, stepRoute } from "./access";
import { isRoutePattern, matchesRoute } from "./paths";
import { targetSelector } from "./targets";
import { getChangedSteps } from "./versioning";
import { DEFAULT_TARGET_TIMEOUT_MS, type Tutorial, type TutorialStep } from "./types";

/**
 * Same shape as nextstepjs' internal `TourWithCustomCard` (not exported from
 * the package index in 2.3.0): with a custom card, steps omit showControls/showSkip.
 */
type NextStepStep = Omit<Step, "showControls" | "showSkip">;
export interface TourWithCustomCard {
    tour: string;
    steps: NextStepStep[];
}

/** nextstepjs default selector retry delay (ms). */
export const SELECTOR_RETRY_DELAY_MS = 200;
/** Clearance for the fixed header when scrolling a target into view. */
export const HEADER_SCROLL_OFFSET = 80;

export interface ResolvedStep {
    step: TutorialStep;
    /** Target id actually used at this viewport width (null = centred card). */
    targetId: string | null;
    selector: string | undefined;
    /** Locale-stripped route the step runs on. */
    route: string;
    timeoutMs: number;
}

export interface TutorialRun {
    tutorialId: string;
    version: string;
    mode: "full" | "whats-new";
    tour: TourWithCustomCard;
    steps: ResolvedStep[];
}

export interface BuildRunOptions {
    index: PermissionIndex;
    viewportWidth: number;
    /** e.g. "en" — prefixed to every route NextStep navigates to. */
    locale: string;
    /** Locale-stripped path the user is on when the tour starts. */
    currentPath: string;
    translate: (key: string) => string;
    mode?: "full" | "whats-new";
    /** For "whats-new": the version the user completed. */
    completedVersion?: string | null;
}

export function resolveTargetId(step: TutorialStep, viewportWidth: number): string | null {
    const alt = [...(step.responsiveTargets ?? [])]
        .sort((a, b) => a.below - b.below)
        .find((r) => viewportWidth < r.below);
    return alt?.target ?? step.target ?? null;
}

export function messageKey(tutorialId: string, stepId: string, field: "title" | "content"): string {
    return `${tutorialId}.steps.${stepId}.${field}`;
}

function withLocale(locale: string, path: string): string {
    return `/${locale}${path === "/" ? "" : path}`;
}

/**
 * Builds the run for one start of a tutorial. Steps the user may not see are
 * removed first, so NextStep never highlights a hidden action. Returns null
 * when nothing is left to show.
 */
export function buildTutorialRun(tutorial: Tutorial, opts: BuildRunOptions): TutorialRun | null {
    const mode = opts.mode ?? "full";
    let steps = visibleSteps(opts.index, tutorial);
    if (mode === "whats-new" && opts.completedVersion) {
        const changed = new Set(getChangedSteps(tutorial, opts.completedVersion).map((s) => s.id));
        steps = steps.filter((s) => changed.has(s.id));
    }
    if (steps.length === 0) return null;

    const resolved: ResolvedStep[] = [];
    let lastRoute = opts.currentPath;
    for (const step of steps) {
        let route = stepRoute(tutorial, step) ?? lastRoute;
        // A dynamic route (e.g. /qa/training-scheduler/[id]) can't be navigated to:
        // its steps run on the matching page the user is on, and nowhere else.
        if (isRoutePattern(route)) {
            if (!matchesRoute(route, opts.currentPath)) return null;
            route = opts.currentPath;
        }
        const targetId = resolveTargetId(step, opts.viewportWidth);
        resolved.push({
            step,
            targetId,
            selector: targetId ? targetSelector(targetId) : undefined,
            route,
            timeoutMs: step.timeoutMs ?? DEFAULT_TARGET_TIMEOUT_MS,
        });
        lastRoute = route;
    }

    const nsSteps: NextStepStep[] = resolved.map((r, i) => {
        const next = resolved[i + 1];
        const prev = resolved[i - 1];
        const interactive = !!r.step.requiredAction;
        const s: NextStepStep = {
            title: opts.translate(messageKey(tutorial.id, r.step.id, "title")),
            content: opts.translate(messageKey(tutorial.id, r.step.id, "content")),
            selector: r.selector,
            side: r.step.placement ?? "bottom",
            pointerPadding: r.step.padding ?? 6,
            pointerRadius: 8,
            // Non-interactive steps must not let a click reach the highlighted control.
            disableInteraction: !interactive,
            // Arrow keys / Escape would fire while the user types in an interactive step.
            blockKeyboardControl: interactive,
            scrollOffset: HEADER_SCROLL_OFFSET,
            selectorRetryAttempts: Math.ceil(r.timeoutMs / SELECTOR_RETRY_DELAY_MS),
            selectorRetryDelay: SELECTOR_RETRY_DELAY_MS,
        };
        if (next && next.route !== r.route) s.nextRoute = withLocale(opts.locale, next.route);
        if (prev && prev.route !== r.route) s.prevRoute = withLocale(opts.locale, prev.route);
        return s;
    });

    return {
        tutorialId: tutorial.id,
        version: tutorial.version,
        mode,
        tour: { tour: tutorial.id, steps: nsSteps },
        steps: resolved,
    };
}
