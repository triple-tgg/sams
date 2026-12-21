"use client";

/**
 * Custom tutorial card for nextstepjs (`cardComponent`, CardComponentProps v2.3).
 * Built from the existing design system: Card, Button, Badge, Progress, Icon.
 */
import React, { useEffect, useId, useRef } from "react";
import type { CardComponentProps } from "nextstepjs";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { useOptionalTutorials } from "./tutorial-context";
import { useCompletion, useTargetStatus, useTrackTargetPosition } from "./use-step-target";

// The shared Button hides itself on :focus-visible (`focus-visible:hidden` in
// components/ui/button.tsx); keep the card usable from the keyboard.
const FOCUSABLE = "focus-visible:inline-flex focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";

export default function TutorialCard({ step, currentStep, totalSteps, nextStep, prevStep, skipTour, arrow }: CardComponentProps) {
    const t = useTranslations("Tutorials.ui");
    const manager = useOptionalTutorials();
    const meta = manager?.activeRun?.steps[currentStep];
    const { status, element } = useTargetStatus(meta);
    const completed = useCompletion(meta, element);
    useTrackTargetPosition(element);
    const interactive = !!meta?.step.requiredAction;
    const isLast = currentStep === totalSteps - 1;
    const missing = status === "missing";
    const canContinue = !missing && completed;
    const titleId = useId();
    const primaryRef = useRef<HTMLButtonElement>(null);

    // Focus management: move focus to the card's main button, except on
    // interactive steps where the user is about to type or click on the page.
    useEffect(() => {
        if (!interactive) primaryRef.current?.focus({ preventScroll: true });
    }, [currentStep, interactive]);

    // Interactive step with autoAdvance: continue once the action is done.
    // nextstepjs passes a new `nextStep` on every render, so keep it in a ref —
    // depending on it would cancel the timer before it fires.
    const nextRef = useRef(nextStep);
    nextRef.current = nextStep;
    const advanced = useRef<number | null>(null);
    const completedRef = useRef(completed);
    completedRef.current = completed;
    // Back to a step that already advanced once: auto-advance again only if the
    // step is not done when the user arrives (they must repeat the action, e.g.
    // re-open a menu that closed). A step that is still done waits for Next,
    // so Back does not bounce straight forward.
    useEffect(() => {
        if (!interactive) return;
        const id = window.setTimeout(() => {
            if (advanced.current === currentStep && !completedRef.current) advanced.current = null;
        }, 500);
        return () => window.clearTimeout(id);
    }, [interactive, currentStep]);
    useEffect(() => {
        if (!interactive || !completed || !meta?.step.requiredAction?.autoAdvance || advanced.current === currentStep) return;
        const id = window.setTimeout(() => {
            advanced.current = currentStep;
            nextRef.current();
        }, 300);
        return () => window.clearTimeout(id);
    }, [interactive, completed, meta, currentStep]);

    const close = () => (manager ? manager.dismiss() : skipTour?.());
    const allowSkipStep = missing && !isLast && meta?.step.onMissingTarget !== "end-tour";

    return (
        <Card
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            className="relative w-[min(22rem,calc(100vw-2rem))] border border-default-200 p-4 shadow-xl dark:border-default-300"
            onKeyDown={(e) => {
                if (e.key === "Escape" && interactive) close(); // arrows/Escape are blocked by NextStep on interactive steps
            }}
        >
            <div className="mb-2 flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-xs font-medium text-default-500">
                        {t("stepCounter", { current: currentStep + 1, total: totalSteps })}
                    </p>
                    <h2 id={titleId} className="mt-0.5 text-base font-semibold text-default-900">
                        {step.title}
                    </h2>
                </div>
                <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    color="default"
                    className={cn("h-7 w-7 shrink-0", FOCUSABLE)}
                    aria-label={t("close")}
                    onClick={close}
                >
                    <Icon icon="heroicons:x-mark" className="h-4 w-4" />
                </Button>
            </div>

            <Progress value={((currentStep + 1) / totalSteps) * 100} size="sm" className="mb-3 h-1.5" aria-hidden="true" />

            <div className="text-sm leading-relaxed text-default-700">{step.content}</div>

            <div aria-live="polite" className="mt-2 min-h-0 text-xs">
                {status === "waiting" && <p className="text-default-500">{t("waitingForTarget")}</p>}
                {missing && <p className="text-warning">{t("targetMissing")}</p>}
                {!missing && interactive && (
                    <p className={completed ? "text-success" : "text-info"}>
                        {completed ? t("actionDone") : t("actionRequired")}
                    </p>
                )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    color="default"
                    className={cn("px-2 md:px-2", FOCUSABLE)}
                    onClick={() => skipTour?.()}
                >
                    {t("skip")}
                </Button>
                <div className="flex items-center gap-2">
                    {currentStep > 0 && (
                        <Button type="button" size="sm" variant="outline" color="default" className={FOCUSABLE} onClick={prevStep}>
                            {t("previous")}
                        </Button>
                    )}
                    {allowSkipStep ? (
                        <Button ref={primaryRef} type="button" size="sm" color="primary" className={FOCUSABLE} onClick={nextStep}>
                            {t("skipStep")}
                        </Button>
                    ) : missing ? (
                        <Button ref={primaryRef} type="button" size="sm" color="primary" className={FOCUSABLE} onClick={close}>
                            {t("close")}
                        </Button>
                    ) : (
                        <Button
                            ref={primaryRef}
                            type="button"
                            size="sm"
                            color="primary"
                            className={FOCUSABLE}
                            disabled={!canContinue}
                            onClick={nextStep}
                        >
                            {isLast ? t("finish") : t("next")}
                        </Button>
                    )}
                </div>
            </div>
            {arrow}
        </Card>
    );
}
