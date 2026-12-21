"use client";

/**
 * Global Tutorial Provider + Tutorial Manager (spec §7).
 *
 *   NextStepProvider          ← nextstepjs state (current tour / step)
 *     TutorialManager         ← registry, permissions, progress, versioning, recovery
 *       NextStep              ← nextstepjs engine, custom card, Next.js navigation adapter
 *         app
 *
 * The manager builds a NextStep tour only when a tutorial starts, from the
 * steps the user may see at that moment (see lib/tutorials/adapter.ts).
 * Tutorials never call the API — they only highlight and observe.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NextStep, NextStepProvider, useNextStep } from "nextstepjs";
import { useNextAdapter } from "nextstepjs/adapters/next";
import { useReducedMotion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import type { RootState } from "@/store/rootReducer";
import { usePermissionIndex } from "@/hooks/use-menu-permission";
import { TUTORIALS, getTutorial } from "@/lib/tutorials/registry";
import { availableTutorials, parseFeatureFlags, visibleSteps } from "@/lib/tutorials/access";
import { buildTutorialRun, type TutorialRun } from "@/lib/tutorials/adapter";
import {
    applyProgressEvent,
    createLocalProgressStore,
    resumeStepIndex,
    type ProgressEvent,
    type ProgressMap,
} from "@/lib/tutorials/progress";
import { getUpdateState } from "@/lib/tutorials/versioning";
import { isRoutePattern, matchesRoute, stripLocale } from "@/lib/tutorials/paths";
import { DEFAULT_ROUTE_TIMEOUT_MS } from "@/lib/tutorials/types";
import { TutorialContext, type TutorialListItem, type TutorialManagerValue } from "./tutorial-context";
import TutorialCard from "./tutorial-card";

const FLAGS = parseFeatureFlags(process.env.NEXT_PUBLIC_TUTORIAL_FLAGS);
const AUTO_START = process.env.NEXT_PUBLIC_TUTORIAL_AUTO_START === "true";

export default function TutorialProvider({ children }: { children: React.ReactNode }) {
    return (
        <NextStepProvider>
            <TutorialManager>{children}</TutorialManager>
        </NextStepProvider>
    );
}

function TutorialManager({ children }: { children: React.ReactNode }) {
    const t = useTranslations("Tutorials");
    const locale = useLocale();
    const pathname = usePathname();
    const router = useRouter();
    const currentPath = stripLocale(pathname);
    const reduceMotion = useReducedMotion();
    const { startNextStep, closeNextStep, setCurrentStep, currentStep, isNextStepVisible } = useNextStep();

    const index = usePermissionIndex();
    const permLoaded = useSelector((s: RootState) => s.permission.isLoaded);
    const user = useSelector((s: RootState) => s.auth.users);
    const userId = user?.id != null ? String(user.id) : user?.username ?? null;

    const store = useMemo(() => createLocalProgressStore(), []);
    const [progress, setProgress] = useState<ProgressMap>({});
    useEffect(() => {
        setProgress(userId ? store.load(userId) : {});
    }, [userId, store]);

    const [run, setRun] = useState<TutorialRun | null>(null);
    /** Waiting to start: the first step's route must be open first. */
    const [pending, setPending] = useState<{ startIndex: number } | null>(null);
    const runRef = useRef(run);
    runRef.current = run;
    const stepRef = useRef(currentStep);
    stepRef.current = currentStep;

    const record = useCallback(
        (tutorialId: string, event: ProgressEvent) => {
            if (!userId) return;
            const tutorial = getTutorial(tutorialId);
            if (!tutorial) return;
            setProgress((prev) => {
                const next = {
                    ...prev,
                    [tutorialId]: applyProgressEvent(prev[tutorialId], event, {
                        userId,
                        tutorialId,
                        version: tutorial.version,
                        now: new Date().toISOString(),
                    }),
                };
                store.save(userId, next);
                return next;
            });
        },
        [userId, store],
    );

    // ── list for the launcher ────────────────────────────────────────────
    const items = useMemo<TutorialListItem[]>(() => {
        if (!permLoaded) return [];
        return (
            availableTutorials({ index, flags: FLAGS }, TUTORIALS)
                // A tour on a dynamic route (e.g. a session detail page) can't be opened
                // from elsewhere: list it only while the user is on a matching page.
                .filter((tutorial) => !isRoutePattern(tutorial.entryRoute) || matchesRoute(tutorial.entryRoute, currentPath))
                .map((tutorial) => {
                    const p = progress[tutorial.id];
                    return {
                        tutorial,
                        updateState: getUpdateState(tutorial, p),
                        resumable: p?.status === "in-progress" && !!p.currentStepId,
                        onThisPage: !tutorial.launchAnywhere && matchesRoute(tutorial.entryRoute, currentPath),
                    };
                })
        );
    }, [permLoaded, index, progress, currentPath]);

    // ── start ────────────────────────────────────────────────────────────
    const start = useCallback<TutorialManagerValue["start"]>(
        (tutorialId, opts) => {
            const tutorial = getTutorial(tutorialId);
            if (!tutorial || !items.some((i) => i.tutorial.id === tutorialId)) return;
            const built = buildTutorialRun(tutorial, {
                index,
                viewportWidth: window.innerWidth,
                locale,
                currentPath,
                translate: (key) => t(key as never),
                mode: opts?.mode,
                completedVersion: progress[tutorialId]?.completedVersion,
            });
            if (!built) return;
            const startIndex = opts?.resume ? resumeStepIndex(progress[tutorialId], built.steps.map((s) => s.step.id)) : 0;
            closeNextStep();
            setRun(built);
            setPending({ startIndex });
            const route = built.steps[startIndex].route;
            if (route !== currentPath) router.push(`/${locale}${route === "/" ? "" : route}`);
        },
        [items, index, locale, currentPath, t, progress, closeNextStep, router],
    );

    // Start once the run is in NextStep's `steps` and the first route is open.
    useEffect(() => {
        if (!run || !pending) return;
        if (run.steps[pending.startIndex].route !== currentPath) return;
        startNextStep(run.tutorialId);
        if (pending.startIndex > 0) setCurrentStep(pending.startIndex);
        record(run.tutorialId, { type: "start", stepId: run.steps[pending.startIndex]?.step.id ?? null });
        setPending(null);
    }, [run, pending, currentPath, startNextStep, setCurrentStep, record]);

    // Give up waiting for a route that never opens (e.g. access denied on the way).
    useEffect(() => {
        if (!pending) return;
        const id = window.setTimeout(() => {
            setPending(null);
            setRun(null);
            toast.error(t("ui.stoppedTitle"), { description: t("ui.stoppedRouteTimeout") });
        }, DEFAULT_ROUTE_TIMEOUT_MS);
        return () => window.clearTimeout(id);
    }, [pending, t]);

    const dismiss = useCallback(() => {
        const r = runRef.current;
        if (r) record(r.tutorialId, { type: "dismiss" });
        closeNextStep();
    }, [closeNextStep, record]);

    // ── cross-page recovery ───────────────────────────────────────────────
    // nextstepjs waits for the next page's target with no timeout; stop the
    // tour if the step does not appear in time instead of leaving the user stuck.
    const routeTimer = useRef<number | null>(null);
    const clearRouteTimer = () => {
        if (routeTimer.current) window.clearTimeout(routeTimer.current);
        routeTimer.current = null;
    };
    useEffect(() => clearRouteTimer, []);
    useEffect(() => {
        clearRouteTimer();
    }, [currentStep]);

    const onStepChange = useCallback(
        (nextIndex: number, tourName: string | null) => {
            const r = runRef.current;
            if (!r || tourName !== r.tutorialId) return;
            const meta = r.steps[nextIndex];
            if (!meta) return;
            record(r.tutorialId, { type: "step", stepId: meta.step.id });
            const prev = r.steps[stepRef.current];
            if (prev && prev.route !== meta.route) {
                clearRouteTimer();
                routeTimer.current = window.setTimeout(() => {
                    if (stepRef.current !== nextIndex) {
                        closeNextStep();
                        toast.error(t("ui.stoppedTitle"), { description: t("ui.stoppedRouteTimeout") });
                    }
                }, DEFAULT_ROUTE_TIMEOUT_MS + meta.timeoutMs);
            }
        },
        [record, closeNextStep, t],
    );

    // ── permission changed during the session ────────────────────────────
    useEffect(() => {
        const r = runRef.current;
        if (!r || !isNextStepVisible) return;
        const tutorial = getTutorial(r.tutorialId);
        if (!tutorial) return;
        const allowed = new Set(visibleSteps(index, tutorial).map((s) => s.id));
        if (r.steps.some((s) => !allowed.has(s.step.id))) {
            closeNextStep();
            toast.warning(t("ui.stoppedTitle"), { description: t("ui.stoppedPermission") });
        }
    }, [index, isNextStepVisible, closeNextStep, t]);

    // ── first-visit auto start (opt-in, off by default) ──────────────────
    const autoStarted = useRef(false);
    useEffect(() => {
        if (!AUTO_START || autoStarted.current || !permLoaded || !userId || isNextStepVisible || run) return;
        const candidate = items.find(
            (i) =>
                i.tutorial.trigger === "first-visit" &&
                !progress[i.tutorial.id] &&
                (i.tutorial.launchAnywhere || matchesRoute(i.tutorial.entryRoute, currentPath)),
        );
        if (!candidate) return;
        autoStarted.current = true;
        start(candidate.tutorial.id);
    }, [items, permLoaded, userId, isNextStepVisible, run, progress, currentPath, start]);

    const value = useMemo<TutorialManagerValue>(
        () => ({ items, progress, activeRun: run, start, dismiss, ready: permLoaded }),
        [items, progress, run, start, dismiss, permLoaded],
    );

    return (
        <TutorialContext.Provider value={value}>
            <NextStep
                steps={run ? [run.tour] : []}
                cardComponent={TutorialCard}
                navigationAdapter={useNextAdapter}
                onStepChange={onStepChange}
                onComplete={(tour) => {
                    const r = runRef.current;
                    if (r && tour === r.tutorialId) record(r.tutorialId, { type: "complete" });
                }}
                onSkip={(step, tour) => {
                    const r = runRef.current;
                    if (r && tour === r.tutorialId) record(r.tutorialId, { type: "skip", stepId: r.steps[step]?.step.id ?? null });
                }}
                shadowRgb="15, 23, 42"
                shadowOpacity="0.55"
                cardTransition={reduceMotion ? { duration: 0 } : { ease: "easeOut", duration: 0.25 }}
                scrollToTop={false}
                noInViewScroll={!!reduceMotion}
                disableConsoleLogs={process.env.NODE_ENV === "production"}
                overlayZIndex={60}
            >
                {children}
            </NextStep>
        </TutorialContext.Provider>
    );
}
