"use client";

import { useEffect, useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import type { ImportGrid, ImportRow } from "@/lib/api/migration/hrTimeLeaveImport";
import { SHIFT_KIND_STYLE, type ShiftKind } from "@/lib/api/hr/staff-time-table-assignment";

interface Props<T> {
  grid: ImportGrid;
  rows: ImportRow<T>[];
  /** Show only staff rows with at least one cell that has a problem */
  onlyErrors: boolean;
}

const fromKey = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/**
 * A monthly grid file shown the way the sheet looks: a month header, weekday and day number over one
 * column per day, and one row per staff member. Cells keep their text ("*BKK-D", "(LE)BKK-N") and
 * colours; a cell with a problem gets a red border, and hovering it tells what is wrong.
 */
export default function ImportGridPreview<T>({ grid, rows, onlyErrors }: Props<T>) {
  // Cell rows by staff and day
  const cells = useMemo(() => {
    const map = new Map<string, ImportRow<T>>();
    for (const r of rows) if (r.gridCell) map.set(`${r.gridCell.staff}|${r.gridCell.day}`, r);
    return map;
  }, [rows]);

  // Month groups for the top header row
  const months = useMemo(() => {
    const groups: { key: string; label: string; span: number }[] = [];
    for (const { key } of grid.days) {
      const ym = key.slice(0, 7);
      const last = groups[groups.length - 1];
      if (last?.key === ym) last.span++;
      else
        groups.push({
          key: ym,
          label: new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1).toLocaleDateString("en-GB", {
            month: "long",
            year: "numeric",
          }),
          span: 1,
        });
    }
    return groups;
  }, [grid.days]);

  const days = useMemo(
    () =>
      grid.days.map(({ key, valid }) => {
        const d = fromKey(key);
        const weekday = valid ? d.toLocaleDateString("en-GB", { weekday: "short" }) : "—";
        return {
          key,
          valid,
          weekday,
          day: Number(key.slice(8)),
          weekend: valid && (d.getDay() === 0 || d.getDay() === 6),
        };
      }),
    [grid.days],
  );

  const staff = useMemo(
    () =>
      grid.staff
        .map((s, index) => ({ ...s, index }))
        .filter(
          (s) => !onlyErrors || grid.days.some((d) => (cells.get(`${s.index}|${d.key}`)?.errors.length ?? 0) > 0),
        ),
    [grid, cells, onlyErrors],
  );

  // The first day that has a cell to show (a problem cell when only problems are shown)
  const firstDayKey = useMemo(
    () =>
      days.find((d) =>
        staff.some((s) => {
          const r = cells.get(`${s.index}|${d.key}`);
          return !!r?.gridCell && (!onlyErrors || r.errors.length > 0);
        }),
      )?.key,
    [days, staff, cells, onlyErrors],
  );

  // Scroll so that day sits just right of the frozen Employee ID / Name columns, instead of
  // opening on empty days 1–13 when the file only fills the end of the month
  const scrollRef = useRef<HTMLDivElement>(null);
  const nameHeadRef = useRef<HTMLTableCellElement>(null);
  useEffect(() => {
    const box = scrollRef.current;
    const nameHead = nameHeadRef.current;
    if (!box || !nameHead || !firstDayKey) return;
    const dayHead = box.querySelector<HTMLElement>(`th[data-day="${firstDayKey}"]`);
    if (!dayHead) return;
    // Measured on screen: the frozen columns stay put while the day columns move with the scroll
    box.scrollLeft = Math.max(
      0,
      box.scrollLeft + dayHead.getBoundingClientRect().left - nameHead.getBoundingClientRect().right,
    );
  }, [firstDayKey]);

  const stickyId = "sticky left-0 z-[1] w-20 min-w-20 bg-background";
  const stickyName = "sticky left-20 z-[1] min-w-44 bg-background border-r";
  const headCell = "border-b border-l px-1.5 py-1 text-center font-medium";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto rounded-md border" data-testid="import-grid">
        <table className="w-max min-w-full border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-[2] bg-background">
            <tr>
              <th rowSpan={3} className={cn(stickyId, "z-[3] border-b px-2 text-left font-medium")}>
                Employee ID
              </th>
              <th ref={nameHeadRef} rowSpan={3} className={cn(stickyName, "z-[3] border-b px-2 text-left font-medium")}>
                Name
              </th>
              {months.map((m) => (
                <th key={m.key} colSpan={m.span} className={cn(headCell, "bg-orange-50 text-left text-slate-700")}>
                  {/* Kept in view beside the frozen Employee ID / Name columns while scrolling */}
                  <span className="sticky left-[16.5rem]">{m.label}</span>
                </th>
              ))}
            </tr>
            <tr>
              {days.map((d) => (
                <th key={d.key} className={cn(headCell, "min-w-16 bg-slate-100", d.weekend && "bg-sky-100")}>
                  {d.weekday}
                </th>
              ))}
            </tr>
            <tr>
              {days.map((d) => (
                <th
                  key={d.key}
                  data-day={d.key}
                  className={cn(headCell, "bg-slate-100", d.weekend && "bg-sky-100", !d.valid && "text-destructive")}
                  title={d.valid ? undefined : `${d.key} is not a date`}
                >
                  {d.day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {staff.length === 0 ? (
              <tr>
                <td colSpan={days.length + 2} className="py-8 text-center text-muted-foreground">
                  No rows to show.
                </td>
              </tr>
            ) : (
              staff.map((s) => (
                <tr key={s.index}>
                  <td className={cn(stickyId, "border-b px-2 py-1 font-mono")}>{s.employeeId || "—"}</td>
                  <td className={cn(stickyName, "border-b px-2 py-1 whitespace-nowrap")}>{s.name || "—"}</td>
                  {days.map((d) => {
                    const r = cells.get(`${s.index}|${d.key}`);
                    if (!r?.gridCell) return <td key={d.key} className="border-b border-l" />;
                    const marks = r.gridCell.marks;
                    // Same colours as the schedule: the first mark decides ("*" day off, "(LE)" leave), none is a work day
                    const kind: ShiftKind = marks[0] === "asterisk" ? "dayOff" : marks[0] === "le" ? "leave" : "work";
                    const hasError = r.errors.length > 0;
                    const hasWarning = !hasError && r.notes.length > 0;
                    const tip = hasError
                      ? `${d.key}\n${r.errors.join("\n")}`
                      : `${d.key}: ready (${r.display.timeTableCode})${r.notes.length ? `\n${r.notes.join("\n")}` : ""}`;
                    return (
                      <td
                        key={d.key}
                        title={tip}
                        aria-invalid={hasError || undefined}
                        className={cn(
                          "border-b border-l px-1.5 py-1 text-center whitespace-nowrap",
                          SHIFT_KIND_STYLE[kind].className,
                          hasError &&
                            "font-semibold text-destructive outline outline-2 -outline-offset-2 outline-destructive",
                          hasWarning && "outline outline-2 -outline-offset-2 outline-warning",
                        )}
                      >
                        {r.gridCell.text}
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
        {(["work", "dayOff", "leave"] as const).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={cn("inline-block h-3 w-5 rounded-sm", SHIFT_KIND_STYLE[k].swatch)} /> {SHIFT_KIND_STYLE[k].label}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-5 rounded-sm outline outline-2 -outline-offset-2 outline-destructive" />{" "}
          Problem: hover the cell to see it
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-5 rounded-sm outline outline-2 -outline-offset-2 outline-warning" />{" "}
          Warning (still imported): hover the cell to see it
        </span>
        <span>* and (LE) are kept in the imported code; the code after them must be in Time Tables.</span>
      </div>
    </div>
  );
}
