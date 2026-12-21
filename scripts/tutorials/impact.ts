/**
 * tutorial:impact — which tutorials this change may affect, and why.
 *
 *   npm run tutorial:impact                       # merge-base(origin/main) → working tree
 *   npm run tutorial:impact -- --base main --head HEAD
 *   npm run tutorial:impact -- --strict           # exit 1 on blocking findings
 *   npm run tutorial:impact -- --json
 *
 * Blocking (with --strict): a definition changed without a version bump, a
 * tutorial deleted instead of deprecated, or a high-severity impact (removed
 * target / page / permission change) on a tutorial that was not updated.
 * "review-required" is not blocking on its own: the reviewer records either an
 * update or "No Tutorial Impact" with a reason (WORKFLOW.md).
 */
import { analyzeImpact } from "@/lib/tutorials/impact";
import { blockingFindings, buildImpactInput, flag, formatImpact, resolveRange, writeOut } from "./shared";

const range = resolveRange();
const result = analyzeImpact(buildImpactInput(range.base, range.head));
const blocking = blockingFindings(result);
writeOut(flag("json") ? JSON.stringify({ range, ...result, blocking }, null, 2) : formatImpact(result, range.label));
process.exit(flag("strict") && blocking.length ? 1 : 0);
