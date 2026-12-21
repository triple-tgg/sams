/**
 * tutorial:report — Tutorial Change Report skeleton (spec §22) with every
 * deterministic section filled in from the diff, validation and (optionally)
 * vitest JSON results. Sections that need judgement are marked
 * "TO COMPLETE" for the agent / developer — the script never invents them.
 *
 *   npm run tutorial:report -- --out reports/tutorial-change-report.md
 *   npm run tutorial:report -- --mode UPDATE --tests reports/tutorial-tests.json --types
 */
import fs from "node:fs";
import path from "node:path";
import { analyzeImpact } from "@/lib/tutorials/impact";
import { ROOT, arg, blockingFindings, buildImpactInput, flag, formatImpact, formatValidation, resolveRange, runValidation, writeOut } from "./shared";

const TODO = "_TO COMPLETE — reviewer / Product Tour Agent (semantic review)._";
const range = resolveRange();
const input = buildImpactInput(range.base, range.head);
const impact = analyzeImpact(input);
const validation = runValidation(flag("types"));
const blocking = blockingFindings(impact);

type VitestJson = { numPassedTests: number; numFailedTests: number; numPendingTests: number; numTodoTests: number; success: boolean };
let tests = "Not Executed (pass `--tests <vitest json>` produced by `npm run tutorial:test -- --reporter=json --outputFile=<file>`).";
const testsFile = arg("tests");
if (testsFile && fs.existsSync(path.resolve(ROOT, testsFile))) {
    const j = JSON.parse(fs.readFileSync(path.resolve(ROOT, testsFile), "utf8")) as VitestJson;
    tests = `Passed: ${j.numPassedTests} · Failed: ${j.numFailedTests} · Skipped: ${j.numPendingTests + j.numTodoTests} · Not Executed: browser / E2E (no E2E framework in the repo)`;
}

const affected = impact.tutorials.filter((t) => t.state !== "no-impact");
const created = impact.tutorials.filter((t) => t.bump === "new");
const updated = impact.tutorials.filter((t) => t.state === "updated" && t.bump !== "new");
const deprecated = input.tutorials.filter((t) => t.status === "deprecated" || t.status === "archived");
const filesCreated = input.changes.filter((c) => c.status === "A").map((c) => c.path);
const filesModified = input.changes.filter((c) => c.status !== "A").map((c) => `${c.path}${c.status === "D" ? " (deleted)" : c.status === "R" ? ` (renamed from ${c.oldPath})` : ""}`);
const modules = [...new Set([...affected.map((t) => input.tutorials.find((x) => x.id === t.tutorialId)!.module), ...impact.coverageGaps.map((g) => g.module)])];
const list = (xs: string[]) => (xs.length ? xs.map((x) => `- ${x}`).join("\n") : "- None");

const md = `# Tutorial Change Report

## Executive Summary
${impact.hasImpact ? `${affected.length} tutorial(s) affected; ${blocking.length} blocking finding(s); validation ${validation.ok ? "passed" : "FAILED"}.` : "**No Tutorial Impact** detected by deterministic checks (evidence below)."}
${TODO}

## Working Mode
${arg("mode") ?? "UPDATE"}

## Changed Features
${TODO}

## Affected Modules
${list(modules)}

## Affected Tutorials
${list(affected.map((t) => `${t.tutorialId} — ${t.state}`))}

## Tutorial Impact Analysis
\`\`\`
${formatImpact(impact, range.label)}
\`\`\`
${TODO}

## Created Tutorials
${list(created.map((t) => `${t.tutorialId} v${t.versionAfter}`))}

## Updated Tutorials
${list(updated.map((t) => `${t.tutorialId} ${t.versionBefore} → ${t.versionAfter}`))}

## Deprecated Tutorials
${list(deprecated.map((t) => `${t.id} (${t.status})`))}

## Files Created
${list(filesCreated)}

## Files Modified
${list(filesModified)}

## Version Changes
${list(impact.tutorials.filter((t) => t.bump !== "none").map((t) => `${t.tutorialId}: ${t.versionBefore ?? "—"} → ${t.versionAfter} (${t.bump})`))}

## Validation Results
\`\`\`
${formatValidation(validation)}
\`\`\`

## Automated Test Results
${tests}

## Risks & Limitations
- Impact detection is file/target/permission based; it cannot prove tutorial text still matches behaviour.
${TODO}

## Blockers
${list(blocking)}

## Pending Approval
${TODO}

## Recommended Next Actions
${TODO}
`;

writeOut(md);
process.exit(validation.ok && blocking.length === 0 ? 0 : 1);
