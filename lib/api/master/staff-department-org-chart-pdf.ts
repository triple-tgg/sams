import type { OrgChartNode } from "@/lib/api/master/staff-department-org-chart";

// ──────────────────────────────────────────────────────────────
// Organization Chart → PDF. The chart is laid out here the same way the dialog
// shows it, then drawn as vector shapes and text on one page that fits it, so
// it stays sharp at any zoom. Boxes are open or closed as on the screen.
// ──────────────────────────────────────────────────────────────

export type ChartView = "company" | "amo145";

/** Width of a text in points */
export type MeasureText = (text: string, size: number, bold: boolean) => number;

type Tone = "primary" | "soft" | "card";

export interface ChartBox {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  headH: number;
  tone: Tone;
  dashed: boolean;
}

export interface ChartText {
  text: string;
  /** Left edge, or right edge when `right` is set */
  x: number;
  /** Baseline */
  y: number;
  size: number;
  bold: boolean;
  color: "onPrimary" | "text" | "muted";
  right?: boolean;
}

/** x1, y1, x2, y2 */
export type ChartLine = [number, number, number, number];

export interface ChartLayout {
  width: number;
  height: number;
  boxes: ChartBox[];
  texts: ChartText[];
  connectors: ChartLine[];
  dividers: ChartLine[];
}

interface LayoutOptions {
  view: ChartView;
  expanded: ReadonlySet<string>;
  measure: MeasureText;
}

const BOX_W = 260;
const COLUMN_W = 284;
const ROOT_GAP = 24;
const STEM = 20; // root box → its children
const INDENT = 28; // each level below the first row of children
const ELBOW = 16;
const V_GAP = 12;
const PAD = 12;
const COUNT_W = 28;

const TITLE = { size: 11, line: 14 };
const SMALL = { size: 9, line: 12 };
const POSITION = { size: 9.5, line: 12.5 };

/** Break a text into lines that fit. A word wider than the line is split, as Thai has no spaces. */
export function wrapText(text: string, width: number, size: number, bold: boolean, measure: MeasureText): string[] {
  const fits = (t: string) => measure(t, size, bold) <= width;
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (fits(joined)) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    if (fits(word)) {
      line = word;
      continue;
    }
    for (const { segment } of new Intl.Segmenter("th", { granularity: "word" }).segment(word)) {
      if (line && !fits(line + segment)) {
        lines.push(line);
        line = "";
      }
      line += segment;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Place every box, text and line of the chart, with the top left corner at 0,0 */
export function layoutOrgChart(roots: OrgChartNode[], { view, expanded, measure }: LayoutOptions): ChartLayout {
  const out: ChartLayout = { width: 0, height: 0, boxes: [], texts: [], connectors: [], dividers: [] };

  /** Writes wrapped text downwards from `top` and returns where it ends */
  const write = (
    text: string,
    x: number,
    top: number,
    width: number,
    font: { size: number; line: number },
    bold: boolean,
    color: ChartText["color"]
  ) => {
    let y = top;
    for (const line of wrapText(text, width, font.size, bold, measure)) {
      out.texts.push({ text: line, x, y: y + font.size, size: font.size, bold, color });
      y += font.line;
    }
    return y;
  };

  /** Returns the bottom edge of the box */
  const placeBox = (node: OrgChartNode, x: number, y: number, w: number, depth: number): number => {
    const tone: Tone = depth === 0 ? "primary" : depth === 1 ? "soft" : "card";
    const main = tone === "primary" ? "onPrimary" : "text";
    const count = node.rows.length;
    const inner = w - PAD * 2;
    const headW = inner - (count ? COUNT_W : 0);

    let bottom = write(node.title, x + PAD, y + 8, headW, TITLE, true, main);
    const subtitle = node.isUnmapped ? "No mapping" : node.subtitle;
    if (subtitle) bottom = write(subtitle, x + PAD, bottom, headW, SMALL, false, tone === "primary" ? main : "muted");
    bottom += 8;
    const headH = bottom - y;
    if (count) {
      out.texts.push({
        text: String(count),
        x: x + w - PAD,
        y: y + headH / 2 + SMALL.size / 3,
        size: SMALL.size,
        bold: false,
        color: tone === "primary" ? main : "muted",
        right: true,
      });
    }

    if (expanded.has(node.key)) {
      for (const row of node.rows) {
        out.dividers.push([x, bottom, x + w, bottom]);
        bottom = write(row.position || "Position not set", x + PAD, bottom + 5, inner, POSITION, true, "text");
        const details = [row.item.positionId, view === "amo145" ? row.department : row.level].filter(Boolean).join(" · ");
        bottom = write(details, x + PAD, bottom, inner, SMALL, false, "muted") + 5;
      }
    }

    out.boxes.push({ key: node.key, x, y, w, h: bottom - y, headH, tone, dashed: !!node.isUnmapped });
    return bottom;
  };

  /** Children below the first row: a vertical list, indented once per level */
  const placeBranch = (nodes: OrgChartNode[], x: number, top: number, w: number, depth: number): number => {
    let bottom = top;
    let lastElbow = top;
    const boxX = x + INDENT;
    const lineX = boxX - ELBOW;
    for (const node of nodes) {
      const y = bottom + V_GAP;
      lastElbow = y + 15;
      out.connectors.push([lineX, lastElbow, boxX, lastElbow]);
      bottom = placeBox(node, boxX, y, w - INDENT, depth);
      bottom = placeBranch(node.children, boxX, bottom, w - INDENT, depth + 1);
    }
    if (nodes.length) out.connectors.push([lineX, top, lineX, lastElbow]);
    return bottom;
  };

  let x = 0;
  for (const root of roots) {
    const { children } = root;
    const treeW = Math.max(BOX_W, children.length * COLUMN_W);
    const centre = x + treeW / 2;
    const rootBottom = placeBox(root, centre - BOX_W / 2, 0, BOX_W, 0);
    out.height = Math.max(out.height, rootBottom);

    if (children.length) {
      const barY = rootBottom + STEM;
      const firstX = x + (treeW - children.length * COLUMN_W) / 2 + COLUMN_W / 2;
      out.connectors.push([centre, rootBottom, centre, barY]);
      if (children.length > 1) out.connectors.push([firstX, barY, firstX + (children.length - 1) * COLUMN_W, barY]);
      children.forEach((child, i) => {
        const childCentre = firstX + i * COLUMN_W;
        const childX = childCentre - BOX_W / 2;
        out.connectors.push([childCentre, barY, childCentre, barY + STEM]);
        const bottom = placeBox(child, childX, barY + STEM, BOX_W, 1);
        out.height = Math.max(out.height, placeBranch(child.children, childX, bottom, BOX_W, 2));
      });
    }
    out.width = x + treeW;
    x += treeW + ROOT_GAP;
  }
  return out;
}

// ── Drawing ──

const MARGIN = 32;
const A4_LANDSCAPE = { width: 842, height: 595 };
/** Largest page side the PDF format allows */
const MAX_SIDE = 14400;

type Rgb = [number, number, number];
const COLORS = {
  onPrimary: [255, 255, 255] as Rgb,
  text: [15, 23, 42] as Rgb,
  muted: [100, 116, 139] as Rgb,
  border: [203, 213, 225] as Rgb,
  connector: [148, 163, 184] as Rgb,
  warning: [180, 83, 9] as Rgb,
  primary: [7, 100, 171] as Rgb,
  soft: [230, 240, 247] as Rgb,
  card: [255, 255, 255] as Rgb,
};

/** Characters the built-in PDF fonts do not have, e.g. Thai */
const NOT_IN_PDF_FONT = /[^ -~ -ÿ–—‘-‚“-„•…€™]/;
export const needsBrowserFont = (text: string): boolean => NOT_IN_PDF_FONT.test(text);

export interface OrgChartPdfInput {
  roots: OrgChartNode[];
  view: ChartView;
  expanded: ReadonlySet<string>;
  /** Warnings shown above the chart */
  notices?: string[];
  date?: Date;
}

/** Draw the chart on a single page sized to fit it (at least A4 landscape) */
export async function createOrgChartPdf({ roots, view, expanded, notices = [], date = new Date() }: OrgChartPdfInput) {
  const { jsPDF } = await import("jspdf");

  let canvasContext: CanvasRenderingContext2D | null = null;
  const browserFont = (size: number, bold: boolean) => {
    canvasContext ??= document.createElement("canvas").getContext("2d");
    if (!canvasContext) throw new Error("This browser cannot draw the chart text");
    canvasContext.font = `${bold ? 700 : 400} ${size}px sans-serif`;
    return canvasContext;
  };

  const ruler = new jsPDF({ unit: "pt" });
  const measure: MeasureText = (text, size, bold) => {
    if (needsBrowserFont(text)) return browserFont(size, bold).measureText(text).width;
    ruler.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
    return ruler.getTextWidth(text);
  };

  const layout = layoutOrgChart(roots, { view, expanded, measure });
  const width = Math.max(A4_LANDSCAPE.width, layout.width + MARGIN * 2);
  const noticeLines = notices.flatMap((n) => wrapText(n, width - MARGIN * 2, 9, false, measure));
  const chartTop = MARGIN + 44 + (noticeLines.length ? noticeLines.length * 12 + 8 : 0);
  const height = Math.max(A4_LANDSCAPE.height, chartTop + layout.height + MARGIN);
  if (width > MAX_SIDE || height > MAX_SIDE) {
    throw new Error("The chart is too large for one PDF page. Collapse some boxes and try again.");
  }

  const doc = new jsPDF({ unit: "pt", format: [width, height], orientation: width >= height ? "landscape" : "portrait" });
  const title = `Organization Chart - ${view === "amo145" ? "AMO145" : "Company"}`;
  doc.setProperties({ title });

  const drawText = (text: string, x: number, y: number, size: number, bold: boolean, color: Rgb, right = false) => {
    if (!needsBrowserFont(text)) {
      doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size).setTextColor(...color);
      doc.text(text, x, y, { align: right ? "right" : "left" });
      return;
    }
    const scale = 4;
    const w = Math.ceil(browserFont(size, bold).measureText(text).width) + 2;
    const above = size * 1.4; // room for Thai vowels and tone marks
    const h = size * 2;
    const canvas = document.createElement("canvas");
    canvas.width = w * scale;
    canvas.height = Math.ceil(h * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser cannot draw the chart text");
    ctx.scale(scale, scale);
    ctx.font = `${bold ? 700 : 400} ${size}px sans-serif`;
    ctx.fillStyle = `rgb(${color.join(",")})`;
    ctx.fillText(text, 0, above);
    doc.addImage(canvas.toDataURL("image/png"), "PNG", right ? x - w : x, y - above, w, canvas.height / scale);
  };

  drawText(title, MARGIN, MARGIN + 14, 16, true, COLORS.text);
  const day = date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  drawText(`Exported ${day}`, MARGIN, MARGIN + 29, 9, false, COLORS.muted);
  noticeLines.forEach((line, i) => drawText(line, MARGIN, MARGIN + 47 + i * 12, 9, false, COLORS.warning));

  const left = (width - layout.width) / 2;
  const drawLine = ([x1, y1, x2, y2]: ChartLine) => doc.line(left + x1, chartTop + y1, left + x2, chartTop + y2);

  doc.setLineWidth(0.9).setDrawColor(...COLORS.connector);
  layout.connectors.forEach(drawLine);

  for (const box of layout.boxes) {
    const x = left + box.x;
    const y = chartTop + box.y;
    doc.setFillColor(...COLORS.card).roundedRect(x, y, box.w, box.h, 5, 5, "F");
    if (box.tone !== "card") {
      doc.setFillColor(...COLORS[box.tone]).roundedRect(x, y, box.w, box.headH, 5, 5, "F");
      // Square off the lower corners where the list of positions starts
      if (box.h > box.headH) doc.rect(x, y + box.headH - 6, box.w, 6, "F");
    }
    doc.setLineWidth(0.75).setDrawColor(...COLORS.border);
    if (box.dashed) doc.setLineDashPattern([3, 2], 0);
    doc.roundedRect(x, y, box.w, box.h, 5, 5, "S");
    if (box.dashed) doc.setLineDashPattern([], 0);
  }
  doc.setLineWidth(0.5).setDrawColor(...COLORS.border);
  layout.dividers.forEach(drawLine);
  for (const t of layout.texts) {
    drawText(t.text, left + t.x, chartTop + t.y, t.size, t.bold, COLORS[t.color], t.right);
  }
  return doc;
}

/** e.g. "Organization_Chart_Company_2026-12-14.pdf" */
export function orgChartFileName(view: ChartView, date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `Organization_Chart_${view === "amo145" ? "AMO145" : "Company"}_${day}.pdf`;
}

/** Build the PDF and download it */
export async function downloadOrgChartPdf(input: OrgChartPdfInput): Promise<void> {
  const date = input.date ?? new Date();
  const doc = await createOrgChartPdf({ ...input, date });
  await doc.save(orgChartFileName(input.view, date), { returnPromise: true });
}
