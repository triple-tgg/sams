/**
 * Product Tour & Onboarding — internal configuration types.
 *
 * These types describe SAMS tutorials. They are NOT NextStep.js types: the
 * adapter (`./adapter.ts`) turns them into the `Tour` / `Step` shapes that
 * nextstepjs@2.x accepts. Never pass these objects to NextStep directly.
 *
 * Rules: .agents/product-tour/RULES.md
 */
import type { MenuCodeRef } from "@/lib/permission-codes";
import type { PermissionAction } from "@/lib/permission-utils";

/** Tutorial kinds supported by the system (spec §8). */
export type TutorialType =
    | "first-time-onboarding"
    | "page-introduction"
    | "feature-introduction"
    | "guided-tour"
    | "interactive"
    | "cross-page-workflow"
    | "whats-new"
    | "contextual-help";

/** Lifecycle status (spec §20). Only "active" tutorials are offered to users. */
export type TutorialStatus =
    | "draft"
    | "active"
    | "needs-review"
    | "outdated"
    | "broken"
    | "deprecated"
    | "archived";

/**
 * How a tutorial starts.
 * - manual: only from the Tutorials launcher (Replay is always manual).
 * - first-visit: may auto-start on the entry route the first time; auto-start
 *   is additionally gated by NEXT_PUBLIC_TUTORIAL_AUTO_START (off by default).
 */
export type TutorialTrigger = "manual" | "first-visit";

/** Card placement — the exact values nextstepjs@2.3 `Step.side` accepts. */
export type TutorialPlacement =
    | "top"
    | "bottom"
    | "left"
    | "right"
    | "top-left"
    | "top-right"
    | "bottom-left"
    | "bottom-right"
    | "left-top"
    | "left-bottom"
    | "right-top"
    | "right-bottom";

/** A permission requirement, using the app's existing menu-permission model. */
export interface TutorialPermission {
    menuCodes: MenuCodeRef;
    /** A list means "any of them". Defaults to "canView". */
    action?: PermissionAction | readonly PermissionAction[];
}

/**
 * A step is shown when ALL `allOf` and at least ONE `anyOf` requirement pass
 * (an empty / missing list passes).
 */
export interface PermissionRule {
    allOf?: readonly TutorialPermission[];
    anyOf?: readonly TutorialPermission[];
}

/**
 * What the user must do before the step lets them continue (interactive
 * steps). Checked in the browser by the tutorial card.
 */
export type CompletionCondition =
    /** The user clicks the target (or `target`). */
    | { type: "click"; target?: string }
    /** An input inside the target has a value (optionally matching `pattern`). */
    | { type: "input-value"; target?: string; pattern?: string }
    /** An element is present and visible, e.g. a dialog the user opened. */
    | { type: "element-visible"; target: string }
    /** The browser is on this (locale-stripped) route. */
    | { type: "route"; path: string };

/**
 * Safety class of what a step asks the user to do (spec §12). Tutorials never
 * perform actions themselves. A step may only ASK the user to do something
 * that is read-only (open a filter, type a search, run a list query, switch a
 * tab). Anything that creates, changes or deletes data needs a sandbox, which
 * does not exist yet — so "sandbox" is rejected by the validator for now.
 */
export type StepSafety = "read-only" | "sandbox";

/** A target id that applies below a viewport width (responsive layouts). */
export interface ResponsiveTarget {
    /** Used when `window.innerWidth < below`. */
    below: number;
    target: string;
}

export interface TutorialStep {
    /** Unique within the tutorial; also the i18n key segment. kebab-case. */
    id: string;
    /**
     * Stable target id `[module].[feature].[element]` — rendered in the UI as
     * `data-tour="<id>"`. Omit for a centred, untargeted card.
     */
    target?: string;
    /** Alternative targets for smaller viewports (first match wins). */
    responsiveTargets?: readonly ResponsiveTarget[];
    placement?: TutorialPlacement;
    /**
     * Locale-stripped route the step lives on. When it differs from the
     * previous step's route the adapter emits NextStep `nextRoute`/`prevRoute`.
     * Defaults to the tutorial's entryRoute.
     */
    route?: string;
    /** Extra permission needed for this step; the step is dropped otherwise. */
    permissions?: PermissionRule;
    /** Interactive: what the user must do. */
    requiredAction?: {
        completion: CompletionCondition;
        safety: StepSafety;
        /** Move to the next step automatically once the condition is met. */
        autoAdvance?: boolean;
    };
    /**
     * Wait for the target to appear (async rendering / loading state) before
     * showing "not available". Defaults to DEFAULT_TARGET_TIMEOUT_MS.
     */
    timeoutMs?: number;
    /**
     * When the target cannot be found within the timeout:
     * - "skip-step": the card offers to continue without it (default)
     * - "end-tour": the card only offers to close the tour
     */
    onMissingTarget?: "skip-step" | "end-tour";
    /** Tutorial version the step was added or last changed in (What's New). */
    since?: string;
    /** Highlight padding in px. */
    padding?: number;
}

export interface Tutorial {
    /** Unique, kebab-case. Also the NextStep tour name and the i18n namespace key. */
    id: string;
    /** Module as found in the app (see .agents/product-tour/ARCHITECTURE.md). */
    module: string;
    feature: string;
    /** Semver. See versioning policy in RULES.md. */
    version: string;
    type: TutorialType;
    status: TutorialStatus;
    /**
     * Informational role names. SAMS roles are DB data (Master Data › Role),
     * so access is decided by `permissions` (menu permissions), never by role name.
     */
    roles?: readonly string[];
    /** Needed to see the tutorial at all. */
    permissions?: PermissionRule;
    /** Locale-stripped route the tutorial starts on. */
    entryRoute: string;
    /** Where else the tutorial can be launched from (e.g. any page for onboarding). */
    launchAnywhere?: boolean;
    trigger: TutorialTrigger;
    /** NEXT_PUBLIC_TUTORIAL_FLAGS must list these (comma separated). */
    featureFlags?: readonly string[];
    /** Files whose change can affect the tutorial (impact detection). */
    relatedSourceFiles: readonly string[];
    relatedComponents?: readonly string[];
    /** Business rules the tutorial explains, with where they are documented. */
    relatedBusinessRules?: readonly string[];
    steps: readonly TutorialStep[];
    /** ISO date (YYYY-MM-DD). */
    lastUpdated: string;
    /** One line per version, newest first. */
    changelog?: readonly { version: string; date: string; summary: string }[];
}

// ── Progress (spec §14) ─────────────────────────────────────────────────

export type ProgressStatus = "not-started" | "in-progress" | "completed" | "skipped" | "dismissed";

export interface TutorialProgress {
    userId: string;
    tutorialId: string;
    /** Version the user last saw. */
    tutorialVersion: string;
    /** Step id the user was on (resume). */
    currentStepId: string | null;
    status: ProgressStatus;
    startedAt: string | null;
    completedAt: string | null;
    lastAccessedAt: string | null;
    dismissedAt: string | null;
    /** Highest version the user completed — kept across version changes. */
    completedVersion: string | null;
}

export const DEFAULT_TARGET_TIMEOUT_MS = 4000;
/** Cross-page step: how long to wait for the next page's target. */
export const DEFAULT_ROUTE_TIMEOUT_MS = 10000;
