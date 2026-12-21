"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { ResolvedStep } from "@/lib/tutorials/adapter";
import { targetSelector } from "@/lib/tutorials/targets";
import { stripLocale } from "@/lib/tutorials/paths";

const POLL_MS = 200;

export function isElementVisible(el: Element | null): el is HTMLElement {
    if (!el || !(el instanceof HTMLElement)) return false;
    if (el.getClientRects().length === 0) return false;
    const style = window.getComputedStyle(el);
    return style.visibility !== "hidden" && style.display !== "none";
}

/** First visible element for a selector (targets can render twice for responsive layouts). */
export function findVisible(selector: string): HTMLElement | null {
    const all = Array.from(document.querySelectorAll(selector));
    if (all.length > 1 && process.env.NODE_ENV !== "production") {
        console.warn(`[tutorials] ${selector} matches ${all.length} elements; using the first visible one.`);
    }
    return (all.find((el) => isElementVisible(el)) as HTMLElement | undefined) ?? null;
}

export type TargetStatus = "none" | "waiting" | "found" | "missing";

/**
 * Waits (with timeout) for the step's target to be present and visible —
 * covers async rendering, loading states, dialogs and tabs that open later.
 * Keeps watching after a timeout, so a late target still recovers.
 */
export function useTargetStatus(meta: ResolvedStep | undefined): { status: TargetStatus; element: HTMLElement | null } {
    const [state, setState] = useState<{ status: TargetStatus; element: HTMLElement | null }>({ status: "none", element: null });

    useEffect(() => {
        if (!meta?.selector) {
            setState({ status: "none", element: null });
            return;
        }
        const selector = meta.selector;
        const startedAt = Date.now();
        setState({ status: "waiting", element: null });
        const tick = () => {
            const el = findVisible(selector);
            if (el) setState((s) => (s.element === el && s.status === "found" ? s : { status: "found", element: el }));
            else if (Date.now() - startedAt >= meta.timeoutMs)
                setState((s) => (s.status === "missing" ? s : { status: "missing", element: null }));
            else setState((s) => (s.status === "waiting" ? s : { status: "waiting", element: null }));
        };
        tick();
        const id = window.setInterval(tick, POLL_MS);
        return () => window.clearInterval(id);
    }, [meta]);

    return state;
}

/**
 * nextstepjs re-measures the spotlight on window resize or when the target's
 * own size changes, but not when the target MOVES (content above it loads
 * later, e.g. KPI cards after a cross-page step). Watch the position and ask
 * NextStep to re-measure with a resize event only when it actually moved.
 */
export function useTrackTargetPosition(element: HTMLElement | null): void {
    useEffect(() => {
        if (!element) return;
        let last = element.getBoundingClientRect();
        const id = window.setInterval(() => {
            const r = element.getBoundingClientRect();
            if (Math.abs(r.top - last.top) > 1 || Math.abs(r.left - last.left) > 1 || Math.abs(r.height - last.height) > 1) {
                last = r;
                window.dispatchEvent(new Event("resize"));
            }
        }, POLL_MS);
        return () => window.clearInterval(id);
    }, [element]);
}

/**
 * Completion condition of an interactive step (spec §12). Returns true when the
 * step has no condition. Only observes the page — it never acts on it.
 */
export function useCompletion(meta: ResolvedStep | undefined, target: HTMLElement | null): boolean {
    const completion = meta?.step.requiredAction?.completion;
    const pathname = usePathname();
    const [done, setDone] = useState(!completion);

    useEffect(() => {
        setDone(!completion);
    }, [meta, completion]);

    useEffect(() => {
        if (!completion) return;
        if (completion.type === "route") {
            setDone(stripLocale(pathname) === completion.path);
            return;
        }
        const el = completion.type !== "element-visible" && completion.target
            ? findVisible(targetSelector(completion.target))
            : target;

        if (completion.type === "click") {
            if (!el) return;
            const onClick = () => setDone(true);
            el.addEventListener("click", onClick, { capture: true });
            return () => el.removeEventListener("click", onClick, { capture: true });
        }

        if (completion.type === "input-value") {
            if (!el) return;
            const input = (el.matches("input,textarea") ? el : el.querySelector("input,textarea")) as HTMLInputElement | null;
            if (!input) return;
            const re = completion.pattern ? new RegExp(completion.pattern) : /\S/;
            const check = () => setDone(re.test(input.value));
            check();
            input.addEventListener("input", check);
            return () => input.removeEventListener("input", check);
        }

        if (completion.type === "element-visible") {
            const sel = targetSelector(completion.target);
            const id = window.setInterval(() => setDone(!!findVisible(sel)), POLL_MS);
            return () => window.clearInterval(id);
        }
    }, [completion, target, pathname]);

    return done;
}
