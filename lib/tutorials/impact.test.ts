import { describe, expect, it } from "vitest";
import { analyzeImpact, moduleOfFile, type FileChange, type ImpactInput } from "./impact";
import { TUTORIALS } from "./registry";

const LIST = "app/[locale]/(protected)/flight/list/components/list-table.tsx";
const DEF = "lib/tutorials/tours/flight/flight-list-introduction.ts";

function input(changes: FileChange[], over: Partial<ImpactInput> = {}): ImpactInput {
    return {
        changes,
        tutorials: TUTORIALS,
        definitionFiles: new Map([["flight-list-introduction", DEF]]),
        baseVersions: new Map(TUTORIALS.map((t) => [t.id, t.version])),
        changedMessageKeys: new Set(),
        headTargets: new Map([
            ["flight.list.search", [LIST]],
            ["flight.list.header", [LIST]],
            ["flight.list.table", [LIST]],
        ]),
        ...over,
    };
}
const change = (path: string, added: string[] = [], removed: string[] = [], status: FileChange["status"] = "M"): FileChange => ({
    path,
    status,
    added,
    removed,
});
const of = (r: ReturnType<typeof analyzeImpact>, id: string) => r.tutorials.find((t) => t.tutorialId === id)!;

describe("impact detection", () => {
    it("reports no impact for unrelated changes", () => {
        const r = analyzeImpact(input([change("lib/utils/flightDatetime.ts")])); // not related to any tutorial
        expect(r.hasImpact).toBe(false);
        expect(r.tutorials.every((t) => t.state === "no-impact")).toBe(true);
    });

    it("requires review when a related page changes but the tutorial does not", () => {
        const r = analyzeImpact(input([change(LIST, ["<div>new</div>"])]));
        expect(of(r, "flight-list-introduction").state).toBe("review-required");
        expect(of(r, "flight-list-search-practice").state).toBe("review-required");
        expect(of(r, "flight-list-introduction").reasons[0].kind).toBe("source-changed");
    });

    it("flags a removed target as high severity", () => {
        const r = analyzeImpact(
            input([change(LIST, [], ['<div data-tour="flight.list.quick-range" className="x">'])], {
                headTargets: new Map(),
            }),
        );
        const reasons = of(r, "flight-list-introduction").reasons;
        expect(reasons).toEqual(expect.arrayContaining([expect.objectContaining({ kind: "target-removed", severity: "high" })]));
    });

    it("treats a target that was only moved as low severity", () => {
        const r = analyzeImpact(
            input([
                change(LIST, ['<span data-tour="flight.list.search">'], ['<div data-tour="flight.list.search">']),
            ]),
        );
        expect(of(r, "flight-list-introduction").reasons.map((x) => x.kind)).toContain("target-moved");
    });

    it("detects permission mapping changes for codes a tutorial uses", () => {
        const r = analyzeImpact(
            input([change("lib/route-permissions.ts", ['    { path: "/flight", menuCodes: MENU.FLIGHT_LIST, action: "canEdit" },'])]),
        );
        expect(of(r, "flight-list-introduction").reasons.map((x) => x.kind)).toContain("permission-changed");
    });

    it("marks an updated definition and catches a missing version bump", () => {
        const r = analyzeImpact(input([change(DEF, ["x"]), change(LIST, ["y"])]));
        const t = of(r, "flight-list-introduction");
        expect(t.state).toBe("updated");
        expect(t.bump).toBe("none");
        expect(t.versionNotBumped).toBe(true);
    });

    it("accepts a bumped version", () => {
        const r = analyzeImpact(input([change(DEF, ["x"])], { baseVersions: new Map([["flight-list-introduction", "0.9.0"]]) }));
        const t = of(r, "flight-list-introduction");
        expect(t.bump).toBe("major");
        expect(t.versionNotBumped).toBe(false);
    });

    it("flags a deleted page as high severity", () => {
        const r = analyzeImpact(input([change("app/[locale]/(protected)/flight/list/page.tsx", [], [], "D")]));
        expect(of(r, "flight-list-introduction").reasons[0]).toMatchObject({ kind: "route-removed", severity: "high" });
    });

    it("detects a parent provider of the route", () => {
        const r = analyzeImpact(input([change("app/[locale]/(protected)/flight/List.provider.tsx", ["x"])]));
        expect(of(r, "flight-list-introduction").reasons.map((x) => x.kind)).toContain("route-changed");
    });

    it("reports removed tutorials and uncovered module changes", () => {
        const r = analyzeImpact(
            input([change("app/[locale]/(protected)/production-planner/dashboard/page.tsx", ["x"])], {
                baseVersions: new Map([["old-tour", "1.0.0"]]),
            }),
        );
        expect(r.removedTutorials).toEqual(["old-tour"]);
        // A module with no tutorial yet (production-planner) — update when it gets one.
        expect(r.coverageGaps).toEqual([{ module: "production-planner", files: ["app/[locale]/(protected)/production-planner/dashboard/page.tsx"] }]);
        expect(r.hasImpact).toBe(true);
    });

    it("marks shared UI changes as check-recommended only", () => {
        const r = analyzeImpact(input([change("components/ui/button.tsx", ["x"])]));
        expect(of(r, "flight-list-introduction").state).toBe("check-recommended");
    });

    it("maps files to modules", () => {
        expect(moduleOfFile(LIST)).toBe("flight");
        expect(moduleOfFile("components/flight-timeline/X.tsx")).toBe("components/flight-timeline");
        expect(moduleOfFile("components/ui/button.tsx")).toBeNull();
    });
});
