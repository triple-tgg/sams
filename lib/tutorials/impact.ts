/**
 * Deterministic tutorial impact detection from a git diff (spec §16).
 *
 * This finds every tutorial a change MAY affect and says why. It does not
 * decide that a tutorial is still correct — that needs a semantic review by
 * the Product Tour Agent or a developer (WORKFLOW.md step 7). A tutorial with
 * impact and no definition change is reported as "review-required".
 */
import type { Tutorial } from "./types";
import { classifyBump, type VersionBump } from "./versioning";

export type ChangeStatus = "A" | "M" | "D" | "R";

export interface FileChange {
    path: string;
    status: ChangeStatus;
    /** For renames. */
    oldPath?: string;
    added: string[];
    removed: string[];
}

export type ImpactKind =
    | "definition-changed"
    | "source-changed"
    | "route-changed"
    | "route-removed"
    | "target-removed"
    | "target-moved"
    | "target-file-changed"
    | "permission-changed"
    | "content-changed"
    | "design-system-changed"
    | "tutorial-engine-changed";

export type Severity = "high" | "medium" | "low";

export interface ImpactReason {
    kind: ImpactKind;
    severity: Severity;
    file: string;
    detail: string;
}

export type ImpactState =
    /** Definition updated in this change — check the version bump. */
    | "updated"
    /** Affected, definition untouched — review and update, or record no impact with a reason. */
    | "review-required"
    /** Only low-severity signals (design system / engine) — smoke-test the tutorial. */
    | "check-recommended"
    | "no-impact";

export interface TutorialImpact {
    tutorialId: string;
    state: ImpactState;
    reasons: ImpactReason[];
    versionBefore: string | null;
    versionAfter: string;
    bump: VersionBump | "new";
    /** Definition changed but version did not move. */
    versionNotBumped: boolean;
}

export interface ImpactInput {
    changes: FileChange[];
    tutorials: readonly Tutorial[];
    /** tutorial id → definition file (repo-relative) */
    definitionFiles: Map<string, string>;
    /** tutorial id → version on the base commit (missing = new tutorial) */
    baseVersions: Map<string, string>;
    /** Tutorials.* message keys whose value differs between base and head */
    changedMessageKeys: Set<string>;
    /** target id → files rendering it on head */
    headTargets: Map<string, string[]>;
}

export interface CoverageGap {
    module: string;
    files: string[];
}

export interface ImpactResult {
    tutorials: TutorialImpact[];
    /** Tutorials present on base but gone on head (should be deprecated, not deleted). */
    removedTutorials: string[];
    /** Changed UI files no tutorial is linked to — evaluate whether a tutorial is needed. */
    coverageGaps: CoverageGap[];
    hasImpact: boolean;
}

const PERMISSION_FILES = new Set(["lib/permission-codes.ts", "lib/route-permissions.ts", "lib/menus.ts", "lib/permission-utils.ts"]);
const DESIGN_SYSTEM = /^(components\/ui\/|app\/\[locale\]\/(globals|theme)\.css$|components\/partials\/(header|sidebar)\/)/;
const ENGINE = /^(lib\/tutorials\/(?!tours\/)|components\/tutorials\/)(?!.*\.test\.ts$)/;
const TARGET_IN_LINE = /data-tour=["']([^"']+)["']/g;

/** "app/[locale]/(protected)/flight/list/components/x.tsx" → "/flight/list/components/x.tsx" */
function appPath(file: string): string | null {
    const m = file.match(/^app\/\[locale\]\/(.*)$/);
    if (!m) return null;
    return "/" + m[1].split("/").filter((s) => !/^\(.+\)$/.test(s)).join("/");
}

export function moduleOfFile(file: string): string | null {
    const p = appPath(file);
    if (p) {
        const segs = p.split("/").filter(Boolean);
        // a file directly under app/[locale]/(group)/ is the app shell (layouts, error pages)
        return segs.length <= 1 ? "app-shell" : segs[0];
    }
    const c = file.match(/^components\/([^/]+)\//);
    if (c && c[1] !== "ui" && c[1] !== "tutorials") return `components/${c[1]}`;
    return null;
}

function isUiFile(file: string): boolean {
    return /\.(tsx|jsx)$/.test(file) && (file.startsWith("app/") || file.startsWith("components/"));
}

function targetsIn(lines: string[]): Set<string> {
    const s = new Set<string>();
    for (const l of lines) for (const m of l.matchAll(TARGET_IN_LINE)) s.add(m[1]);
    return s;
}

function tutorialTargets(t: Tutorial): Set<string> {
    const s = new Set<string>();
    for (const step of t.steps) {
        if (step.target) s.add(step.target);
        for (const r of step.responsiveTargets ?? []) s.add(r.target);
        const c = step.requiredAction?.completion;
        if (c && "target" in c && c.target) s.add(c.target);
    }
    return s;
}

function tutorialRoutes(t: Tutorial): string[] {
    // launchAnywhere tutorials are not tied to their entry route (it only marks where auto-start happens).
    const r = new Set<string>(t.launchAnywhere ? [] : [t.entryRoute]);
    for (const s of t.steps) if (s.route) r.add(s.route);
    return [...r];
}

function tutorialCodes(t: Tutorial): string[] {
    const out: string[] = [];
    const rules = [t.permissions, ...t.steps.map((s) => s.permissions)];
    for (const rule of rules)
        for (const p of [...(rule?.allOf ?? []), ...(rule?.anyOf ?? [])])
            out.push(...(typeof p.menuCodes === "string" ? [p.menuCodes] : p.menuCodes));
    return out;
}

export function analyzeImpact(input: ImpactInput): ImpactResult {
    const allAdded = new Set<string>();
    for (const c of input.changes) for (const id of targetsIn(c.added)) allAdded.add(id);

    const linkedFiles = new Set<string>();
    const results: TutorialImpact[] = [];

    for (const t of input.tutorials) {
        const reasons: ImpactReason[] = [];
        const push = (kind: ImpactKind, severity: Severity, file: string, detail: string) =>
            reasons.push({ kind, severity, file, detail });

        const related = new Set([...t.relatedSourceFiles]);
        related.forEach((f) => linkedFiles.add(f));
        const defFile = input.definitionFiles.get(t.id);
        if (defFile) linkedFiles.add(defFile);
        const targets = tutorialTargets(t);
        const routes = tutorialRoutes(t);
        const codes = tutorialCodes(t);
        const targetFiles = new Set<string>();
        for (const id of targets) for (const f of input.headTargets.get(id) ?? []) targetFiles.add(f);

        let definitionChanged = false;
        const designFiles: string[] = [];
        const engineFiles: string[] = [];

        for (const c of input.changes) {
            const files = [c.path, c.oldPath].filter(Boolean) as string[];

            if (defFile && files.includes(defFile)) {
                definitionChanged = true;
                push("definition-changed", "low", c.path, "Tutorial definition changed.");
            }

            if (files.some((f) => related.has(f)))
                push(c.status === "D" ? "route-removed" : "source-changed", c.status === "D" ? "high" : "medium", c.path,
                    c.status === "D" ? "A related source file was deleted." : "A related source file changed.");
            else if (files.some((f) => targetFiles.has(f)))
                push("target-file-changed", "medium", c.path, "A file that renders one of this tutorial's targets changed.");

            const ap = appPath(c.path);
            if (ap && !files.some((f) => related.has(f))) {
                for (const r of routes) {
                    if (ap === `${r}/page.tsx`) {
                        const deleted = c.status === "D";
                        push(deleted ? "route-removed" : "route-changed", deleted ? "high" : "medium", c.path,
                            `Page for route ${r} ${deleted ? "was deleted" : "changed"}.`);
                    } else if (ap.startsWith(r + "/")) {
                        push("route-changed", "medium", c.path, `A file under route ${r} changed.`);
                    } else {
                        // A layout / provider in a parent folder wraps the route (e.g. /flight/List.provider.tsx).
                        const dir = ap.slice(0, ap.lastIndexOf("/"));
                        if (dir && (r === dir || r.startsWith(dir + "/")))
                            push("route-changed", "medium", c.path, `A parent layout or provider of route ${r} changed.`);
                    }
                }
            }

            for (const id of targetsIn(c.removed)) {
                if (!targets.has(id)) continue;
                if (allAdded.has(id) || (input.headTargets.get(id)?.length ?? 0) > 0)
                    push("target-moved", "low", c.path, `data-tour="${id}" moved or its element changed.`);
                else push("target-removed", "high", c.path, `data-tour="${id}" was removed and no longer exists.`);
            }

            if (PERMISSION_FILES.has(c.path)) {
                const lines = [...c.added, ...c.removed];
                const hits = [...codes.filter((code) => lines.some((l) => l.includes(`"${code}"`) || l.includes(`.${code}`))),
                    ...routes.filter((r) => lines.some((l) => l.includes(`"${r}"`)))];
                if (hits.length)
                    push("permission-changed", "high", c.path, `Permission mapping changed for: ${[...new Set(hits)].join(", ")}.`);
            }

            if (DESIGN_SYSTEM.test(c.path) && !files.some((f) => related.has(f))) designFiles.push(c.path);
            if (ENGINE.test(c.path) && !files.some((f) => related.has(f))) engineFiles.push(c.path);
        }
        if (designFiles.length)
            push("design-system-changed", "low", designFiles.join(", "), "Shared UI changed — re-check placement and visuals.");
        if (engineFiles.length)
            push("tutorial-engine-changed", "low", engineFiles.join(", "), "Tutorial engine / card changed — smoke-test the tutorial.");

        const changedKeys = [...input.changedMessageKeys].filter((k) => k.startsWith(`${t.id}.`));
        if (changedKeys.length) push("content-changed", "low", "messages/en.json", `Texts changed: ${changedKeys.join(", ")}.`);

        const before = input.baseVersions.get(t.id) ?? null;
        const bump = before === null ? "new" : classifyBump(before, t.version);
        const significant = reasons.some((r) => r.severity !== "low");
        const state: ImpactState = definitionChanged || changedKeys.length
            ? "updated"
            : significant
                ? "review-required"
                : reasons.length
                    ? "check-recommended"
                    : "no-impact";

        results.push({
            tutorialId: t.id,
            state,
            reasons,
            versionBefore: before,
            versionAfter: t.version,
            bump,
            versionNotBumped: state === "updated" && bump === "none",
        });
    }

    const headIds = new Set(input.tutorials.map((t) => t.id));
    const removedTutorials = [...input.baseVersions.keys()].filter((id) => !headIds.has(id));

    const gaps = new Map<string, string[]>();
    for (const c of input.changes) {
        if (!isUiFile(c.path) || linkedFiles.has(c.path) || ENGINE.test(c.path) || DESIGN_SYSTEM.test(c.path)) continue;
        const mod = moduleOfFile(c.path);
        if (!mod) continue;
        gaps.set(mod, [...(gaps.get(mod) ?? []), c.path]);
    }

    return {
        tutorials: results,
        removedTutorials,
        coverageGaps: [...gaps].map(([module, files]) => ({ module, files })),
        hasImpact: results.some((r) => r.state !== "no-impact") || removedTutorials.length > 0,
    };
}
