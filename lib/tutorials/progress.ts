/**
 * Tutorial progress (spec §14).
 *
 * Persistence for phase 1 is the browser's localStorage, per user id — the
 * same mechanism the app already uses for the signed-in user (`users` key).
 * No API or DB table exists for tutorial progress; a server-side store is a
 * proposal awaiting approval (see .agents/product-tour/ARCHITECTURE.md §Progress).
 *
 * Everything here is pure except `createLocalProgressStore`.
 */
import type { ProgressStatus, TutorialProgress } from "./types";
import { compareVersions } from "./versioning";

export const PROGRESS_STORAGE_PREFIX = "sams.tutorials.progress.v1";

export type ProgressMap = Record<string, TutorialProgress>;

export function storageKey(userId: string): string {
    return `${PROGRESS_STORAGE_PREFIX}:${userId}`;
}

export function emptyProgress(userId: string, tutorialId: string, version: string): TutorialProgress {
    return {
        userId,
        tutorialId,
        tutorialVersion: version,
        currentStepId: null,
        status: "not-started",
        startedAt: null,
        completedAt: null,
        lastAccessedAt: null,
        dismissedAt: null,
        completedVersion: null,
    };
}

const STATUSES: readonly ProgressStatus[] = ["not-started", "in-progress", "completed", "skipped", "dismissed"];

/** Parses stored JSON; drops anything malformed instead of throwing. */
export function parseProgress(raw: string | null, userId: string): ProgressMap {
    if (!raw) return {};
    let data: unknown;
    try {
        data = JSON.parse(raw);
    } catch {
        return {};
    }
    if (!data || typeof data !== "object") return {};
    const out: ProgressMap = {};
    for (const [id, value] of Object.entries(data as Record<string, unknown>)) {
        const v = value as Partial<TutorialProgress> | null;
        if (!v || typeof v !== "object") continue;
        if (typeof v.tutorialVersion !== "string" || !STATUSES.includes(v.status as ProgressStatus)) continue;
        out[id] = {
            ...emptyProgress(userId, id, v.tutorialVersion),
            ...v,
            userId,
            tutorialId: id,
        } as TutorialProgress;
    }
    return out;
}

export type ProgressEvent =
    | { type: "start"; stepId: string | null }
    | { type: "step"; stepId: string }
    | { type: "complete" }
    | { type: "skip"; stepId: string | null }
    | { type: "dismiss" };

/**
 * Applies an event. History is kept: `completedVersion` only moves forward,
 * and skipping / restarting a newer version never erases a past completion.
 */
export function applyProgressEvent(
    prev: TutorialProgress | undefined,
    event: ProgressEvent,
    ctx: { userId: string; tutorialId: string; version: string; now: string },
): TutorialProgress {
    const base = prev ?? emptyProgress(ctx.userId, ctx.tutorialId, ctx.version);
    const p: TutorialProgress = { ...base, tutorialVersion: ctx.version, lastAccessedAt: ctx.now };
    switch (event.type) {
        case "start":
            return { ...p, status: "in-progress", currentStepId: event.stepId, startedAt: ctx.now };
        case "step":
            return { ...p, status: "in-progress", currentStepId: event.stepId };
        case "complete": {
            const completedVersion =
                base.completedVersion && compareVersions(base.completedVersion, ctx.version) > 0
                    ? base.completedVersion
                    : ctx.version;
            return { ...p, status: "completed", currentStepId: null, completedAt: ctx.now, completedVersion };
        }
        case "skip":
            return { ...p, status: "skipped", currentStepId: event.stepId };
        case "dismiss":
            return { ...p, status: "dismissed", dismissedAt: ctx.now };
    }
}

/** Resume point: the stored step if it still exists, otherwise the start. */
export function resumeStepIndex(progress: TutorialProgress | undefined, stepIds: readonly string[]): number {
    if (!progress || progress.status !== "in-progress" || !progress.currentStepId) return 0;
    const i = stepIds.indexOf(progress.currentStepId);
    return i < 0 ? 0 : i;
}

export interface ProgressStore {
    load(userId: string): ProgressMap;
    save(userId: string, map: ProgressMap): void;
}

/** Browser store; a no-op on the server or when storage is blocked. */
export function createLocalProgressStore(): ProgressStore {
    const ls = (): Storage | null => {
        try {
            return typeof window === "undefined" ? null : window.localStorage;
        } catch {
            return null;
        }
    };
    return {
        load(userId) {
            return parseProgress(ls()?.getItem(storageKey(userId)) ?? null, userId);
        },
        save(userId, map) {
            try {
                ls()?.setItem(storageKey(userId), JSON.stringify(map));
            } catch {
                // Quota / private mode: progress is a convenience, never block the UI.
            }
        },
    };
}
