/**
 * tutorial:audit — whole-system audit: validation, status, coverage by module,
 * and data-tour targets that no tutorial uses (spec §20, §21 AUDIT).
 * Exit 1 when validation fails. `--out <file>` writes the report.
 */
import { TUTORIALS } from "@/lib/tutorials/registry";
import { ROUTE_PERMISSION_MAP } from "@/lib/route-permissions";
import { collectSourceFacts } from "@/lib/tutorials/validators/source-scan";
import { ROOT, formatValidation, runValidation, writeOut } from "./shared";

const facts = collectSourceFacts(ROOT);
const validation = runValidation(false);

const used = new Set<string>();
const coveredRoutes = new Set<string>();
for (const t of TUTORIALS) {
    if (!t.launchAnywhere) coveredRoutes.add(t.entryRoute);
    for (const s of t.steps) {
        if (s.route) coveredRoutes.add(s.route);
        if (s.target) used.add(s.target);
        for (const r of s.responsiveTargets ?? []) used.add(r.target);
    }
}

const pages = [...facts.routes].filter((r) => ROUTE_PERMISSION_MAP.some((e) => r === e.path || r.startsWith(e.path + "/")));
const byModule = new Map<string, { pages: string[]; covered: string[] }>();
for (const p of pages.sort()) {
    const mod = p.split("/")[1];
    const m = byModule.get(mod) ?? { pages: [], covered: [] };
    m.pages.push(p);
    if (coveredRoutes.has(p)) m.covered.push(p);
    byModule.set(mod, m);
}

const L: string[] = ["# Tutorial Audit", "", `Generated: ${new Date().toISOString()}`, "", "## Validation", "", "```", formatValidation(validation), "```", ""];
L.push("## Tutorials", "", "| Tutorial | Module | Type | Status | Version | Steps | Last updated |", "|---|---|---|---|---|---|---|");
for (const t of TUTORIALS) L.push(`| ${t.id} | ${t.module} | ${t.type} | ${t.status} | ${t.version} | ${t.steps.length} | ${t.lastUpdated} |`);
L.push("", "## Coverage by module (permission-mapped pages with a tutorial)", "", "| Module | Pages | Covered | Coverage |", "|---|---|---|---|");
let total = 0;
let covered = 0;
for (const [mod, m] of [...byModule].sort()) {
    total += m.pages.length;
    covered += m.covered.length;
    L.push(`| ${mod} | ${m.pages.length} | ${m.covered.join(", ") || "—"} | ${Math.round((m.covered.length / m.pages.length) * 100)}% |`);
}
L.push("", `Overall: ${covered}/${total} pages (${total ? Math.round((covered / total) * 100) : 0}%).`);
const orphans = [...facts.targets.keys()].filter((id) => !used.has(id)).sort();
L.push("", "## Targets not used by any tutorial", "", orphans.length ? orphans.map((o) => `- ${o} (${facts.targets.get(o)!.join(", ")})`).join("\n") : "None.");

writeOut(L.join("\n"));
process.exit(validation.ok ? 0 : 1);
