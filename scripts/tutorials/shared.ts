/**
 * Shared helpers for the tutorial scripts (Node only). Run via vite-node so the
 * `@/` alias resolves: `npm run tutorial:<command>`.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { TUTORIALS } from "@/lib/tutorials/registry";
import type { ChangeStatus, FileChange, ImpactInput, ImpactResult } from "@/lib/tutorials/impact";
import { collectSourceFacts, flattenMessages, scanTutorialCodeForApiCalls } from "@/lib/tutorials/validators/source-scan";
import { validateTutorials, hasErrors, type ValidationIssue } from "@/lib/tutorials/validators/static";

export const ROOT = path.resolve(__dirname, "../..");
export const TOURS_DIR = "lib/tutorials/tours";

export function arg(name: string): string | undefined {
    const argv = process.argv.slice(2);
    const i = argv.indexOf(`--${name}`);
    if (i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--")) return argv[i + 1];
    const eq = argv.find((a) => a.startsWith(`--${name}=`));
    return eq?.slice(name.length + 3);
}
export const flag = (name: string) => process.argv.slice(2).includes(`--${name}`);

export function git(args: string[], opts: { allowFail?: boolean } = {}): string {
    try {
        return execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    } catch (e) {
        if (opts.allowFail) return "";
        throw e;
    }
}

/**
 * Base for the comparison: --base, GitLab MR diff base, or origin/main.
 * Returns the merge-base so only this branch's changes are analysed.
 */
export function resolveRange(): { base: string; head: string | null; label: string } {
    const baseRef = arg("base") ?? process.env.CI_MERGE_REQUEST_DIFF_BASE_SHA ?? "origin/main";
    const head = arg("head") ?? null; // null = working tree (includes uncommitted + untracked)
    const mb = git(["merge-base", baseRef, head ?? "HEAD"]).trim();
    return { base: mb, head, label: `${baseRef} (${mb.slice(0, 8)}) → ${head ?? "working tree"}` };
}

/** Parses `git diff -U0 -M` output into FileChange[]. */
export function parseDiff(diff: string): FileChange[] {
    const files: FileChange[] = [];
    let cur: FileChange | null = null;
    for (const line of diff.split("\n")) {
        const header = line.match(/^diff --git a\/(.+) b\/(.+)$/);
        if (header) {
            cur = { path: header[2], status: "M", added: [], removed: [] };
            if (header[1] !== header[2]) {
                cur.oldPath = header[1];
                cur.status = "R";
            }
            files.push(cur);
            continue;
        }
        if (!cur) continue;
        if (line.startsWith("new file mode")) cur.status = "A";
        else if (line.startsWith("deleted file mode")) cur.status = "D";
        else if (line.startsWith("+++") || line.startsWith("---")) continue;
        else if (line.startsWith("+")) cur.added.push(line.slice(1));
        else if (line.startsWith("-")) cur.removed.push(line.slice(1));
    }
    return files;
}

export function collectChanges(base: string, head: string | null): FileChange[] {
    const range = head ? [base, head] : [base];
    const changes = parseDiff(git(["diff", "-U0", "--no-color", "-M", ...range]));
    if (!head) {
        // untracked files count as added
        for (const p of git(["ls-files", "--others", "--exclude-standard"]).split("\n").filter(Boolean)) {
            if (changes.some((c) => c.path === p)) continue;
            const full = path.join(ROOT, p);
            const text = fs.existsSync(full) && fs.statSync(full).size < 2_000_000 ? fs.readFileSync(full, "utf8") : "";
            changes.push({ path: p, status: "A" as ChangeStatus, added: text.split("\n"), removed: [] });
        }
    }
    return changes;
}

const ID_RE = /\bid:\s*["']([a-z0-9-]+)["']/;
const VERSION_RE = /\bversion:\s*["'](\d+\.\d+\.\d+)["']/;

/** tutorial id → { file, version } from definition sources (first `id:` / `version:` in each file). */
export function readDefinitions(read: (file: string) => string | null, files: string[]): Map<string, { file: string; version: string }> {
    const out = new Map<string, { file: string; version: string }>();
    for (const f of files) {
        const text = read(f);
        if (!text) continue;
        const id = text.match(ID_RE)?.[1];
        const version = text.match(VERSION_RE)?.[1];
        if (id && version) out.set(id, { file: f, version });
    }
    return out;
}

function listHeadTourFiles(): string[] {
    const out: string[] = [];
    const walk = (dir: string) => {
        const abs = path.join(ROOT, dir);
        if (!fs.existsSync(abs)) return;
        for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
            const rel = `${dir}/${e.name}`;
            if (e.isDirectory()) walk(rel);
            else if (/\.ts$/.test(e.name) && !/\.test\.ts$/.test(e.name)) out.push(rel);
        }
    };
    walk(TOURS_DIR);
    return out;
}

export function buildImpactInput(base: string, head: string | null): ImpactInput {
    const changes = collectChanges(base, head);
    const facts = collectSourceFacts(ROOT);

    const headDefs = readDefinitions((f) => {
        const p = path.join(ROOT, f);
        return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
    }, listHeadTourFiles());
    const baseFiles = git(["ls-tree", "-r", "--name-only", base, TOURS_DIR], { allowFail: true })
        .split("\n")
        .filter((f) => /\.ts$/.test(f) && !/\.test\.ts$/.test(f));
    const baseDefs = readDefinitions((f) => git(["show", `${base}:${f}`], { allowFail: true }) || null, baseFiles);

    const headMessages = facts.messages;
    let baseMessages = new Map<string, string>();
    try {
        baseMessages = flattenMessages(JSON.parse(git(["show", `${base}:messages/en.json`])).Tutorials ?? {});
    } catch {
        // base has no messages file / Tutorials namespace yet
    }
    const changedMessageKeys = new Set<string>();
    for (const k of new Set([...headMessages.keys(), ...baseMessages.keys()]))
        if (headMessages.get(k) !== baseMessages.get(k)) changedMessageKeys.add(k);

    return {
        changes,
        tutorials: TUTORIALS,
        definitionFiles: new Map([...headDefs].map(([id, d]) => [id, d.file])),
        baseVersions: new Map([...baseDefs].map(([id, d]) => [id, d.version])),
        changedMessageKeys,
        headTargets: facts.targets,
    };
}

export function writeOut(text: string) {
    const out = arg("out");
    if (out) {
        fs.mkdirSync(path.dirname(path.resolve(ROOT, out)), { recursive: true });
        fs.writeFileSync(path.resolve(ROOT, out), text);
        console.log(`Written: ${out}`);
    } else console.log(text);
}

// ── validation ───────────────────────────────────────────────────────────
export interface ValidateResult {
    issues: ValidationIssue[];
    apiViolations: string[];
    typeErrors: string[] | null;
    ok: boolean;
}

const TUTORIAL_FILES = /^(lib\/tutorials\/|components\/tutorials\/|scripts\/tutorials\/)/;

export function typeCheckTutorialFiles(): string[] {
    let out = "";
    try {
        execFileSync("node_modules/.bin/tsc", ["--noEmit", "-p", "tsconfig.json"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    } catch (e) {
        out = String((e as { stdout?: string }).stdout ?? "");
    }
    return out.split("\n").filter((l) => /error TS\d+/.test(l) && TUTORIAL_FILES.test(l));
}

export function runValidation(withTypes: boolean): ValidateResult {
    const issues = validateTutorials(TUTORIALS, collectSourceFacts(ROOT));
    const apiViolations = scanTutorialCodeForApiCalls(ROOT);
    const typeErrors = withTypes ? typeCheckTutorialFiles() : null;
    return { issues, apiViolations, typeErrors, ok: !hasErrors(issues) && apiViolations.length === 0 && !typeErrors?.length };
}

export function formatValidation(r: ValidateResult): string {
    const lines: string[] = [];
    const errors = r.issues.filter((i) => i.level === "error");
    const warnings = r.issues.filter((i) => i.level === "warning");
    lines.push(`Tutorials checked: ${TUTORIALS.length} · errors: ${errors.length} · warnings: ${warnings.length}`);
    for (const i of [...errors, ...warnings])
        lines.push(`  ${i.level === "error" ? "✗" : "!"} [${i.code}] ${i.tutorialId}${i.stepId ? `/${i.stepId}` : ""}: ${i.message}`);
    lines.push(`Safety (no API calls in tutorial code): ${r.apiViolations.length === 0 ? "passed" : "FAILED"}`);
    for (const v of r.apiViolations) lines.push(`  ✗ ${v}`);
    if (r.typeErrors === null) lines.push("Type check: not executed (pass --types)");
    else {
        lines.push(`Type check (tutorial files): ${r.typeErrors.length === 0 ? "passed" : "FAILED"}`);
        for (const e of r.typeErrors) lines.push(`  ✗ ${e}`);
    }
    lines.push(r.ok ? "Result: PASSED" : "Result: FAILED");
    return lines.join("\n");
}


// ── impact ───────────────────────────────────────────────────────────────
export function blockingFindings(r: ImpactResult): string[] {
    const out: string[] = [];
    for (const t of r.tutorials) {
        if (t.versionNotBumped) out.push(`${t.tutorialId}: definition changed but version is still ${t.versionAfter}.`);
        if (t.bump === "downgrade" || t.bump === "invalid") out.push(`${t.tutorialId}: version went ${t.versionBefore} → ${t.versionAfter}.`);
        if (t.state === "review-required" && t.reasons.some((x) => x.severity === "high"))
            out.push(`${t.tutorialId}: ${t.reasons.filter((x) => x.severity === "high").map((x) => x.detail).join(" ")}`);
    }
    for (const id of r.removedTutorials) out.push(`${id}: tutorial deleted — set status "deprecated" or "archived" instead.`);
    return out;
}

export function formatImpact(r: ImpactResult, label: string): string {
    const L: string[] = [`Range: ${label}`];
    const affected = r.tutorials.filter((t) => t.state !== "no-impact");
    if (!r.hasImpact) {
        L.push("Result: No Tutorial Impact detected by deterministic checks.");
        L.push("Evidence: no changed file is linked to a tutorial (definition, related files, routes, targets, permission codes, texts).");
    }
    for (const t of affected) {
        const v = t.versionBefore === null ? `new ${t.versionAfter}` : `${t.versionBefore} → ${t.versionAfter} (${t.bump})`;
        L.push(`\n■ ${t.tutorialId} — ${t.state} — version ${v}${t.versionNotBumped ? " ⚠ NOT BUMPED" : ""}`);
        for (const x of t.reasons) L.push(`   [${x.severity}] ${x.kind}: ${x.file} — ${x.detail}`);
    }
    const untouched = r.tutorials.filter((t) => t.state === "no-impact").map((t) => t.tutorialId);
    if (untouched.length) L.push(`\nNo impact: ${untouched.join(", ")}`);
    if (r.removedTutorials.length) L.push(`\nRemoved tutorials: ${r.removedTutorials.join(", ")}`);
    if (r.coverageGaps.length) {
        L.push("\nChanged UI with no tutorial linked (decide whether a tutorial / What's New is needed):");
        for (const g of r.coverageGaps) L.push(`   ${g.module}: ${g.files.length} file(s) — ${g.files.slice(0, 5).join(", ")}${g.files.length > 5 ? " …" : ""}`);
    }
    const blocking = blockingFindings(r);
    L.push(`\nBlocking findings: ${blocking.length === 0 ? "none" : ""}`);
    for (const b of blocking) L.push(`   ✗ ${b}`);
    return L.join("\n");
}

