"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Ban, CheckCircle2, ChevronLeft, ChevronRight, FileSpreadsheet, LayoutGrid, List, Loader2, XCircle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { ImportPreview, ImportRow } from "@/lib/api/migration/hrTimeLeaveImport";
import ImportGridPreview from "./ImportGridPreview";
import ImportMatrixPreview from "./ImportMatrixPreview";

export interface ImportPreviewColumn {
  key: string;
  label: string;
  className?: string;
}

interface Props<T> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** What one row is, for texts like "12 shift assignments" */
  itemLabel: { one: string; many: string };
  fileName: string;
  preview: ImportPreview<T> | null;
  columns: ImportPreviewColumn[];
  /** Sends the valid rows; resolves with the count the server reports, or null when it sends none */
  onImport: (items: T[]) => Promise<number | null>;
  onImported?: () => void;
  /** Example in the warnings banner; defaults to the shift-assignment one */
  warningExample?: string;
  /**
   * An error that only means the row is not sent again (e.g. "Already saved on this staff"). Rows whose
   * only error is this one are counted and shown apart from rows with problems, in grey.
   */
  skipError?: string;
  /** How those rows are counted, e.g. "already saved" */
  skipLabel?: string;
  /** Staff × column files (preview.matrices): a note under the grid */
  matrixHint?: string;
  /** The file is still being read or checked (the preview opened before the rows are ready) */
  loading?: boolean;
  /** What is being done while loading, e.g. "Checking the rows against saved data…" */
  loadingText?: string;
}

type Step = "preview" | "importing" | "done";
const PER_PAGE = 50;

// Preview cells: tighter than the default table, and text exactly as written in the file (the
// default cell capitalises every word)
// Headers may wrap so long names ("Leave Status") do not widen the table past the dialog
const headCls = "h-auto min-h-10 whitespace-normal px-3 py-2";
const cellCls = "h-auto px-3 py-2 normal-case";
// Status stays in view at the right edge, however wide the other columns are
const statusCls = "sticky right-0 w-[260px] min-w-[260px] max-w-[260px] whitespace-normal border-l";

/**
 * Shows the rows read from an Excel file, with each row's problems, before anything is saved.
 * Only rows without problems are sent; nothing is saved until the user presses Import.
 */
export default function ExcelImportPreviewDialog<T>({
  open,
  onOpenChange,
  title,
  itemLabel,
  fileName,
  preview,
  columns,
  onImport,
  onImported,
  warningExample = "a shift that replaces one already saved on that date",
  skipError,
  skipLabel = "already saved",
  matrixHint,
  loading = false,
  loadingText,
}: Props<T>) {
  const [step, setStep] = useState<Step>("preview");
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [page, setPage] = useState(1);
  const [importError, setImportError] = useState<string | null>(null);
  const [importedCount, setImportedCount] = useState<number | null>(null);
  // A monthly grid or staff × column file opens in the grid view, shown the way the sheet looks
  const [view, setView] = useState<"grid" | "list">("grid");

  useEffect(() => {
    if (open) {
      setStep("preview");
      setOnlyErrors(false);
      setPage(1);
      setImportError(null);
      setImportedCount(null);
      setView("grid");
    }
  }, [open, preview]);
  const hasLayout = !!preview?.grid || !!preview?.matrices?.length;
  const showGrid = hasLayout && view === "grid";

  const isSkipped = (r: ImportRow<T>) => !!skipError && r.errors.length > 0 && r.errors.every((e) => e === skipError);
  const isProblem = (r: ImportRow<T>) => r.errors.length > 0 && !isSkipped(r);

  const rows = preview ? (onlyErrors ? preview.rows.filter(isProblem) : preview.rows) : [];
  const pageCount = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const pageRows = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const count = (n: number) => `${n} ${n === 1 ? itemLabel.one : itemLabel.many}`;

  const validCount = preview?.validCount ?? 0;
  const skippedCount = preview?.rows.filter(isSkipped).length ?? 0;
  // Rows not sent because something is wrong; rows only skipped as already saved are counted apart
  const errorCount = (preview?.errorCount ?? 0) - skippedCount;
  // Ready rows that carry a note, e.g. a shift that replaces one already saved: still imported
  const warnCount = preview?.rows.filter((r) => r.payload && r.notes.length > 0).length ?? 0;

  const handleImport = async () => {
    if (!preview || validCount === 0) return;
    setStep("importing");
    setImportError(null);
    try {
      const items = preview.rows.flatMap((r) => (r.payload ? [r.payload] : []));
      const n = await onImport(items);
      setImportedCount(n);
      setStep("done");
      onImported?.();
    } catch (e: any) {
      setImportError(e?.message || "Import failed");
      setStep("preview");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => step !== "importing" && onOpenChange(o)}>
      <DialogContent size="lg" className="flex max-h-[90vh] flex-col xl:max-w-6xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5" />
            {title}
          </DialogTitle>
          <DialogDescription>
            {fileName}
            {preview
              ? (preview.matrices?.length ?? 0) > 1
                ? ` · sheets ${preview.matrices!.map((m) => `"${m.label}"`).join(", ")}`
                : ` · sheet "${preview.sheetName}"`
              : ""}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center" data-testid="import-loading" role="status">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="text-sm font-medium">{loadingText || "Reading the file…"}</p>
            <p className="text-xs text-muted-foreground">Nothing is saved until you press Import.</p>
          </div>
        ) : step === "done" ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center" data-testid="import-done">
            <CheckCircle2 className="h-12 w-12 text-success" />
            <p className="text-lg font-medium">Import complete</p>
            <p className="text-sm text-muted-foreground">
              {importedCount === null ? `${count(validCount)} sent.` : `${count(importedCount)} imported.`}
              {errorCount > 0 ? ` ${count(errorCount)} with problems ${errorCount === 1 ? "was" : "were"} skipped.` : ""}
              {skippedCount > 0 ? ` ${count(skippedCount)} ${skipLabel} ${skippedCount === 1 ? "was" : "were"} not sent.` : ""}
            </p>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="text-muted-foreground">{count(preview?.rows.length ?? 0)} in the file</span>
                <span className="flex items-center gap-1 text-success">
                  <CheckCircle2 className="h-4 w-4" /> {validCount} ready
                </span>
                {warnCount > 0 && (
                  <span className="flex items-center gap-1 text-warning">
                    <AlertTriangle className="h-4 w-4" /> {warnCount} with warnings
                  </span>
                )}
                {skippedCount > 0 && (
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Ban className="h-4 w-4" /> {skippedCount} {skipLabel}
                  </span>
                )}
                {errorCount > 0 && (
                  <span className="flex items-center gap-1 text-destructive">
                    <XCircle className="h-4 w-4" /> {errorCount} with problems
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-4">
                {hasLayout && (
                  <div className="flex rounded-md border p-0.5" role="group" aria-label="Preview layout">
                    {(
                      [
                        ["grid", "Grid", LayoutGrid],
                        ["list", "List", List],
                      ] as const
                    ).map(([key, label, Icon]) => (
                      <Button
                        key={key}
                        type="button"
                        size="sm"
                        variant={view === key ? "default" : "ghost"}
                        className="h-7 gap-1 px-2.5"
                        aria-pressed={view === key}
                        onClick={() => setView(key)}
                      >
                        <Icon className="h-3.5 w-3.5" /> {label}
                      </Button>
                    ))}
                  </div>
                )}
                {errorCount > 0 && (
                  <div className="flex items-center gap-2">
                    <Switch
                      id="import-only-errors"
                      checked={onlyErrors}
                      onCheckedChange={(v) => {
                        setOnlyErrors(v);
                        setPage(1);
                      }}
                    />
                    <Label htmlFor="import-only-errors" className="text-sm">
                      Show only rows with problems
                    </Label>
                  </div>
                )}
              </div>
            </div>

            {errorCount > 0 && (
              <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-xs">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <span>
                  Rows with problems will be skipped. Fix them in the file and upload it again, or import the ready
                  rows now.
                </span>
              </div>
            )}

            {warnCount > 0 && (
              <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-xs">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <span>
                  Rows with warnings will still be imported. Check each note first, for example {warningExample}.
                </span>
              </div>
            )}

            {importError && (
              <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{importError}</span>
              </div>
            )}

            {showGrid && preview?.grid ? (
              <ImportGridPreview grid={preview.grid} rows={preview.rows} onlyErrors={onlyErrors} />
            ) : showGrid && preview?.matrices?.length ? (
              <ImportMatrixPreview
                matrices={preview.matrices}
                rows={preview.rows}
                onlyErrors={onlyErrors}
                skipError={skipError}
                hint={matrixHint}
              />
            ) : (
              <div className="min-h-0 flex-1 overflow-auto rounded-md border">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-background">
                    <TableRow>
                      <TableHead className={cn(headCls, "w-14")}>No.</TableHead>
                      {columns.map((c) => (
                        <TableHead key={c.key} className={cn(headCls, c.className)}>
                          {c.label}
                        </TableHead>
                      ))}
                      <TableHead className={cn(headCls, statusCls, "z-[1] bg-background")}>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pageRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={columns.length + 2} className="py-8 text-center text-muted-foreground">
                          No rows to show.
                        </TableCell>
                      </TableRow>
                    ) : (
                      pageRows.map((r, i) => (
                        // One Excel row can give several preview rows (a monthly grid), so the row number is not unique
                        <TableRow key={`${(page - 1) * PER_PAGE + i}-${r.rowNumber}`} className={cn(isProblem(r) && "bg-destructive/5")}>
                          <TableCell className={cn(cellCls, "text-muted-foreground")} title={`Excel row ${r.rowNumber}`}>
                            {(page - 1) * PER_PAGE + i + 1}
                            {/* The row in the file, so a problem can be found and fixed there */}
                            <span className="block whitespace-nowrap text-[10px] text-muted-foreground/70">row {r.rowNumber}</span>
                          </TableCell>
                          {columns.map((c) => (
                            <TableCell key={c.key} className={cn(cellCls, c.className)}>
                              {r.display[c.key] || <span className="text-muted-foreground">—</span>}
                            </TableCell>
                          ))}
                          <TableCell
                            className={cn(
                              cellCls,
                              statusCls,
                              isSkipped(r) ? "bg-slate-50" : r.errors.length > 0 ? "bg-red-50" : r.notes.length > 0 ? "bg-amber-50" : "bg-background"
                            )}
                          >
                            {isSkipped(r) ? (
                              <div className="space-y-0.5 text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Ban className="h-4 w-4" /> Not sent
                                </span>
                                {r.errors.map((e) => (
                                  <p key={e} className="text-xs normal-case">
                                    {e}
                                  </p>
                                ))}
                              </div>
                            ) : r.errors.length === 0 ? (
                              <div className="space-y-0.5">
                                {r.notes.length > 0 ? (
                                  <span className="flex items-center gap-1 text-warning">
                                    <AlertTriangle className="h-4 w-4" /> Ready, with warning
                                  </span>
                                ) : (
                                  <span className="flex items-center gap-1 text-success">
                                    <CheckCircle2 className="h-4 w-4" /> Ready
                                  </span>
                                )}
                                {r.notes.map((n) => (
                                  <p key={n} className="text-xs normal-case text-warning">
                                    {n}
                                  </p>
                                ))}
                              </div>
                            ) : (
                              <ul className="space-y-0.5 text-xs normal-case text-destructive">
                                {r.errors.map((e) => (
                                  <li key={e}>{e}</li>
                                ))}
                              </ul>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            )}

            {!showGrid && pageCount > 1 && (
              <div className="flex items-center justify-end gap-2 text-sm">
                <Button variant="outline" size="sm" onClick={() => setPage((p) => p - 1)} disabled={page <= 1}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-muted-foreground">
                  Page {page} of {pageCount}
                </span>
                <Button variant="outline" size="sm" onClick={() => setPage((p) => p + 1)} disabled={page >= pageCount}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          {step === "done" ? (
            <Button onClick={() => onOpenChange(false)}>Close</Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={step === "importing"}>
                Cancel
              </Button>
              <Button onClick={handleImport} disabled={loading || step === "importing" || validCount === 0}>
                {step === "importing" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {step === "importing" ? "Importing..." : loading ? "Import" : `Import ${count(validCount)}`}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
