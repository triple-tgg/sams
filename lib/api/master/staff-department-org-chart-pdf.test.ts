import { describe, expect, it } from "vitest";
import type { OrgChartNode, OrgChartRow } from "./staff-department-org-chart";
import {
  createOrgChartPdf,
  layoutOrgChart,
  needsBrowserFont,
  orgChartFileName,
  wrapText,
  type ChartBox,
  type MeasureText,
} from "./staff-department-org-chart-pdf";

const measure: MeasureText = (text, size) => text.length * size * 0.5;

const row = (id: number, position: string): OrgChartRow =>
  ({ item: { id, positionId: `POS-${id}` }, position, level: "Manager", department: "Maintenance" }) as OrgChartRow;

const node = (key: string, children: OrgChartNode[] = [], rows: OrgChartRow[] = []): OrgChartNode => ({
  key,
  title: key,
  subtitle: "",
  rows,
  children,
});

const tree = () => [
  node("root", [
    node("u1", [node("d1", [], [row(1, "Chief"), row(2, "")]), node("d2", [node("d3")])]),
    node("u2", [node("d4", [], [row(3, "Clerk")])]),
  ]),
  node("other"),
];

const overlap = (a: ChartBox, b: ChartBox) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("layoutOrgChart", () => {
  it.each([
    ["closed", new Set<string>()],
    ["open", new Set(["d1", "d4"])],
  ])("places every box once, inside the page and without overlap (%s)", (_, expanded) => {
    const chart = layoutOrgChart(tree(), { view: "company", expanded, measure });
    expect(chart.boxes.map((b) => b.key).sort()).toEqual(["d1", "d2", "d3", "d4", "other", "root", "u1", "u2"]);
    chart.boxes.forEach((a, i) => {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x + a.w).toBeLessThanOrEqual(chart.width);
      expect(a.y + a.h).toBeLessThanOrEqual(chart.height);
      chart.boxes.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false));
    });
  });

  it("lists positions only in open boxes", () => {
    const texts = (expanded: Set<string>, view: "company" | "amo145" = "company") =>
      layoutOrgChart(tree(), { view, expanded, measure }).texts.map((t) => t.text);
    expect(texts(new Set())).not.toContain("Chief");
    const open = texts(new Set(["d1"]));
    expect(open).toEqual(expect.arrayContaining(["Chief", "POS-1 · Manager", "Position not set"]));
    expect(open).not.toContain("Clerk");
    expect(texts(new Set(["d1"]), "amo145")).toContain("POS-1 · Maintenance");
  });
});

describe("wrapText", () => {
  it("breaks between words, and inside a text without spaces", () => {
    expect(wrapText("Station Engineering Manager", 100, 10, false, measure)).toEqual(["Station Engineering", "Manager"]);
    const thai = "ผู้จัดการฝ่ายซ่อมบำรุงอากาศยาน";
    const lines = wrapText(thai, 60, 10, false, measure);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join("")).toBe(thai);
    expect(wrapText("", 100, 10, false, measure)).toEqual([]);
  });
});

describe("PDF output", () => {
  it("sends only text the PDF fonts cannot draw to the browser font", () => {
    expect(needsBrowserFont("Station Engineering Manager – Center · POS-006")).toBe(false);
    expect(needsBrowserFont("ฝ่าย QA")).toBe(true);
  });

  it("makes one page that is at least A4 landscape and grows with the chart", async () => {
    const small = await createOrgChartPdf({ roots: [node("root")], view: "company", expanded: new Set() });
    expect(small.getNumberOfPages()).toBe(1);
    expect(small.internal.pageSize.getWidth()).toBeCloseTo(842, 0);

    const wide = node("root", Array.from({ length: 6 }, (_, i) => node(`u${i}`)));
    const big = await createOrgChartPdf({ roots: [wide], view: "amo145", expanded: new Set() });
    expect(big.getNumberOfPages()).toBe(1);
    expect(big.internal.pageSize.getWidth()).toBeCloseTo(6 * 284 + 64, 0);
  });

  it("names the file by view and local date", () => {
    expect(orgChartFileName("amo145", new Date(2026, 0, 5))).toBe("Organization_Chart_AMO145_2026-01-05.pdf");
  });
});
