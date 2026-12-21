"use client";

import { createContext, useContext } from "react";
import type { Tutorial } from "@/lib/tutorials/types";
import type { TutorialRun } from "@/lib/tutorials/adapter";
import type { ProgressMap } from "@/lib/tutorials/progress";
import type { UpdateState } from "@/lib/tutorials/versioning";

export interface TutorialListItem {
    tutorial: Tutorial;
    updateState: UpdateState;
    /** Can resume from a saved step. */
    resumable: boolean;
    /** Belongs to the current page (entry route = current path). */
    onThisPage: boolean;
}

export interface TutorialManagerValue {
    /** Tutorials the user may see now (permission, flags and status checked). */
    items: TutorialListItem[];
    progress: ProgressMap;
    activeRun: TutorialRun | null;
    /** Start (or resume) a tutorial. "whats-new" shows only steps changed since the user's last completion. */
    start: (tutorialId: string, opts?: { mode?: "full" | "whats-new"; resume?: boolean }) => void;
    /** Close button: ends the tour and records it as dismissed. */
    dismiss: () => void;
    ready: boolean;
}

export const TutorialContext = createContext<TutorialManagerValue | null>(null);

export function useTutorials(): TutorialManagerValue {
    const ctx = useContext(TutorialContext);
    if (!ctx) throw new Error("useTutorials must be used inside <TutorialProvider>");
    return ctx;
}

/** Same as useTutorials but returns null outside the provider (for optional UI). */
export function useOptionalTutorials(): TutorialManagerValue | null {
    return useContext(TutorialContext);
}
