"use client";

/**
 * People × days grid (prototype 25a, 25c, 25d, 20). Week mode shows shift times; month mode one
 * letter per day. Cells open the menu, can be dragged onto another person on the same day, or be
 * ticked in multi-select. Colours, checks and what is editable come from the server.
 */
import { Fragment, memo, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, ChevronDown, ChevronRight, Lock, Snowflake } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CoverageDayShift, GridCell, GridDay, GridGroup, PersonRow, RosterGridView, ShiftCode } from "@/lib/api/roster-platform/schedule/types";
import { SHIFT_STYLE, cellKey, dayMonth, dowLabel, hours, parseCellKey, shiftTimes } from "@/lib/roster/schedule/grid";

export type GridMode = "week" | "month";
export interface GridHandlers {
  onCell: (row: PersonRow, cell: GridCell, el: HTMLElement, shift: boolean) => void;
  onSwap: (from: { staffId: number; date: string }, to: { staffId: number; date: string }) => void;
  onDay: (date: string) => void;
  onPerson: (row: PersonRow) => void;
  nameOf: (staffId: number) => string;
}

/** Cells that may be dragged or dropped on */
export const canSwap = (c: GridCell) => c.editable && !c.rotation && !!c.shiftCode && c.leave?.status !== "APPROVED";

const EDGE: Record<string, string> = { BLOCK: "ring-2 ring-inset ring-red-600", WARN: "ring-2 ring-inset ring-orange-400", APPROVAL_REQUIRED: "ring-2 ring-inset ring-violet-600" };

const CellButton = memo(function CellButton({
  row, cell, shift, mode, selected, drag, dropHint, teamMode, handlers, onDrag,
}: {
  row: PersonRow;
  cell: GridCell;
  shift?: ShiftCode;
  mode: GridMode;
  selected: boolean;
  drag: boolean;
  dropHint: boolean;
  teamMode: boolean;
  handlers: GridHandlers;
  onDrag: (key: string | null) => void;
}) {
  const t = useTranslations("RosterPlatform.schedule");
  const month = mode === "month";
  const leave = cell.leave;
  const approved = leave?.status === "APPROVED";
  const training = cell.trainingBlocks[0];
  const pendingTraining = training?.status === "PENDING";
  const off = shift?.type === "OFF" || !cell.shiftCode;

  const label = cell.rotation
    ? month ? cell.rotation.toStationCode : t("grid.toStation", { station: cell.rotation.toStationCode })
    : approved ? (month ? "L" : t("grid.leave"))
    : off ? (month ? "" : cell.shiftCode ? t("off") : "—")
    : cell.shiftCode!;
  const sub = month || cell.rotation || approved ? null : [
    leave?.status === "PENDING" ? t("grid.leavePending") : null,
    shift && shift.segments.length ? shiftTimes(shift.segments) : null,
    training ? `${training.courseCode ?? training.topic}${training.start ? ` ${training.start}–${training.end}` : ""}${pendingTraining ? ` · ${t("grid.pending")}` : ""}` : null,
  ].filter(Boolean);
  const style = cell.rotation ? "border-emerald-200 bg-emerald-100 text-emerald-800" : approved ? SHIFT_STYLE.LEAVE : SHIFT_STYLE[shift?.type ?? "OFF"];
  const edge = EDGE[cell.checkSeverity] ?? (teamMode && cell.deviation === "SWAPPED_FROM_PATTERN" ? "ring-2 ring-inset ring-violet-500" : teamMode && cell.deviation === "PERSONAL_EXCEPTION" ? "ring-2 ring-inset ring-amber-600" : "");
  const key = cellKey(row.staff.staffId, cell.date);
  const tip = [
    cell.leave && t(approved ? "grid.leave" : "grid.leavePending"),
    ...(cell.trainingBlocks.map((b) => b.courseCode ?? b.topic)),
    cell.locked && t("grid.locked"),
    cell.origin === "PROPOSED" && t("grid.proposed"),
    cell.changedSincePublished && t("grid.changed"),
    cell.checkSeverity !== "PASS" && t(`grid.severity.${cell.checkSeverity}`),
  ].filter(Boolean).join(" · ");

  return (
    <button
      type="button"
      aria-label={[row.staff.shortName, dayMonth(cell.date), label || t("off"), tip].filter(Boolean).join(", ")}
      aria-pressed={selected || undefined}
      title={tip || undefined}
      draggable={drag && canSwap(cell)}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", key);
        e.dataTransfer.effectAllowed = "move";
        onDrag(key);
      }}
      onDragEnd={() => onDrag(null)}
      onDragOver={(e) => dropHint && e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const from = e.dataTransfer.getData("text/plain");
        onDrag(null);
        if (dropHint && from && from !== key) handlers.onSwap(parseCellKey(from), parseCellKey(key));
      }}
      onClick={(e) => handlers.onCell(row, cell, e.currentTarget, e.shiftKey)}
      className={cn(
        "relative flex w-full flex-col items-center justify-center rounded border font-semibold leading-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        month ? "h-7 text-[11px]" : "min-h-12 px-1 py-1 text-sm",
        style,
        leave?.status === "PENDING" && "bg-[repeating-linear-gradient(45deg,transparent_0_5px,rgb(251_146_60/0.35)_5px_8px)]",
        pendingTraining && "border-dashed border-violet-600",
        edge,
        dropHint && "outline-dashed outline-2 outline-primary",
        selected && "outline outline-2 outline-offset-1 outline-primary",
      )}
    >
      {label}
      {sub?.map((s) => (
        <span key={s} className="max-w-full truncate text-[10px] font-normal opacity-90">{s}</span>
      ))}
      {month && training && <span className="absolute bottom-0.5 left-0.5 h-1.5 w-1.5 rounded-full bg-violet-600" aria-hidden="true" />}
      {cell.locked && <Lock className="absolute right-0.5 top-0.5 h-2.5 w-2.5" aria-hidden="true" />}
      {cell.changedSincePublished && <span className="absolute left-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-sky-500" aria-hidden="true" />}
      {!month && cell.origin === "PROPOSED" && <span className="absolute right-0.5 bottom-0.5 rounded bg-white/90 px-0.5 text-[8px] text-slate-700">{t("grid.proposedShort")}</span>}
    </button>
  );
});

function PersonCell({ row, mode, handlers }: { row: PersonRow; mode: GridMode; handlers: GridHandlers }) {
  const t = useTranslations("RosterPlatform.schedule");
  const s = row.staff;
  const skill = [s.position === "CS" ? s.licenseCategories.join("/") : t("mech"), mode === "week" ? s.typeRatings.slice(0, 3).join("/") : ""].filter(Boolean).join(" ");
  const tags = [
    s.teamRole === "OJT" ? (s.mentorStaffId ? t("person.ojtFollows", { name: handlers.nameOf(s.mentorStaffId) }) : "OJT") : null,
    ...(s.personalExceptions ?? []).filter((e) => s.teamRole !== "OJT" && t.has(`exception.${e}`)).map((e) => t(`exception.${e}`)),
    row.rotation ? t("person.from", { station: row.rotation.homeStationCode, date: dayMonth(row.rotation.endDate) }) : null,
  ].filter(Boolean);
  const alert = s.qualificationAlerts?.[0];
  return (
    <button type="button" onClick={() => handlers.onPerson(row)} className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <span className="flex items-center gap-1 text-sm font-semibold">
        <span className="truncate">{s.shortName}</span>
        {alert && <AlertTriangle className="h-3 w-3 shrink-0 text-orange-600" aria-label={t("person.expiring", { what: alert.trainingCode, date: dayMonth(alert.validTo) })} />}
      </span>
      <span className="block truncate text-[11px] text-muted-foreground">{mode === "week" ? `${s.employeeNo} · ${skill}` : skill}</span>
      <span className="block truncate text-[11px] text-muted-foreground" title={t("person.hoursHint")}>{t("person.hours", { total: hours(row.hours.dutyMinutes), net: hours(row.hours.netMinutes) })}</span>
      {tags.length > 0 && <span className="block truncate text-[10px] font-medium text-violet-700">{tags.join(" · ")}</span>}
    </button>
  );
}

const Row = memo(function Row({ row, mode, shifts, multi, editable, selectedKeys, dragKey, selectedDay, teamMode, handlers, onDrag }: {
  row: PersonRow;
  mode: GridMode;
  shifts: ShiftCode[];
  multi: boolean;
  editable: boolean;
  /** Ticked dates of this row, joined, so memo only redraws rows that change */
  selectedKeys: string;
  dragKey: string | null;
  selectedDay: string | null;
  teamMode: boolean;
  handlers: GridHandlers;
  onDrag: (k: string | null) => void;
}) {
  const from = dragKey ? parseCellKey(dragKey) : null;
  return (
    <tr className="border-t border-border">
      <th scope="row" className={cn("sticky left-0 z-10 bg-card px-2 py-1 text-left font-normal", mode === "week" ? "min-w-44 max-w-56" : "min-w-36 max-w-40")}>
        <PersonCell row={row} mode={mode} handlers={handlers} />
      </th>
      {row.cells.map((c) => (
        <td key={c.date} className={cn("p-0.5", c.date === selectedDay && "bg-primary/15")}>
          <CellButton
            row={row}
            cell={c}
            shift={shifts.find((s) => s.code === c.shiftCode)}
            mode={mode}
            selected={selectedKeys.includes(c.date)}
            drag={editable && !multi && mode === "week"}
            dropHint={!!from && from.date === c.date && from.staffId !== row.staff.staffId && canSwap(c)}
            teamMode={teamMode}
            handlers={handlers}
            onDrag={onDrag}
          />
        </td>
      ))}
      {mode === "month" && (
        <>
          <td className="px-1 text-center text-xs tabular-nums">{row.counts.dayShifts + row.counts.nightShifts + row.counts.splitShifts}</td>
          <td className="px-1 text-center text-xs tabular-nums">{row.counts.nightShifts}</td>
          <td className="px-1 text-center text-xs tabular-nums">{hours(row.hours.dutyMinutes)}</td>
        </>
      )}
    </tr>
  );
});

function GroupRow({ group, grid, open, onToggle, mode }: { group: GridGroup; grid: RosterGridView; open: boolean; onToggle: () => void; mode: GridMode }) {
  const t = useTranslations("RosterPlatform.schedule.group");
  const label = group.kind === "ROTATE_IN" ? t("rotateIn", { count: group.memberCount }) : group.kind === "NO_TEAM" ? t("noTeam") : group.kind === "ALL" ? t("own", { station: grid.stationCode }) : group.label;
  return (
    <tr className="border-t border-border bg-muted/60">
      <td colSpan={grid.days.length + 1 + (mode === "month" ? 3 : 0)} className="px-2 py-1">
        <button type="button" aria-expanded={open} onClick={onToggle} className="sticky left-2 inline-flex items-center gap-1 text-sm font-semibold">
          {open ? <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
          {label}
          <span className="font-normal text-muted-foreground">
            · {t("people", { count: group.memberCount })}
            {group.pattern && ` · ${group.pattern.display.join(" ")}`}
            {!group.countsInHeadcount && ` · ${t("notCounted")}`}
          </span>
        </button>
      </td>
    </tr>
  );
}

function CoverageRow({ code, coverage, days, mode, onDay }: { code: string; coverage: CoverageDayShift[]; days: GridDay[]; mode: GridMode; onDay: (d: string) => void }) {
  const t = useTranslations("RosterPlatform.schedule.grid");
  const byDate = useMemo(() => new Map(coverage.filter((c) => c.shiftCode === code).map((c) => [c.date, c])), [coverage, code]);
  return (
    <tr>
      <th scope="row" className="sticky left-0 z-10 bg-muted px-2 py-1 text-left text-xs font-semibold">{t("onShift", { code })}</th>
      {days.map((d) => {
        const c = byDate.get(d.date);
        const short = c?.requirements.filter((r) => r.status === "SHORT").map((r) => `${r.label} ${r.actual}/${r.required}`).join(" · ");
        return (
          <td key={d.date} className="bg-muted p-0.5 text-center">
            {c ? (
              <button type="button" onClick={() => onDay(d.date)} title={[t("minimum", { count: c.minimum }), short].filter(Boolean).join(" · ")} className={cn("w-full rounded text-xs tabular-nums", c.status !== "OK" ? "bg-red-100 font-bold text-red-800" : "text-muted-foreground")}>
                {mode === "week" ? `${c.headcount} / ${c.minimum}` : c.headcount}
                {mode === "week" && short && <span className="block text-[10px] font-normal">{short}</span>}
              </button>
            ) : (
              "—"
            )}
          </td>
        );
      })}
      {mode === "month" && <td colSpan={3} className="bg-muted" />}
    </tr>
  );
}

export function RosterGrid({ grid, mode, teamMode, multi, editable, selection, selectedDay, today, handlers }: {
  grid: RosterGridView;
  mode: GridMode;
  teamMode: boolean;
  multi: boolean;
  editable: boolean;
  selection: Set<string>;
  selectedDay: string | null;
  today: string;
  handlers: GridHandlers;
}) {
  const t = useTranslations("RosterPlatform.schedule.grid");
  const [closed, setClosed] = useState<string[]>([]);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const selectedByStaff = useMemo(() => {
    const m = new Map<number, string>();
    selection.forEach((k) => {
      const { staffId, date } = parseCellKey(k);
      m.set(staffId, `${m.get(staffId) ?? ""} ${date}`);
    });
    return m;
  }, [selection]);
  const showGroups = grid.groups.length > 1 || grid.groups.some((g) => g.kind !== "ALL");

  return (
    <div className="max-h-[70vh] overflow-auto rounded-lg border border-border">
      <table className={cn("w-full border-collapse", mode === "week" ? "min-w-[880px] table-fixed" : "min-w-[1080px]")}>
        {mode === "week" && (
          <colgroup>
            <col className="w-48" />
          </colgroup>
        )}
        <thead className="sticky top-0 z-20 bg-card">
          <tr>
            <th className="sticky left-0 z-30 bg-card px-2 py-2 text-left text-xs font-medium text-muted-foreground">{t("person")}</th>
            {grid.days.map((d, i) => {
              const newPeriod = i > 0 && d.periodId !== grid.days[i - 1].periodId;
              return (
                <th key={d.date} className={cn("p-0 text-center", newPeriod && "border-l-2 border-primary", d.holiday ? "bg-pink-100" : d.dow === 0 || d.dow === 6 ? "bg-muted" : "bg-card", d.date === selectedDay && "bg-primary/20")}>
                  <button type="button" onClick={() => handlers.onDay(d.date)} title={[d.holiday?.nameEn, d.isFrozen && t("frozen"), d.leaveBlackout && t("leaveBlackout")].filter(Boolean).join(" · ") || undefined} className={cn("w-full py-1 hover:bg-muted", d.leaveBlackout && "border-b-2 border-orange-400")}>
                    <span className="block text-[10px] font-normal text-muted-foreground">{dowLabel(d.date)}</span>
                    <span className={cn("inline-flex items-center gap-0.5 text-sm font-bold", d.holiday && "text-pink-700", d.date === today && "rounded bg-primary px-1 text-primary-foreground")}>
                      {+d.date.slice(8)}
                      {d.isFrozen && <Snowflake className="h-3 w-3" aria-label={t("frozen")} />}
                    </span>
                  </button>
                </th>
              );
            })}
            {mode === "month" && (["shifts", "nights", "hours"] as const).map((k) => <th key={k} className="bg-card px-1 text-[10px] font-medium text-muted-foreground">{t(k)}</th>)}
          </tr>
        </thead>
        <tbody>
          {grid.groups.map((g) => {
            const open = !closed.includes(g.groupKey);
            return (
              <Fragment key={g.groupKey}>
                {showGroups && <GroupRow group={g} grid={grid} open={open} mode={mode} onToggle={() => setClosed((c) => (open ? [...c, g.groupKey] : c.filter((x) => x !== g.groupKey)))} />}
                {open &&
                  g.rows.map((row) => (
                    <Row key={row.staff.staffId} row={row} mode={mode} shifts={grid.shiftCodes} multi={multi} editable={editable} selectedKeys={selectedByStaff.get(row.staff.staffId) ?? ""} dragKey={dragKey} selectedDay={selectedDay} teamMode={teamMode} handlers={handlers} onDrag={setDragKey} />
                  ))}
              </Fragment>
            );
          })}
        </tbody>
        {grid.coverage.length > 0 && (
          <tfoot className="sticky bottom-0 z-20 bg-muted">
            {Array.from(new Set(grid.coverage.map((c) => c.shiftCode))).map((code) => (
              <CoverageRow key={code} code={code} coverage={grid.coverage} days={grid.days} mode={mode} onDay={handlers.onDay} />
            ))}
          </tfoot>
        )}
      </table>
    </div>
  );
}

export function GridLegend({ shifts, mode, teamMode }: { shifts: ShiftCode[]; mode: GridMode; teamMode: boolean }) {
  const t = useTranslations("RosterPlatform.schedule.legend");
  const box = (cls: string, label: string) => (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-4 w-4 rounded border", cls)} aria-hidden="true" />
      {label}
    </span>
  );
  return (
    <div className="space-y-1 text-xs text-muted-foreground">
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {shifts.filter((s) => s.type !== "OFF").map((s) => <span key={s.code}>{box(SHIFT_STYLE[s.type], `${s.code} ${s.name ?? ""} ${shiftTimes(s.segments)}`)}</span>)}
        {box(SHIFT_STYLE.LEAVE, t("leave"))}
        {box("border-emerald-200 bg-emerald-100", t("rotate"))}
        {box("border-2 border-red-600", t("blocked"))}
        {box("border-2 border-orange-400", t("warning"))}
        {teamMode && box("border-2 border-violet-500", t("swapped"))}
        {teamMode && box("border-2 border-amber-600", t("exception"))}
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sky-500" aria-hidden="true" />{t("changed")}</span>
      </div>
      <p>{t(mode === "week" ? "weekHint" : "monthHint")}</p>
    </div>
  );
}
