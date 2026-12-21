/**
 * Stable tutorial targets (spec §9).
 *
 * In the UI a target is a plain attribute, written literally so it can be
 * found with grep and checked by the validator:
 *
 *     <Button data-tour="flight.list.add-button">Add Flight</Button>
 *
 * Naming: `[module].[feature].[element]`, lower-case kebab segments, at least
 * three segments. Never target generated classes, nth-child, button text or
 * DOM position.
 */

export const TARGET_ATTRIBUTE = "data-tour";

/** `module.feature.element` (3+ segments, each lower-case kebab-case). */
export const TARGET_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*){2,}$/;

export function isValidTargetId(id: string): boolean {
    return TARGET_ID_PATTERN.test(id);
}

/** CSS selector for a target id: `[data-tour="flight.list.search"]`. */
export function targetSelector(id: string): string {
    return `[${TARGET_ATTRIBUTE}="${id}"]`;
}

/** Reads the target id back from a selector built by `targetSelector`. */
export function targetIdFromSelector(selector: string | undefined): string | null {
    if (!selector) return null;
    const m = selector.match(/^\[data-tour="([^"]+)"\]$/);
    return m ? m[1] : null;
}

/**
 * Target ids whose last segment names an action that changes data. A tutorial
 * step may highlight these but may never require the user to trigger them.
 */
export const MUTATING_TARGET_WORDS = [
    "submit",
    "save",
    "delete",
    "remove",
    "approve",
    "reject",
    "lock",
    "unlock",
    "confirm",
    "import",
    "upload",
    "send",
    "cancel-flight",
    "revise",
] as const;

export function isMutatingTarget(id: string): boolean {
    const last = id.split(".").pop() ?? "";
    return MUTATING_TARGET_WORDS.some((w) => last === w || last.startsWith(`${w}-`) || last.endsWith(`-${w}`));
}
