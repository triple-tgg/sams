import { describe, expect, it } from "vitest";
import { MENU } from "@/lib/permission-codes";
import { classifyBump, compareVersions, getChangedSteps, getUpdateState, isValidVersion } from "./versioning";
import { applyProgressEvent, parseProgress, resumeStepIndex, emptyProgress } from "./progress";
import { availableTutorials, canSeeTutorial, parseFeatureFlags, visibleSteps } from "./access";
import { buildTutorialRun, resolveTargetId } from "./adapter";
import { isMutatingTarget, isValidTargetId, targetIdFromSelector, targetSelector } from "./targets";
import { isRoutePattern, matchesRoute, stripLocale } from "./paths";
import { TUTORIALS, getTutorial } from "./registry";
import type { Tutorial } from "./types";
import { permIndex } from "./test-helpers";

const FLIGHT_VIEW = { [MENU.FLIGHT_LIST]: ["canView"] } as const;
const ctx = (grants: Parameters<typeof permIndex>[0], flags = "") => ({ index: permIndex(grants), flags: parseFeatureFlags(flags) });
const translate = (k: string) => `T:${k}`;

const sample: Tutorial = {
    id: "sample",
    module: "flight",
    feature: "x",
    version: "1.2.0",
    type: "guided-tour",
    status: "active",
    entryRoute: "/flight/list",
    trigger: "manual",
    relatedSourceFiles: ["a.tsx"],
    steps: [
        { id: "a", target: "flight.list.header", since: "1.0.0" },
        { id: "b", target: "flight.list.search", since: "1.2.0" },
        {
            id: "c",
            target: "flight.list.actions",
            responsiveTargets: [{ below: 1024, target: "flight.list.actions-mobile" }],
            permissions: { allOf: [{ menuCodes: MENU.FLIGHT_LIST, action: "canCreate" }] },
        },
        { id: "d", target: "roster.page.header", route: "/roster/flight-roster" },
    ],
    lastUpdated: "2026-12-21",
};

describe("targets", () => {
    it("accepts module.feature.element and rejects others", () => {
        expect(isValidTargetId("flight.list.search")).toBe(true);
        expect(isValidTargetId("flight.create.aircraft-type")).toBe(true);
        expect(isValidTargetId("flight.search")).toBe(false);
        expect(isValidTargetId("Flight.List.Search")).toBe(false);
        expect(isValidTargetId(".btn-primary")).toBe(false);
    });
    it("round-trips selectors", () => {
        expect(targetSelector("flight.list.search")).toBe('[data-tour="flight.list.search"]');
        expect(targetIdFromSelector('[data-tour="flight.list.search"]')).toBe("flight.list.search");
    });
    it("flags data-changing targets", () => {
        expect(isMutatingTarget("thf.submission.submit-button")).toBe(true);
        expect(isMutatingTarget("flight.list.delete")).toBe(true);
        expect(isMutatingTarget("flight.list.search-button")).toBe(false);
        expect(isMutatingTarget("flight.list.add-button")).toBe(false);
    });
});

describe("versioning", () => {
    it("validates and compares semver", () => {
        expect(isValidVersion("1.0.0")).toBe(true);
        expect(isValidVersion("1.0")).toBe(false);
        expect(isValidVersion("01.0.0")).toBe(false);
        expect(compareVersions("1.10.0", "1.9.9")).toBe(1);
        expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
    });
    it("classifies bumps", () => {
        expect(classifyBump("1.0.0", "1.0.1")).toBe("patch");
        expect(classifyBump("1.0.0", "1.1.0")).toBe("minor");
        expect(classifyBump("1.4.2", "2.0.0")).toBe("major");
        expect(classifyBump("1.0.0", "1.0.0")).toBe("none");
        expect(classifyBump("2.0.0", "1.0.0")).toBe("downgrade");
    });
    it("offers only changed steps after a minor bump, the full tour after a major one", () => {
        const done = (v: string) => ({ ...emptyProgress("u", "sample", v), completedVersion: v, status: "completed" as const });
        expect(getUpdateState(sample, null)).toBe("new");
        expect(getUpdateState(sample, done("1.2.0"))).toBe("up-to-date");
        expect(getUpdateState(sample, done("1.1.0"))).toBe("whats-new");
        expect(getChangedSteps(sample, "1.1.0").map((s) => s.id)).toEqual(["b"]);
        expect(getUpdateState({ ...sample, version: "2.0.0" }, done("1.2.0"))).toBe("updated");
        // patch change: nothing to show
        expect(getUpdateState({ ...sample, version: "1.2.1" }, done("1.2.0"))).toBe("up-to-date");
    });
});

describe("progress", () => {
    const c = { userId: "7", tutorialId: "sample", version: "1.2.0", now: "2026-12-21T00:00:00.000Z" };
    it("tracks start → step → complete with timestamps", () => {
        let p = applyProgressEvent(undefined, { type: "start", stepId: "a" }, c);
        expect(p).toMatchObject({ status: "in-progress", currentStepId: "a", startedAt: c.now });
        p = applyProgressEvent(p, { type: "step", stepId: "b" }, c);
        expect(p.currentStepId).toBe("b");
        p = applyProgressEvent(p, { type: "complete" }, c);
        expect(p).toMatchObject({ status: "completed", completedVersion: "1.2.0", completedAt: c.now });
    });
    it("keeps the completed version when a newer version is skipped (history kept)", () => {
        const done = applyProgressEvent(undefined, { type: "complete" }, { ...c, version: "1.0.0" });
        const skipped = applyProgressEvent(done, { type: "skip", stepId: "b" }, { ...c, version: "2.0.0" });
        expect(skipped.status).toBe("skipped");
        expect(skipped.completedVersion).toBe("1.0.0");
        expect(skipped.tutorialVersion).toBe("2.0.0");
    });
    it("records dismiss", () => {
        expect(applyProgressEvent(undefined, { type: "dismiss" }, c)).toMatchObject({ status: "dismissed", dismissedAt: c.now });
    });
    it("resumes at the saved step only while in progress and if the step still exists", () => {
        const p = applyProgressEvent(undefined, { type: "step", stepId: "c" }, c);
        expect(resumeStepIndex(p, ["a", "b", "c"])).toBe(2);
        expect(resumeStepIndex(p, ["a", "b"])).toBe(0);
        expect(resumeStepIndex({ ...p, status: "completed" }, ["a", "b", "c"])).toBe(0);
    });
    it("ignores corrupt storage", () => {
        expect(parseProgress("not json", "7")).toEqual({});
        expect(parseProgress(JSON.stringify({ x: { status: "weird", tutorialVersion: "1.0.0" } }), "7")).toEqual({});
        const ok = parseProgress(JSON.stringify({ x: { status: "completed", tutorialVersion: "1.0.0", completedVersion: "1.0.0" } }), "7");
        expect(ok.x).toMatchObject({ userId: "7", tutorialId: "x", status: "completed" });
    });
});

describe("access (role / permission)", () => {
    it("hides a tutorial when the user cannot view its page", () => {
        expect(canSeeTutorial(ctx({}), sample)).toBe(false);
        expect(canSeeTutorial(ctx(FLIGHT_VIEW), sample)).toBe(true);
    });
    it("drops steps the user is not allowed to see (action and route)", () => {
        const ids = (g: Parameters<typeof permIndex>[0]) => visibleSteps(permIndex(g), sample).map((s) => s.id);
        expect(ids(FLIGHT_VIEW)).toEqual(["a", "b"]);
        expect(ids({ [MENU.FLIGHT_LIST]: ["canView", "canCreate"] })).toEqual(["a", "b", "c"]);
        expect(ids({ [MENU.FLIGHT_LIST]: ["canView"], [MENU.FLIGHT_ROSTER]: ["canView"] })).toEqual(["a", "b", "d"]);
    });
    it("honours status and feature flags", () => {
        expect(canSeeTutorial(ctx(FLIGHT_VIEW), { ...sample, status: "draft" })).toBe(false);
        expect(canSeeTutorial(ctx(FLIGHT_VIEW), { ...sample, featureFlags: ["beta"] })).toBe(false);
        expect(canSeeTutorial(ctx(FLIGHT_VIEW, "beta, other"), { ...sample, featureFlags: ["beta"] })).toBe(true);
    });
    it("shows app onboarding to everyone, flight tutorials only with Flight List › View", () => {
        const none = availableTutorials(ctx({}), TUTORIALS).map((t) => t.id);
        expect(none).toEqual(["app-getting-started", "whats-new-tutorials"]);
        const flight = availableTutorials(ctx(FLIGHT_VIEW), TUTORIALS).map((t) => t.id);
        expect(flight).toContain("flight-list-introduction");
        expect(flight).toContain("flight-list-search-practice");
    });
});

describe("adapter → nextstepjs", () => {
    const base = { locale: "en", currentPath: "/flight/list", translate };
    it("emits only fields nextstepjs Step supports", () => {
        const run = buildTutorialRun(sample, { ...base, index: permIndex({ [MENU.FLIGHT_LIST]: ["canView", "canCreate"], [MENU.FLIGHT_ROSTER]: ["canView"] }), viewportWidth: 1440 })!;
        const allowed = new Set([
            "icon", "title", "content", "selector", "side", "pointerPadding", "pointerRadius", "disableInteraction",
            "blockKeyboardControl", "cardOffset", "scrollOffset", "selectorRetryAttempts", "selectorRetryDelay",
            "nextRoute", "prevRoute", "viewportID",
        ]);
        for (const s of run.tour.steps) for (const k of Object.keys(s)) expect(allowed.has(k), k).toBe(true);
        expect(run.tour.tour).toBe("sample");
        expect(run.tour.steps[0]).toMatchObject({ title: "T:sample.steps.a.title", selector: '[data-tour="flight.list.header"]', disableInteraction: true });
    });
    it("adds locale-prefixed nextRoute / prevRoute for cross-page steps", () => {
        const run = buildTutorialRun(sample, { ...base, index: permIndex({ [MENU.FLIGHT_LIST]: ["canView", "canCreate"], [MENU.FLIGHT_ROSTER]: ["canView"] }), viewportWidth: 1440 })!;
        expect(run.tour.steps[2].nextRoute).toBe("/en/roster/flight-roster");
        expect(run.tour.steps[3].prevRoute).toBe("/en/flight/list");
        expect(run.tour.steps[1].nextRoute).toBeUndefined();
    });
    it("picks the responsive target for small screens", () => {
        expect(resolveTargetId(sample.steps[2], 1440)).toBe("flight.list.actions");
        expect(resolveTargetId(sample.steps[2], 800)).toBe("flight.list.actions-mobile");
    });
    it("builds a What's New run with only changed steps", () => {
        const run = buildTutorialRun(sample, { ...base, index: permIndex(FLIGHT_VIEW), viewportWidth: 1440, mode: "whats-new", completedVersion: "1.1.0" })!;
        expect(run.steps.map((s) => s.step.id)).toEqual(["b"]);
    });
    it("returns null when no step is left", () => {
        expect(buildTutorialRun(sample, { ...base, index: permIndex({}), viewportWidth: 1440 })).toBeNull();
    });
    it("runs launchAnywhere steps on the current page and navigates for routed steps", () => {
        const t = getTutorial("app-getting-started")!;
        const run = buildTutorialRun(t, { ...base, currentPath: "/hr/staff", index: permIndex(FLIGHT_VIEW), viewportWidth: 1440 })!;
        expect(run.steps.map((s) => s.route)).toEqual(["/hr/staff", "/hr/staff", "/hr/staff", "/hr/staff", "/flight/list"]);
        expect(run.tour.steps[3].nextRoute).toBe("/en/flight/list");
        // without Flight List access the last (cross-page) step is dropped
        const limited = buildTutorialRun(t, { ...base, currentPath: "/hr/staff", index: permIndex({}), viewportWidth: 1440 })!;
        expect(limited.steps.map((s) => s.step.id)).toEqual(["welcome", "navigation", "profile", "tutorials"]);
    });
    it("makes interactive steps clickable and blocks keyboard shortcuts while typing", () => {
        const t = getTutorial("flight-list-search-practice")!;
        const run = buildTutorialRun(t, { ...base, index: permIndex(FLIGHT_VIEW), viewportWidth: 1440 })!;
        expect(run.tour.steps[0]).toMatchObject({ disableInteraction: false, blockKeyboardControl: true });
        expect(run.tour.steps[2]).toMatchObject({ disableInteraction: true, blockKeyboardControl: false });
        // loading table: waits up to the step timeout
        expect(run.tour.steps[2].selectorRetryAttempts).toBe(50);
    });
});

describe("dynamic entry routes", () => {
    const session: Tutorial = {
        ...sample,
        id: "session",
        entryRoute: "/qa/training-scheduler/[id]",
        steps: [{ id: "a", target: "qa.session.header" }, { id: "b" }],
    };
    const base = { locale: "en", translate, index: permIndex({ [MENU.QA_TRAINING_SCHEDULER]: ["canView"] }), viewportWidth: 1440 };
    it("runs every step on the matching page the user is on, without navigating", () => {
        const run = buildTutorialRun(session, { ...base, currentPath: "/qa/training-scheduler/42" })!;
        expect(run.steps.map((s) => s.route)).toEqual(["/qa/training-scheduler/42", "/qa/training-scheduler/42"]);
        expect(run.tour.steps.some((s) => s.nextRoute || s.prevRoute)).toBe(false);
    });
    it("can't be built away from a matching page", () => {
        expect(buildTutorialRun(session, { ...base, currentPath: "/qa/training-scheduler" })).toBeNull();
        expect(buildTutorialRun(session, { ...base, currentPath: "/qa/training-scheduler/42/edit" })).toBeNull();
    });
});

describe("paths", () => {
    it("matches dynamic route segments", () => {
        expect(isRoutePattern("/qa/training-scheduler/[id]")).toBe(true);
        expect(isRoutePattern("/qa/training-scheduler")).toBe(false);
        expect(matchesRoute("/qa/training-scheduler/[id]", "/qa/training-scheduler/42")).toBe(true);
        expect(matchesRoute("/qa/training-scheduler/[id]", "/qa/training-scheduler")).toBe(false);
        expect(matchesRoute("/qa/training-scheduler/[id]", "/qa/training-scheduler/")).toBe(false);
        expect(matchesRoute("/qa/training-scheduler/[id]", "/qa/training-scheduler/42/x")).toBe(false);
        expect(matchesRoute("/flight/list", "/flight/list")).toBe(true);
        expect(matchesRoute("/flight/list", "/flight/list/1")).toBe(false);
    });
    it("strips the locale", () => {
        expect(stripLocale("/en/flight/list")).toBe("/flight/list");
        expect(stripLocale("/en/flight/list/")).toBe("/flight/list");
        expect(stripLocale("/en")).toBe("/");
        expect(stripLocale("/flight/list")).toBe("/flight/list");
    });
});
