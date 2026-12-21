/**
 * Tutorial versioning (spec §14).
 *
 * PATCH — wording / small fixes. Users who completed the tutorial see nothing new.
 * MINOR — steps added or changed, main workflow unchanged. Users who completed an
 *         older version are offered "What's new" = only steps with `since` newer
 *         than the version they completed.
 * MAJOR — workflow or business logic changed. Users are offered the full
 *         tutorial again (their history is kept, nothing is forced).
 */
import type { Tutorial, TutorialProgress, TutorialStep } from "./types";

export interface SemVer {
    major: number;
    minor: number;
    patch: number;
}

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function isValidVersion(v: string): boolean {
    return SEMVER.test(v);
}

export function parseVersion(v: string): SemVer | null {
    const m = v.match(SEMVER);
    if (!m) return null;
    return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };
}

/** -1 / 0 / 1. Invalid versions sort first. */
export function compareVersions(a: string, b: string): number {
    const pa = parseVersion(a);
    const pb = parseVersion(b);
    if (!pa && !pb) return 0;
    if (!pa) return -1;
    if (!pb) return 1;
    for (const k of ["major", "minor", "patch"] as const) {
        if (pa[k] !== pb[k]) return pa[k] < pb[k] ? -1 : 1;
    }
    return 0;
}

export type VersionBump = "none" | "patch" | "minor" | "major" | "downgrade" | "invalid";

export function classifyBump(from: string, to: string): VersionBump {
    const a = parseVersion(from);
    const b = parseVersion(to);
    if (!a || !b) return "invalid";
    const cmp = compareVersions(from, to);
    if (cmp === 0) return "none";
    if (cmp > 0) return "downgrade";
    if (b.major !== a.major) return "major";
    if (b.minor !== a.minor) return "minor";
    return "patch";
}

/**
 * What a user should be offered for a tutorial, given their progress.
 * - "new": never completed
 * - "up-to-date": completed this version (or only a patch changed)
 * - "whats-new": completed an older minor version → offer the changed steps
 * - "updated": completed an older major version → offer the full tutorial
 */
export type UpdateState = "new" | "up-to-date" | "whats-new" | "updated";

export function getUpdateState(tutorial: Tutorial, progress: TutorialProgress | null | undefined): UpdateState {
    const done = progress?.completedVersion;
    if (!done) return "new";
    const bump = classifyBump(done, tutorial.version);
    if (bump === "major") return "updated";
    if (bump === "minor" && getChangedSteps(tutorial, done).length > 0) return "whats-new";
    return "up-to-date";
}

/** Steps added or changed after `completedVersion` (by their `since`). */
export function getChangedSteps(tutorial: Tutorial, completedVersion: string): TutorialStep[] {
    return tutorial.steps.filter((s) => s.since && compareVersions(s.since, completedVersion) > 0);
}
