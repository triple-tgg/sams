"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, ChevronsUpDown, Download, Loader2, Maximize, Network, ZoomIn, ZoomOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { StaffDepartmentMapping } from "@/lib/api/master/staff-department-mapping";
import {
  buildAmoChart,
  buildCompanyChart,
  expandableKeys,
  type OrgChartNode,
  type OrgChartRow,
} from "@/lib/api/master/staff-department-org-chart";
import { downloadOrgChartPdf, type ChartView } from "@/lib/api/master/staff-department-org-chart-pdf";
import { cn } from "@/lib/utils";

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 1.5;
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

interface NodeProps {
  node: OrgChartNode;
  view: ChartView;
  expanded: Set<string>;
  onToggle: (key: string) => void;
  onSelect: (item: StaffDepartmentMapping) => void;
}

/** The box of one node. Opens to list the mappings it holds. */
const NodeCard = ({ node, view, expanded, onToggle, onSelect, depth }: NodeProps & { depth: number }) => {
  const isOpen = expanded.has(node.key);
  const count = node.rows.length;
  const Chevron = isOpen ? ChevronDown : ChevronRight;

  const heading = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-snug">{node.title}</span>
        {(node.subtitle || node.isUnmapped) && (
          <span className="block text-xs opacity-80">{node.isUnmapped ? "No mapping" : node.subtitle}</span>
        )}
      </span>
      {count > 0 && (
        <span className="flex shrink-0 items-center gap-0.5 text-xs opacity-80">
          {count}
          <Chevron className="h-4 w-4" />
        </span>
      )}
    </>
  );
  const headingClass = cn(
    "flex w-full items-center gap-2 rounded-md px-3 py-2 text-left",
    depth === 0 && "bg-primary text-primary-foreground",
    depth === 1 && "bg-primary/10"
  );

  return (
    <div
      className={cn(
        "relative w-full rounded-md border bg-card text-card-foreground shadow-xs",
        node.isUnmapped && "border-dashed"
      )}
    >
      {count > 0 ? (
        <button
          type="button"
          className={cn(headingClass, "hover:opacity-90")}
          onClick={() => onToggle(node.key)}
          aria-expanded={isOpen}
          aria-label={`${node.title}, ${count} position${count === 1 ? "" : "s"}`}
        >
          {heading}
        </button>
      ) : (
        <div className={headingClass}>{heading}</div>
      )}

      {isOpen && (
        <ul className="divide-y border-t">
          {node.rows.map((row) => (
            <li key={row.item.id}>
              <button
                type="button"
                className="w-full px-3 py-1.5 text-left hover:bg-muted"
                onClick={() => onSelect(row.item)}
              >
                <span className="block text-xs font-medium">{row.position || "Position not set"}</span>
                <span className="block text-xs text-muted-foreground">
                  {[row.item.positionId, view === "amo145" ? row.department : row.level].filter(Boolean).join(" · ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/** Nodes below the first row: a vertical list, indented once per level */
const Branch = ({ nodes, depth, ...props }: Omit<NodeProps, "node"> & { nodes: OrgChartNode[]; depth: number }) => (
  <ul className="ml-3">
    {nodes.map((node) => (
      <li
        key={node.key}
        className="relative pl-4 pt-3 before:absolute before:bottom-0 before:left-0 before:top-0 before:border-l before:border-default-300 last:before:bottom-auto last:before:h-8 after:absolute after:left-0 after:top-8 after:w-4 after:border-t after:border-default-300"
      >
        <NodeCard node={node} depth={depth} {...props} />
        {node.children.length > 0 && <Branch nodes={node.children} depth={depth + 1} {...props} />}
      </li>
    ))}
  </ul>
);

/** One top box, with its direct children side by side below it */
const ChartTree = ({ root, ...props }: Omit<NodeProps, "node"> & { root: OrgChartNode }) => (
  <div className="flex flex-col items-center">
    <div className="w-[260px]">
      <NodeCard node={root} depth={0} {...props} />
    </div>
    {root.children.length > 0 && (
      <>
        <div className="h-5 border-l border-default-300" />
        <ul className="flex items-start">
          {root.children.map((node) => (
            <li
              key={node.key}
              className="relative w-[284px] shrink-0 px-3 pt-5 before:absolute before:left-0 before:right-0 before:top-0 before:border-t before:border-default-300 first:before:left-1/2 last:before:right-1/2 after:absolute after:left-1/2 after:top-0 after:h-5 after:border-l after:border-default-300"
            >
              <NodeCard node={node} depth={1} {...props} />
              {node.children.length > 0 && <Branch nodes={node.children} depth={2} {...props} />}
            </li>
          ))}
        </ul>
      </>
    )}
  </div>
);

interface Props {
  open: boolean;
  rows: OrgChartRow[];
  onClose: () => void;
  onSelect: (item: StaffDepartmentMapping) => void;
  canExport: boolean;
}

const OrgChartContent = ({ rows, onSelect, canExport }: Pick<Props, "rows" | "onSelect" | "canExport">) => {
  const [view, setView] = useState<ChartView>("company");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [zoom, setZoom] = useState(1);
  const [isExporting, setIsExporting] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  const amo = useMemo(() => buildAmoChart(rows), [rows]);
  const roots = useMemo<OrgChartNode[]>(() => {
    if (view === "amo145") return amo.roots;
    const units = buildCompanyChart(rows);
    return units.length ? [{ key: "company", title: "Organization", subtitle: "", rows: [], children: units }] : [];
  }, [view, rows, amo]);

  const keys = useMemo(() => expandableKeys(roots), [roots]);
  const allOpen = keys.length > 0 && keys.every((k) => expanded.has(k));

  /** Shrink the chart until its full width is visible; never enlarge it */
  const fitWidth = useCallback(() => {
    const viewport = viewportRef.current;
    const chart = chartRef.current;
    if (!viewport || !chart) return;
    // Measured at 100%, because browsers differ on whether sizes include CSS zoom
    const previous = chart.style.zoom;
    chart.style.zoom = "1";
    const width = chart.offsetWidth;
    chart.style.zoom = previous;
    if (width > 0) setZoom(clampZoom(Math.min(1, viewport.clientWidth / width)));
    viewport.scrollTo({ left: 0, top: 0 });
  }, []);

  useEffect(() => fitWidth(), [fitWidth, view]);

  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const toggleAll = () =>
    setExpanded((prev) => {
      const next = new Set(prev);
      keys.forEach((k) => (allOpen ? next.delete(k) : next.add(k)));
      return next;
    });

  const notices =
    view === "amo145"
      ? [
          amo.unplaced.length > 0 &&
            `Not shown, AMO145 position not set: ${amo.unplaced
              .map((r) => r.item.positionId || `ID ${r.item.id}`)
              .join(", ")}.`,
          amo.conflicts.length > 0 &&
            `Mappings disagree on "Reports to", the first one is used: ${amo.conflicts.join(", ")}.`,
          amo.loops.length > 0 && `"Reports to" loops back to the same position: ${amo.loops.join(", ")}.`,
        ].filter((n): n is string => !!n)
      : [];

  const handleExport = async () => {
    if (!canExport || isExporting) return;
    setIsExporting(true);
    try {
      await downloadOrgChartPdf({ roots, view, expanded, notices });
      toast.success("Organization Chart exported successfully");
    } catch (err) {
      toast.error((err instanceof Error && err.message) || "Failed to export Organization Chart");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={view} onValueChange={(v) => setView(v as ChartView)}>
          <TabsList>
            <TabsTrigger value="company">Company</TabsTrigger>
            <TabsTrigger value="amo145">AMO145</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={toggleAll} disabled={keys.length === 0}>
            <ChevronsUpDown className="mr-2 h-4 w-4" />
            {allOpen ? "Collapse All" : "Expand All"}
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9"
            onClick={() => setZoom((z) => clampZoom(z - 0.1))}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <span className="w-10 text-center text-sm tabular-nums">{Math.round(zoom * 100)}%</span>
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9"
            onClick={() => setZoom((z) => clampZoom(z + 0.1))}
            disabled={zoom >= MAX_ZOOM}
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={fitWidth}>
            <Maximize className="mr-2 h-4 w-4" />
            Fit Width
          </Button>
          {canExport && (
            <Button variant="outline" size="sm" onClick={handleExport} disabled={isExporting || roots.length === 0}>
              {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
              Export PDF
            </Button>
          )}
        </div>
      </div>

      {notices.map((notice) => (
        <div
          key={notice}
          className="flex items-center gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
          {notice}
        </div>
      ))}

      <div ref={viewportRef} className="min-h-0 flex-1 overflow-auto [scrollbar-gutter:stable] rounded-md border bg-muted/30">
        {roots.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">
            {view === "amo145" ? "No AMO145 positions mapped yet" : "No department mappings yet"}
          </p>
        ) : (
          <div ref={chartRef} className="mx-auto flex w-max items-start gap-6 p-6" style={{ zoom }}>
            {roots.map((root) => (
              <ChartTree
                key={root.key}
                root={root}
                view={view}
                expanded={expanded}
                onToggle={toggle}
                onSelect={onSelect}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
};

/** Read-only Organization Chart of every department mapping. */
const OrgChartDialog = ({ open, rows, onClose, onSelect, canExport }: Props) => (
  <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
    <DialogContent size="lg" className="flex h-[90vh] flex-col">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Network className="h-5 w-5" />
          Organization Chart
        </DialogTitle>
        <DialogDescription>
          Company groups positions by unit, division and department. AMO145 follows &quot;Reports to&quot;. Click a box to list its
          positions, then a position to see its mapping.
        </DialogDescription>
      </DialogHeader>
      <OrgChartContent rows={rows} onSelect={onSelect} canExport={canExport} />
    </DialogContent>
  </Dialog>
);

export default OrgChartDialog;
