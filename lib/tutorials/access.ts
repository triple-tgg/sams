/**
 * Who may see a tutorial and which of its steps (spec §13).
 *
 * Uses the app's real menu-permission model (`lib/permission-utils`), the same
 * one the sidebar, RoutePermissionGuard and PermissionActionGuard use. Role
 * names are never checked: SAMS roles are DB data mapped to menu permissions.
 *
 * This is a UX filter only — the backend still authorizes every request.
 */
import { hasPermission, type PermissionIndex } from "@/lib/permission-utils";
import { canAccessRoute } from "@/lib/route-permissions";
import type { PermissionRule, Tutorial, TutorialPermission, TutorialStep } from "./types";

function passes(index: PermissionIndex, p: TutorialPermission): boolean {
    return hasPermission(index, p.menuCodes, p.action ?? "canView");
}

export function passesRule(index: PermissionIndex, rule: PermissionRule | undefined): boolean {
    if (!rule) return true;
    const all = rule.allOf ?? [];
    const any = rule.anyOf ?? [];
    return all.every((p) => passes(index, p)) && (any.length === 0 || any.some((p) => passes(index, p)));
}

/** Comma separated NEXT_PUBLIC_TUTORIAL_FLAGS → set. */
export function parseFeatureFlags(raw: string | undefined | null): Set<string> {
    return new Set(
        (raw ?? "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
    );
}

/**
 * Route of a step. `null` = "the page the user is on" — only for steps
 * without `route` in a `launchAnywhere` tutorial (e.g. header / sidebar steps).
 */
export function stepRoute(tutorial: Tutorial, step: TutorialStep): string | null {
    if (step.route) return step.route;
    return tutorial.launchAnywhere ? null : tutorial.entryRoute;
}

/** A step is visible when its own rule passes and the user can open its route. */
export function canSeeStep(index: PermissionIndex, tutorial: Tutorial, step: TutorialStep): boolean {
    const route = stepRoute(tutorial, step);
    return passesRule(index, step.permissions) && (route === null || canAccessRoute(index, route));
}

export interface AccessContext {
    index: PermissionIndex;
    flags: Set<string>;
}

/**
 * True when the tutorial is active, its flags are on, the user passes its
 * permission rule, can open the entry route, and at least one step remains.
 */
export function canSeeTutorial(ctx: AccessContext, tutorial: Tutorial): boolean {
    if (tutorial.status !== "active") return false;
    if ((tutorial.featureFlags ?? []).some((f) => !ctx.flags.has(f))) return false;
    if (!passesRule(ctx.index, tutorial.permissions)) return false;
    if (!tutorial.launchAnywhere && !canAccessRoute(ctx.index, tutorial.entryRoute)) return false;
    return visibleSteps(ctx.index, tutorial).length > 0;
}

export function visibleSteps(index: PermissionIndex, tutorial: Tutorial): TutorialStep[] {
    return tutorial.steps.filter((s) => canSeeStep(index, tutorial, s));
}

export function availableTutorials(ctx: AccessContext, tutorials: readonly Tutorial[]): Tutorial[] {
    return tutorials.filter((t) => canSeeTutorial(ctx, t));
}
