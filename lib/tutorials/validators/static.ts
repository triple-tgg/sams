/**
 * Static tutorial validation (spec §19 "Static validation" + "Safety").
 * Pure: every input comes from `SourceFacts` (see ./source-scan.ts for the
 * Node implementation), so it can run in tests, scripts and CI alike.
 */
import { MENU } from "@/lib/permission-codes";
import type { Tutorial, TutorialPermission, PermissionRule } from "../types";
import { isMutatingTarget, isValidTargetId } from "../targets";
import { compareVersions, isValidVersion } from "../versioning";
import { messageKey } from "../adapter";

export type IssueLevel = "error" | "warning";

export interface ValidationIssue {
    level: IssueLevel;
    code: string;
    tutorialId: string;
    stepId?: string;
    message: string;
}

export interface SourceFacts {
    /** target id → files that render `data-tour="<id>"` */
    targets: Map<string, string[]>;
    /** Locale-stripped page routes, e.g. "/flight/list", "/hr/staff/[id]" */
    routes: Set<string>;
    /** Flattened Tutorials.* message keys → value */
    messages: Map<string, string>;
    /** Repo-relative paths that exist */
    fileExists: (path: string) => boolean;
}

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const KNOWN_CODES = new Set<string>(Object.values(MENU));
const INACTIVE = new Set(["deprecated", "archived", "draft"]);

function routeExists(routes: Set<string>, route: string): boolean {
    if (routes.has(route)) return true;
    // match dynamic segments: /hr/staff/12 → /hr/staff/[id]
    const parts = route.split("/");
    return [...routes].some((r) => {
        const rp = r.split("/");
        return rp.length === parts.length && rp.every((seg, i) => seg === parts[i] || /^\[.+\]$/.test(seg));
    });
}

function permissionsOf(rule: PermissionRule | undefined): TutorialPermission[] {
    return [...(rule?.allOf ?? []), ...(rule?.anyOf ?? [])];
}

export function validateTutorials(tutorials: readonly Tutorial[], facts: SourceFacts): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    const add = (level: IssueLevel, code: string, tutorialId: string, message: string, stepId?: string) =>
        issues.push({ level, code, tutorialId, stepId, message });

    const seen = new Set<string>();
    for (const t of tutorials) {
        const missingTargetLevel: IssueLevel = INACTIVE.has(t.status) ? "warning" : "error";

        // ── identity & metadata ─────────────────────────────────────────
        if (!KEBAB.test(t.id)) add("error", "tutorial-id-format", t.id, `Tutorial id "${t.id}" must be kebab-case.`);
        if (seen.has(t.id)) add("error", "tutorial-id-duplicate", t.id, `Tutorial id "${t.id}" is used twice.`);
        seen.add(t.id);
        if (!isValidVersion(t.version)) add("error", "version-format", t.id, `Version "${t.version}" is not MAJOR.MINOR.PATCH.`);
        if (!ISO_DATE.test(t.lastUpdated)) add("error", "last-updated-format", t.id, `lastUpdated "${t.lastUpdated}" must be YYYY-MM-DD.`);
        if (!t.module || !t.feature) add("error", "metadata-missing", t.id, "module and feature are required.");
        if (t.changelog?.length && t.changelog[0].version !== t.version)
            add("warning", "changelog-stale", t.id, `Newest changelog entry is ${t.changelog[0].version}, version is ${t.version}.`);
        if (!t.changelog?.length) add("warning", "changelog-missing", t.id, "Add a changelog entry for the current version.");

        // ── related files ───────────────────────────────────────────────
        if (t.relatedSourceFiles.length === 0)
            add("error", "related-files-missing", t.id, "relatedSourceFiles is empty — impact detection cannot map this tutorial.");
        for (const f of t.relatedSourceFiles)
            if (!facts.fileExists(f)) add("error", "related-file-not-found", t.id, `relatedSourceFiles: "${f}" does not exist.`);

        // ── routes ──────────────────────────────────────────────────────
        if (!t.entryRoute.startsWith("/") || !routeExists(facts.routes, t.entryRoute))
            add("error", "route-not-found", t.id, `entryRoute "${t.entryRoute}" is not a page in app/[locale].`);

        // ── permissions ─────────────────────────────────────────────────
        const allPerms = [...permissionsOf(t.permissions), ...t.steps.flatMap((s) => permissionsOf(s.permissions))];
        for (const p of allPerms) {
            const codes = typeof p.menuCodes === "string" ? [p.menuCodes] : p.menuCodes;
            for (const c of codes)
                if (!KNOWN_CODES.has(c)) add("error", "menu-code-unknown", t.id, `Menu code "${c}" is not in lib/permission-codes.ts MENU.`);
        }

        // ── texts ───────────────────────────────────────────────────────
        for (const k of [`${t.id}.title`, `${t.id}.description`])
            if (!facts.messages.get(k)?.trim()) add("error", "message-missing", t.id, `messages/en.json is missing Tutorials.${k}.`);

        // ── steps ───────────────────────────────────────────────────────
        if (t.steps.length === 0) add("error", "steps-empty", t.id, "A tutorial needs at least one step.");
        const stepIds = new Set<string>();
        const routesUsed = new Set<string>();
        for (const s of t.steps) {
            if (!KEBAB.test(s.id)) add("error", "step-id-format", t.id, `Step id "${s.id}" must be kebab-case.`, s.id);
            if (stepIds.has(s.id)) add("error", "step-id-duplicate", t.id, `Step id "${s.id}" is used twice.`, s.id);
            stepIds.add(s.id);

            for (const field of ["title", "content"] as const) {
                const key = messageKey(t.id, s.id, field);
                if (!facts.messages.get(key)?.trim())
                    add("error", "message-missing", t.id, `messages/en.json is missing Tutorials.${key}.`, s.id);
            }

            if (s.route) {
                routesUsed.add(s.route);
                if (!routeExists(facts.routes, s.route))
                    add("error", "route-not-found", t.id, `Step route "${s.route}" is not a page in app/[locale].`, s.id);
            } else routesUsed.add(t.launchAnywhere ? "(current)" : t.entryRoute);

            const targets = [s.target, ...(s.responsiveTargets ?? []).map((r) => r.target)];
            const c = s.requiredAction?.completion;
            if (c && "target" in c && c.target) targets.push(c.target);
            for (const id of targets) {
                if (!id) continue;
                if (!isValidTargetId(id)) {
                    add("error", "target-format", t.id, `Target "${id}" must be [module].[feature].[element] kebab-case.`, s.id);
                    continue;
                }
                const files = facts.targets.get(id);
                if (!files?.length)
                    add(missingTargetLevel, "target-not-found", t.id, `No element renders data-tour="${id}".`, s.id);
                else if (files.length > 1)
                    add("warning", "target-duplicate", t.id, `data-tour="${id}" appears in ${files.length} places: ${files.join(", ")}. It must be unique on the page.`, s.id);
            }

            if (s.since) {
                if (!isValidVersion(s.since)) add("error", "since-format", t.id, `since "${s.since}" is not semver.`, s.id);
                else if (compareVersions(s.since, t.version) > 0)
                    add("error", "since-ahead", t.id, `since ${s.since} is newer than the tutorial version ${t.version}.`, s.id);
            }
            if (t.type === "whats-new" && !s.since)
                add("error", "since-missing", t.id, "What's New steps must set `since`.", s.id);

            // ── safety (spec §12) ───────────────────────────────────────
            if (s.requiredAction) {
                if (s.requiredAction.safety !== "read-only")
                    add("error", "unsafe-action", t.id, "Only read-only actions are allowed: no sandbox / simulation mode exists yet.", s.id);
                const acted = c && "target" in c && c.target ? c.target : s.target;
                if (acted && isMutatingTarget(acted) && (c?.type === "click"))
                    add("error", "unsafe-action", t.id, `Step asks the user to click "${acted}", which changes data.`, s.id);
                if (!acted && c?.type !== "route")
                    add("error", "completion-target-missing", t.id, "Interactive step has no target to act on.", s.id);
                if (c?.type === "input-value" && c.pattern) {
                    try {
                        new RegExp(c.pattern);
                    } catch {
                        add("error", "completion-pattern", t.id, `Invalid pattern "${c.pattern}".`, s.id);
                    }
                }
                if (c?.type === "route" && !routeExists(facts.routes, c.path))
                    add("error", "route-not-found", t.id, `Completion route "${c.path}" is not a page.`, s.id);
            }
        }

        if (t.type === "interactive" && !t.steps.some((s) => s.requiredAction))
            add("warning", "interactive-without-action", t.id, "Type is interactive but no step has requiredAction.");
        if (t.type === "cross-page-workflow" && routesUsed.size < 2)
            add("warning", "cross-page-single-route", t.id, "Type is cross-page-workflow but all steps are on one route.");
    }
    return issues;
}

export function hasErrors(issues: readonly ValidationIssue[]): boolean {
    return issues.some((i) => i.level === "error");
}
