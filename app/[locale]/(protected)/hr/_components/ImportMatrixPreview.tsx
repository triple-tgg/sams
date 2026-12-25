"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import type { ImportMatrix, ImportRow } from "@/lib/api/migration/hrTimeLeaveImport";

interface Props<T> {
  /** One layout per sheet; more than one shows a tab per sheet */
  matrices: ImportMatrix[];
  rows: ImportRow<T>[];
  /** Show only staff rows with at least one cell that has a problem (cells only skipped do not count) */
  onlyErrors: boolean;
  /** An error that only means "not sent again" (already saved); shown grey instead of red */
  skipError?: string;
  /** Short note under the grid */
  hint?: string;
}

type CellState = "ready" | "warning" | "skipped" | "error";

const CELL_STYLE: Record<CellState, string> = {
  ready: "bg-emerald-50 text-emerald-800",
  warning: "bg-amber-50 text-amber-900 outline outline-2 -outline-offset-2 outline-warning",
  skipped: "bg-slate-100 text-slate-500",
  error: "bg-red-50 font-semibold text-destructive outline outline-2 -outline-offset-2 outline-destructive",
};

const LEGEND: { state: CellState; label: string }[] = [
  { state: "ready", label: "Ready" },
  { state: "warning", label: "Warning (still imported)" },
  { state: "skipped", label: "Already saved (not sent)" },
  { state: "error", label: "Problem" },
];

/**
 * A staff × column file shown the way the sheet looks: group header (aircraft model) over column
 * header (engine), one row per staff member. Cells keep their text; their colour tells whether the
 * cell will be imported, and hovering a cell tells why.
 */
export default function ImportMatrixPreview<T>({ matrices, rows, onlyErrors, skipError, hint }: Props<T>) {
  const [sheetAt, setSheetAt] = useState(0);
  const matrix = matrices[Math.min(sheetAt, matrices.length - 1)];
  const cells = useMemo(() => {
    const map = new Map<string, ImportRow<T>>();
    for (const r of rows) if (r.matrixCell) map.set(`${r.matrixCell.staff}|${r.matrixCell.column}`, r);
    return map;
  }, [rows]);

  const stateOf = (r: ImportRow<T>): CellState => {
    if (r.errors.length === 0) return r.notes.length > 0 ? "warning" : "ready";
    return skipError && r.errors.every((e) => e === skipError) ? "skipped" : "error";
  };

  // Per sheet tab: filled cells and cells with a problem (the tab turns red when it has any)
  const sheetCounts = useMemo(
    () =>
      matrices.map((m) => {
        const keys = new Set(m.columns.map((c) => c.key));
        const own = rows.filter((r) => r.matrixCell && keys.has(r.matrixCell.column));
        return { cells: own.length, problems: own.filter((r) => r.errors.some((e) => e !== skipError)).length };
      }),
    [matrices, rows, skipError],
  );

  const staff = useMemo(
    () =>
      matrix.staff
        .map((s, index) => ({ ...s, index }))
        .filter(
          (s) =>
            !onlyErrors ||
            matrix.columns.some((c) => {
              const r = cells.get(`${s.index}|${c.key}`);
              return !!r && r.errors.some((e) => e !== skipError);
            }),
        ),
    [matrix, cells, onlyErrors, skipError],
  );

  const stickyId = "sticky left-0 z-[1] w-20 min-w-20 bg-background";
  const stickyName = "sticky left-20 z-[1] min-w-44 bg-background border-r";
  const headCell = "border-b border-l px-1.5 py-1 text-center font-medium whitespace-nowrap";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {matrices.length > 1 && (
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Sheets">
          {matrices.map((m, i) => {
            const active = m === matrix;
            const { cells: count, problems } = sheetCounts[i];
            return (
              <button
                key={`${m.label}-${i}`}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSheetAt(i)}
                className={cn(
                  "flex items-center gap-1.5 rounded-md border px-3 py-1 text-xs font-medium",
                  active ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted",
                )}
              >
                {m.label || `Sheet ${i + 1}`}
                <span className="rounded bg-muted px-1.5 text-[11px] text-muted-foreground">{count}</span>
                {problems > 0 && (
                  <span className="rounded bg-destructive/10 px-1.5 text-[11px] text-destructive">
                    {problems} problem{problems === 1 ? "" : "s"}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto rounded-md border" data-testid="import-matrix">
        <table className="w-max min-w-full border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-[2] bg-background">
            <tr>
              <th rowSpan={2} className={cn(stickyId, "z-[3] border-b px-2 text-left font-medium")}>
                Staff ID
              </th>
              <th rowSpan={2} className={cn(stickyName, "z-[3] border-b px-2 text-left font-medium")}>
                Name
              </th>
              {matrix.groups.map((g, i) => (
                <th key={`${g.label}-${i}`} colSpan={g.columns.length} className={cn(headCell, "bg-orange-50 text-slate-700")}>
                  {g.label}
                </th>
              ))}
            </tr>
            <tr>
              {matrix.columns.map((c) => (
                <th
                  key={c.key}
                  title={c.error}
                  className={cn(headCell, "min-w-20 bg-slate-100", c.error && "text-destructive")}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {staff.length === 0 ? (
              <tr>
                <td colSpan={matrix.columns.length + 2} className="py-8 text-center text-muted-foreground">
                  No rows to show.
                </td>
              </tr>
            ) : (
              staff.map((s) => (
                <tr key={s.index}>
                  <td className={cn(stickyId, "border-b px-2 py-1 font-mono")} title={`Excel row ${s.rowNumber}`}>
                    {s.employeeId || "—"}
                  </td>
                  <td className={cn(stickyName, "border-b px-2 py-1 whitespace-nowrap")}>{s.name || "—"}</td>
                  {matrix.columns.map((c) => {
                    const r = cells.get(`${s.index}|${c.key}`);
                    if (!r?.matrixCell) return <td key={c.key} className="border-b border-l" />;
                    const state = stateOf(r);
                    const where = `${r.display.aircraft ?? ""} (${c.label}), row ${r.rowNumber}`;
                    const tip =
                      state === "ready"
                        ? `${where}: ready`
                        : [where, ...r.errors, ...r.notes].join("\n");
                    return (
                      <td
                        key={c.key}
                        title={tip}
                        aria-invalid={state === "error" || undefined}
                        className={cn("border-b border-l px-1.5 py-1 text-center whitespace-nowrap", CELL_STYLE[state])}
                      >
                        {r.matrixCell.text}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        {LEGEND.map((l) => (
          <span key={l.state} className="flex items-center gap-1.5">
            <span className={cn("inline-block h-3 w-5 rounded-sm", CELL_STYLE[l.state])} /> {l.label}
          </span>
        ))}
        <span>Hover a cell to see why.</span>
        {hint && <span>{hint}</span>}
      </div>
    </div>
  );
}
