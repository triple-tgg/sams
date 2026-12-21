/**
 * Node-only: reads the repository to build `SourceFacts` for the validator.
 * Never import this from client code (it uses `fs`).
 */
import fs from "node:fs";
import path from "node:path";
import type { SourceFacts } from "./static";

export const SCAN_DIRS = ["app", "components", "hooks", "providers"] as const;
const SOURCE_EXT = /\.(tsx|ts|jsx|js)$/;
const TARGET_ATTR = /data-tour=["']([^"']+)["']/g;
/** Conditional target: `data-tour={cond ? "id" : undefined}` (the element is a target only when cond holds). */
const CONDITIONAL_TARGET_ATTR = /data-tour=\{[^{}?]*\?\s*["']([^"']+)["']\s*:\s*(?:undefined|null)\s*\}/g;

/** Target ids written in one source file: literal and conditional `data-tour` attributes. */
export function extractTargetIds(text: string): string[] {
    const ids = [...text.matchAll(TARGET_ATTR), ...text.matchAll(CONDITIONAL_TARGET_ATTR)].map((m) => m[1]);
    return [...new Set(ids)];
}

function walk(dir: string, out: string[] = []): string[] {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, out);
        else if (SOURCE_EXT.test(entry.name)) out.push(full);
    }
    return out;
}

const toRel = (root: string, p: string) => path.relative(root, p).split(path.sep).join("/");

/**
 * target id → repo-relative files that render it (each file once). One file
 * may render a target in mutually exclusive branches (e.g. two sidebar
 * variants); the same id in two files is reported as a duplicate. At runtime
 * the card uses the first VISIBLE match and warns in dev when there are several.
 */
export function scanTargets(root: string): Map<string, string[]> {
    const map = new Map<string, string[]>();
    for (const dir of SCAN_DIRS) {
        for (const file of walk(path.join(root, dir))) {
            const text = fs.readFileSync(file, "utf8");
            const rel = toRel(root, file);
            for (const id of extractTargetIds(text)) {
                const list = map.get(id) ?? [];
                if (!list.includes(rel)) list.push(rel);
                map.set(id, list);
            }
        }
    }
    return map;
}

/** Repo-relative page file → locale-stripped route. */
export function pageFileToRoute(rel: string): string | null {
    const m = rel.match(/^app\/\[locale\]\/(.*)page\.tsx$/);
    if (!m) return null;
    const segs = m[1]
        .split("/")
        .filter(Boolean)
        .filter((s) => !/^\(.+\)$/.test(s)); // route groups
    if (segs.some((s) => s.startsWith("[..."))) return null; // catch-all (not-found)
    return "/" + segs.join("/");
}

export function scanRoutes(root: string): Set<string> {
    const routes = new Set<string>();
    for (const file of walk(path.join(root, "app"))) {
        const r = pageFileToRoute(toRel(root, file));
        if (r) routes.add(r === "/" ? "/" : r.replace(/\/$/, ""));
    }
    return routes;
}

/** Flattens messages/en.json › Tutorials into "a.b.c" → string. */
export function flattenMessages(obj: unknown, prefix = "", out = new Map<string, string>()): Map<string, string> {
    if (obj && typeof obj === "object") {
        for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
            const key = prefix ? `${prefix}.${k}` : k;
            if (typeof v === "string") out.set(key, v);
            else flattenMessages(v, key, out);
        }
    }
    return out;
}

export function loadTutorialMessages(root: string): Map<string, string> {
    const raw = JSON.parse(fs.readFileSync(path.join(root, "messages/en.json"), "utf8"));
    return flattenMessages(raw.Tutorials ?? {});
}

export function collectSourceFacts(root: string): SourceFacts {
    return {
        targets: scanTargets(root),
        routes: scanRoutes(root),
        messages: loadTutorialMessages(root),
        fileExists: (p) => fs.existsSync(path.join(root, p)),
    };
}

/**
 * Safety scan: tutorial code must never call the API (spec §12, §19 Safety).
 * Returns "file: reason" for every violation.
 */
export function scanTutorialCodeForApiCalls(root: string): string[] {
    const files = [...walk(path.join(root, "lib/tutorials")), ...walk(path.join(root, "components/tutorials"))].filter(
        (f) => !/\.test\.ts$/.test(f),
    );
    const bad: string[] = [];
    const rules: [RegExp, string][] = [
        [/from\s+["']@\/lib\/api\//, "imports lib/api"],
        [/from\s+["']axios["']/, "imports axios"],
        [/from\s+["']@\/lib\/axios\.config["']/, "imports the API client"],
        [/\bfetch\s*\(/, "calls the fetch API"],
        [/useMutation\s*\(/, "uses a mutation hook"],
    ];
    for (const f of files) {
        // Type-only imports carry no runtime code.
        const text = fs
            .readFileSync(f, "utf8")
            .split("\n")
            .filter((l) => !/^\s*import\s+type\s/.test(l))
            .join("\n");
        for (const [re, why] of rules) if (re.test(text)) bad.push(`${toRel(root, f)}: ${why}`);
    }
    return bad;
}
