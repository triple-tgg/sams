/**
 * Static + safety validation of the REAL registry against the REAL source.
 * This is the CI gate (`npm run tutorial:test`): a removed data-tour target,
 * a deleted page, a missing text or an unsafe interactive step fails here.
 */
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MENU } from "@/lib/permission-codes";
import { TUTORIALS } from "./registry";
import { validateTutorials, type SourceFacts } from "./validators/static";
import { collectSourceFacts, extractTargetIds, pageFileToRoute, scanTutorialCodeForApiCalls } from "./validators/source-scan";
import type { Tutorial } from "./types";

const ROOT = path.resolve(__dirname, "../..");
const facts = collectSourceFacts(ROOT);

describe("registry (real source)", () => {
    const issues = validateTutorials(TUTORIALS, facts);

    it("has no validation errors", () => {
        const errors = issues.filter((i) => i.level === "error");
        expect(errors, JSON.stringify(errors, null, 2)).toEqual([]);
    });

    it("has no validation warnings", () => {
        const warnings = issues.filter((i) => i.level === "warning");
        expect(warnings, JSON.stringify(warnings, null, 2)).toEqual([]);
    });

    it("every target used by an active tutorial is rendered exactly in one file", () => {
        for (const t of TUTORIALS.filter((x) => x.status === "active"))
            for (const s of t.steps)
                for (const id of [s.target, ...(s.responsiveTargets ?? []).map((r) => r.target)].filter(Boolean) as string[])
                    expect(facts.targets.get(id)?.length, `${t.id}/${s.id}: ${id}`).toBe(1);
    });

    it("tutorial code never calls the API (no production data changes)", () => {
        expect(scanTutorialCodeForApiCalls(ROOT)).toEqual([]);
    });
});

describe("source scan", () => {
    it("maps page files to routes", () => {
        expect(pageFileToRoute("app/[locale]/(protected)/flight/list/page.tsx")).toBe("/flight/list");
        expect(pageFileToRoute("app/[locale]/(protected)/hr/staff/[id]/page.tsx")).toBe("/hr/staff/[id]");
        expect(pageFileToRoute("app/[locale]/[...not-found]/page.tsx")).toBeNull();
        expect(facts.routes.has("/flight/list")).toBe(true);
    });

    it("reads literal and conditional data-tour attributes", () => {
        const src = [
            `<div data-tour="flight.list.table">`,
            `<Button data-tour={canOpenThf ? "flight.list.row-actions" : undefined}>`,
            `<Button data-tour={a ? "x.y.z" : "p.q.r"}>`, // two ids: not a supported form
        ].join("\n");
        expect(extractTargetIds(src)).toEqual(["flight.list.table", "flight.list.row-actions"]);
    });
});

describe("validator rules", () => {
    const fakeFacts: SourceFacts = {
        targets: new Map([
            ["flight.list.search", ["a.tsx"]],
            ["flight.list.header", ["a.tsx", "b.tsx"]],
            ["thf.submission.submit-button", ["c.tsx"]],
        ]),
        routes: new Set(["/flight/list"]),
        messages: new Map([
            ["bad.title", "T"],
            ["bad.description", "D"],
            ["bad.steps.one.title", "x"],
            ["bad.steps.one.content", "x"],
        ]),
        fileExists: (p) => p === "a.tsx",
    };
    const bad: Tutorial = {
        id: "bad",
        module: "flight",
        feature: "x",
        version: "1.0",
        type: "interactive",
        status: "active",
        entryRoute: "/nope",
        trigger: "manual",
        relatedSourceFiles: ["a.tsx", "missing.tsx"],
        permissions: { allOf: [{ menuCodes: "NOT_A_CODE" }] },
        steps: [
            { id: "one", target: "flight.list.search" },
            { id: "one", target: "flight.list.gone" },
            { id: "Two", target: ".btn" },
            { id: "dup", target: "flight.list.header" },
            {
                id: "submit",
                target: "thf.submission.submit-button",
                requiredAction: { completion: { type: "click" }, safety: "read-only" },
            },
            {
                id: "sandbox",
                target: "flight.list.search",
                requiredAction: { completion: { type: "input-value", pattern: "(" }, safety: "sandbox" },
            },
        ],
        lastUpdated: "21/12/2026",
    };
    const codes = (level?: string) =>
        validateTutorials([bad, { ...bad }], fakeFacts)
            .filter((i) => !level || i.level === level)
            .map((i) => i.code);

    it("catches format, duplicate, reference and safety problems", () => {
        const c = codes("error");
        for (const expected of [
            "tutorial-id-duplicate",
            "version-format",
            "last-updated-format",
            "related-file-not-found",
            "route-not-found",
            "menu-code-unknown",
            "step-id-duplicate",
            "step-id-format",
            "target-format",
            "target-not-found",
            "message-missing",
            "unsafe-action",
            "completion-pattern",
        ])
            expect(c, expected).toContain(expected);
    });
    it("warns about duplicated targets and missing changelog", () => {
        expect(codes("warning")).toEqual(expect.arrayContaining(["target-duplicate", "changelog-missing"]));
    });
    it("downgrades missing targets to warnings for deprecated tutorials", () => {
        const issues = validateTutorials([{ ...bad, status: "deprecated" }], fakeFacts);
        expect(issues.find((i) => i.code === "target-not-found")?.level).toBe("warning");
    });
    it("knows real menu codes", () => {
        const ok = validateTutorials([{ ...bad, permissions: { allOf: [{ menuCodes: MENU.FLIGHT_LIST }] } }], fakeFacts);
        expect(ok.map((i) => i.code)).not.toContain("menu-code-unknown");
    });
});
