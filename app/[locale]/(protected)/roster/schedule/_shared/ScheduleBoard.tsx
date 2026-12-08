"use client";

/** The Work Schedule screen: header, filters, week / month grid, summary and every dialog. */
import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Download, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DataFreshnessBadge, useRosterContext } from "@/components/roster";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { lockCells } from "@/lib/api/roster-platform/schedule/api";
import { useGrid, usePeriod, useScheduleWrite } from "@/lib/api/roster-platform/schedule/hooks";
import type { CellRef, GridCell, GridRequest, PersonRow } from "@/lib/api/roster-platform/schedule/types";
import { cellKey, changesOf, dayMonth, monthLabel, parseCellKey, parseScheduleState, rangeLabel, rangeOf, rectangle, splitByPeriod, stepRange } from "@/lib/roster/schedule/grid";
import { formatStationDateTime, stationToday } from "@/lib/roster/time";
import { EmptyState, QueryState, StatCard } from "../../flights/_shared/AssignBits";
import { useFlightNav } from "../../flights/_shared/useFlightFilter";
import { CellMenu, type MenuAction } from "./CellMenu";
import { Notice, Segmented, StatusBadge, useScheduleError } from "./common";
import { DayPanel } from "./DayPanel";
import { ChangeDialog, HistoryDialog, PickSwapDialog, ReplacementDialog, SwapDialog } from "./EditDialogs";
import { ExportDialog, ImportDialog } from "./FileDialogs";
import { GridLegend, RosterGrid, canSwap, type GridHandlers } from "./RosterGrid";
import { RotateDialog, TrainingDialog, useCanImport } from "./StaffDialogs";
import { SummaryView } from "./SummaryView";
import { Toolbar } from "./Toolbar";

type Open =
  | { kind: "menu"; row: PersonRow; cell: GridCell; el: HTMLElement }
  | { kind: "change"; changes: { staffId: number; date: string; shiftCode: string; rowVersion?: number }[] }
  | { kind: "swap"; a: CellRef; b: CellRef }
  | { kind: "pickSwap" | "replace" | "training" | "history"; row: PersonRow; cell: GridCell }
  | { kind: "person"; row: PersonRow }
  | { kind: "import" }
  | { kind: "export" };

export function ScheduleBoard() {
  const t = useTranslations("RosterPlatform.schedule");
  const locale = useLocale();
  const { stationCode, timezone, timeDisplay } = useRosterContext();
  const station = stationCode ?? "";
  const params = useSearchParams();
  const nav = useFlightNav();
  const showError = useScheduleError();
  const perm = useMenuPermission(MENU.ROSTER_SCHEDULE);
  const publishPerm = useMenuPermission(MENU.ROSTER_PUBLISH);
  const today = stationToday(timezone);
  const query = params.toString();
  const state = useMemo(() => parseScheduleState(new URLSearchParams(query), today), [query, today]);
  const { view, anchor, groupBy, filters } = state;
  const { from, to } = rangeOf(view, anchor);
  const mode = view === "month" ? "month" : "week";

  const req: GridRequest = { stationCode: station, from, to, versionSelector: "WORKING", groupBy, filters, include: { checkItems: mode === "week", coverage: true, hours: true } };
  const gridQuery = useGrid(req, view !== "summary");
  // Everyone at the station: names, type list and people pickers stay complete while the grid is filtered
  const baseQuery = useGrid({ ...req, groupBy: "PERSON", filters: {} });
  const grid = gridQuery.data;
  const base = baseQuery.data;
  const allRows = useMemo(() => base?.groups.flatMap((g) => g.rows) ?? [], [base]);
  const names = useMemo(() => new Map(allRows.map((r) => [r.staff.staffId, r.staff.shortName])), [allRows]);
  const nameOf = useCallback((id: number) => names.get(id) ?? `#${id}`, [names]);
  const types = useMemo(() => Array.from(new Set(allRows.flatMap((r) => r.staff.typeRatings))).sort(), [allRows]);
  const [teams, setTeams] = useState<{ station: string; names: Map<number, string> }>({ station: "", names: new Map() });
  if (grid && groupBy === "TEAM" && teams.station !== grid.stationCode)
    setTeams({ station: grid.stationCode, names: new Map(grid.groups.filter((g) => g.kind === "TEAM").map((g) => [Number(g.groupKey.split(":")[1]), g.label])) });
  const teamName = (id: number) => (teams.station === station ? (teams.names.get(id) ?? "") : "");

  const [open, setOpen] = useState<Open | null>(null);
  const [multi, setMulti] = useState(false);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [last, setLast] = useState<string | null>(null);
  const [setTo, setSetTo] = useState("");
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const [panelClosed, setPanelClosed] = useState(false);
  const close = useCallback(() => setOpen(null), []);
  const clear = () => {
    setSelection(new Set());
    setLast(null);
    setSetTo("");
  };
  // A selection belongs to one station and one set of dates
  const scope = `${station}|${from}|${view}`;
  const [scopeOf, setScopeOf] = useState(scope);
  if (scopeOf !== scope) {
    setScopeOf(scope);
    clear();
    setMulti(false);
    setOpen(null);
  }

  const days = useMemo(() => grid?.days ?? [], [grid]);
  const dayOf = useCallback((date: string) => days.find((d) => d.date === date), [days]);
  const periods = grid?.periods ?? base?.periods ?? [];
  const mainPeriod = periods.find((p) => days.find((d) => d.date === today)?.periodId === p.periodId) ?? periods[0] ?? null;
  const detail = usePeriod(mainPeriod?.periodId);
  const me = detail.data?.myPermissions;
  const draft = periods.find((p) => p.status === "DRAFT") ?? null;
  const canImport = useCanImport(draft?.periodId ?? null);
  const editable = perm.canEdit && !!grid?.groups.some((g) => g.rows.some((r) => r.cells.some((c) => c.editable)));

  const inRange = (d: string | null): d is string => !!d && d >= from && d <= to;
  const selectedDay = view !== "month" || panelClosed ? null : inRange(pickedDay) ? pickedDay : groupBy === "TEAM" ? (inRange(today) ? today : from) : null;

  const rowsRef = grid?.groups;
  const handlers = useMemo<GridHandlers>(
    () => ({
      nameOf,
      onPerson: (row) => setOpen({ kind: "person", row }),
      onDay: (date) => {
        if (view === "month") {
          setPickedDay(date);
          setPanelClosed(false);
        } else nav({ view: "month", from: date });
      },
      onSwap: (a, b) => {
        const version = (x: { staffId: number; date: string }) => rowsRef?.flatMap((g) => g.rows).find((r) => r.staff.staffId === x.staffId)?.cells.find((c) => c.date === x.date)?.rowVersion;
        setOpen({ kind: "swap", a: { ...a, rowVersion: version(a) }, b: { ...b, rowVersion: version(b) } });
      },
      onCell: (row, cell, el, shift) => {
        if (multi) {
          const k = cellKey(row.staff.staffId, cell.date);
          const rows = rowsRef?.flatMap((g) => g.rows) ?? [];
          const ok = (key: string) => {
            const { staffId, date } = parseCellKey(key);
            const c = rows.find((r) => r.staff.staffId === staffId)?.cells.find((x) => x.date === date);
            return !!c && canSwap(c);
          };
          if (!ok(k)) return;
          if (shift && last) {
            const add = rectangle(last, k, rows.map((r) => r.staff.staffId), days.map((d) => d.date)).filter(ok);
            setSelection((s) => new Set([...Array.from(s), ...add]));
          } else
            setSelection((s) => {
              const n = new Set(s);
              if (!n.delete(k)) n.add(k);
              return n;
            });
          setLast(k);
        } else if (mode === "month") nav({ view: null, from: cell.date });
        else setOpen({ kind: "menu", row, cell, el });
      },
    }),
    [nameOf, view, mode, multi, last, nav, rowsRef, days],
  );

  const lock = useScheduleWrite(async (on: boolean) => {
    const cells = Array.from(selection).map(parseCellKey);
    for (const g of splitByPeriod(cells, days)) await lockCells(g.periodId, { lock: on, cells: g.items });
  });
  const runLock = (on: boolean) => lock.mutate(on, { onSuccess: () => { toast.success(t("multi.done")); clear(); }, onError: showError });
  const onMenu = (o: Extract<Open, { kind: "menu" }>, a: MenuAction) => {
    const { row, cell } = o;
    if (a.kind === "change") setOpen({ kind: "change", changes: [{ staffId: row.staff.staffId, date: cell.date, shiftCode: a.shiftCode, rowVersion: cell.rowVersion }] });
    else setOpen({ kind: a.kind === "swap" ? "pickSwap" : a.kind, row, cell });
  };
  const ownCount = base?.groups.filter((g) => g.countsInHeadcount).reduce((n, g) => n + g.memberCount, 0) ?? 0;
  const inCount = base?.groups.filter((g) => !g.countsInHeadcount).reduce((n, g) => n + g.memberCount, 0) ?? 0;
  const withPeriod = open && "cell" in open ? dayOf(open.cell.date) : undefined;
  const swapDay = open?.kind === "swap" ? dayOf(open.a.date) : undefined;
  const hasFilter = Object.keys(filters).length > 0;
  const firstShort = grid?.coverage.find((c) => c.status !== "OK")?.date;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {periods.map((p) => <StatusBadge key={p.periodId} status={p.status} version={p.currentVersion} />)}
        {mainPeriod && <span className="text-xs text-muted-foreground">{t("header.edited", { time: formatStationDateTime(mainPeriod.workingVersionUpdatedAt, timezone, timeDisplay, "DD-MMM HH:mm") })}</span>}
        {base && <DataFreshnessBadge syncedAt={base.sync.humanOsLeaveSyncedAt} sourceLabel={t("header.leaveSource")} timezone={timezone} timeDisplay={timeDisplay} />}
        {inCount > 0 && <span className="text-xs font-medium text-emerald-800">{t("header.rotatedIn", { own: ownCount, in: inCount, total: ownCount + inCount })}</span>}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Segmented label={t("header.view")} value={view} onChange={(v) => nav({ view: v === "week" ? null : v })} options={(["week", "month", "summary"] as const).map((v) => ({ value: v, label: t(`views.${v}`) }))} />
          <div className="flex items-center gap-1">
            <button type="button" aria-label={t("header.prev")} onClick={() => nav({ from: stepRange(view, anchor, -1) })} className="rounded-md border border-border p-2 hover:bg-muted"><ChevronLeft className="h-4 w-4" /></button>
            <span className="min-w-36 text-center text-sm font-semibold">{view === "week" ? rangeLabel(from, to) : monthLabel(from)}</span>
            <button type="button" aria-label={t("header.next")} onClick={() => nav({ from: stepRange(view, anchor, 1) })} className="rounded-md border border-border p-2 hover:bg-muted"><ChevronRight className="h-4 w-4" /></button>
            <Button type="button" size="md" variant="outline" color="secondary" onClick={() => nav({ from: null })}>{t("header.today")}</Button>
          </div>
          {perm.canExport && (
            <Button type="button" size="md" variant="outline" onClick={() => setOpen({ kind: "export" })}><Download className="mr-1 h-4 w-4" aria-hidden="true" />{t("header.export")}</Button>
          )}
          {publishPerm.canView && mainPeriod && (
            <Link href={`/${locale}/roster/publish?station=${station}&periodId=${mainPeriod.periodId}`} className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">
              <Send className="mr-1 h-4 w-4" aria-hidden="true" />
              {me?.canApprove ? t("header.review") : t("header.publish")}
            </Link>
          )}
        </div>
      </div>

      <Toolbar
        state={state}
        nav={nav}
        types={types}
        dutyDate={inRange(pickedDay) ? pickedDay : inRange(today) ? today : from}
        multi={multi}
        onMulti={editable && view !== "summary" ? () => { setMulti((m) => !m); clear(); } : undefined}
        onImport={perm.canEdit && canImport && view !== "summary" ? () => setOpen({ kind: "import" }) : undefined}
      />

      {view === "summary" ? (
        <SummaryView key={`${station}${from}`} state={state} onRange={(d) => nav({ view: null, from: d })} />
      ) : !grid ? (
        <QueryState isError={gridQuery.isError} onRetry={() => void gridQuery.refetch()} rows={10} />
      ) : (
        <>
          {gridQuery.isError && <Notice tone="warn">{t("notice.refreshFailed")}</Notice>}
          {periods.some((p) => p.status === "IN_REVIEW" || p.status === "APPROVED") && <Notice>{t("notice.locked")}</Notice>}
          {days.some((d) => d.isFrozen) && <Notice>{t("notice.frozen")}</Notice>}
          {periods.some((p) => p.status === "PUBLISHED") && editable && <Notice>{t("notice.published", { version: periods.find((p) => p.status === "PUBLISHED")!.publishedVersion ?? 1 })}</Notice>}
          {grid.integrationPhase === "HUMAN_OS_MASTER" && <p className="text-xs text-muted-foreground">{t("notice.phase1")}</p>}
          {!periods.length ? (
            <EmptyState
              action={publishPerm.canView ? <Link href={`/${locale}/roster/publish?station=${station}&month=${from.slice(0, 7)}`} className="font-medium text-primary hover:underline">{t("empty.create")}</Link> : undefined}
            >
              {t("empty.noPeriod")}
            </EmptyState>
          ) : !grid.groups.length ? (
            <EmptyState action={hasFilter ? <Button type="button" size="sm" variant="outline" onClick={() => nav({ pos: null, types: null, q: null, onDuty: null })}>{t("empty.clear")}</Button> : undefined}>{t("empty.noStaff")}</EmptyState>
          ) : (
            <>
              {mode === "month" && (
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                  <StatCard label={t("kpi.shifts")} value={grid.kpis.assignedShiftCount}>{t("kpi.staff", { count: grid.kpis.staffCount })}</StatCard>
                  <StatCard label={t("kpi.below")} value={grid.kpis.belowMinimumCount} tone={grid.kpis.belowMinimumCount ? "bad" : undefined} onClick={firstShort ? () => handlers.onDay(firstShort) : undefined} />
                  <StatCard label={t("kpi.holidays")} value={grid.kpis.holidays.length}>{grid.kpis.holidays.map(dayMonth).join(" · ")}</StatCard>
                  <StatCard label={t("kpi.qualifications")} value={grid.kpis.qualificationIssueStaffCount} tone={grid.kpis.qualificationIssueStaffCount ? "warn" : undefined} />
                </div>
              )}
              <div className={cn("grid items-start gap-3", selectedDay && "xl:grid-cols-[minmax(0,1fr)_320px]", gridQuery.isPlaceholderData && "opacity-60")}>
                <RosterGrid grid={grid} mode={mode} teamMode={groupBy === "TEAM"} multi={multi} editable={editable} selection={selection} selectedDay={selectedDay} today={today} handlers={handlers} />
                {selectedDay && (
                  <DayPanel
                    station={station}
                    date={selectedDay}
                    shifts={grid.shiftCodes}
                    teamName={teamName}
                    nameOf={nameOf}
                    canEdit={editable}
                    onApply={(changes) => setOpen({ kind: "change", changes })}
                    onClose={() => { setPickedDay(null); setPanelClosed(true); }}
                  />
                )}
              </div>
              {grid.openShifts.map((o) => (
                <Link key={o.requestId} href={`/${locale}/roster/requests?station=${station}&type=OPEN_SHIFT`} className="inline-block rounded-md border border-dashed border-orange-400 px-3 py-1.5 text-sm font-medium text-orange-800 hover:bg-orange-50">
                  {t("openShift", { date: dayMonth(o.date), code: o.shiftCode, what: o.requirement })}
                </Link>
              ))}
              <GridLegend shifts={grid.shiftCodes} mode={mode} teamMode={groupBy === "TEAM"} />
            </>
          )}
        </>
      )}

      {multi && (
        <div className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-fit max-w-[95vw] flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 shadow-lg" role="toolbar" aria-label={t("toolbar.multi")}>
          <span className="text-sm font-semibold">{t("multi.selected", { count: selection.size })}</span>
          <select
            aria-label={t("multi.setTo")}
            value={setTo}
            disabled={!selection.size}
            onChange={(e) => {
              setSetTo("");
              if (e.target.value) setOpen({ kind: "change", changes: changesOf(Array.from(selection), e.target.value) });
            }}
            className="h-8 rounded-md border border-border bg-card px-2 text-sm"
          >
            <option value="">{t("multi.setTo")}</option>
            {grid?.shiftCodes.filter((s) => s.type !== "LEAVE" && s.type !== "TRAINING").map((s) => <option key={s.code} value={s.code}>{s.name ?? s.code}</option>)}
          </select>
          {periods.every((p) => p.status === "DRAFT") && (
            <>
              <Button type="button" size="sm" variant="outline" disabled={!selection.size || lock.isPending} onClick={() => runLock(true)}>{t("multi.lock")}</Button>
              <Button type="button" size="sm" variant="outline" disabled={!selection.size || lock.isPending} onClick={() => runLock(false)}>{t("multi.unlock")}</Button>
            </>
          )}
          <Button type="button" size="sm" variant="outline" color="secondary" onClick={clear}>{t("multi.clear")}</Button>
          <Button type="button" size="sm" onClick={() => { clear(); setMulti(false); }}>{t("multi.close")}</Button>
        </div>
      )}

      {open?.kind === "menu" && withPeriod && <CellMenu anchor={open.el} row={open.row} cell={open.cell} day={withPeriod} shifts={grid?.shiftCodes ?? []} canEditMenu={perm.canEdit} onAction={(a) => onMenu(open, a)} onClose={close} />}
      {open?.kind === "change" && <ChangeDialog pending={{ days, changes: open.changes }} rows={allRows} nameOf={nameOf} onClose={(saved) => { close(); if (saved) clear(); }} />}
      {open?.kind === "pickSwap" && (
        <PickSwapDialog
          row={open.row}
          date={open.cell.date}
          rows={allRows.filter((r) => r.staff.staffId !== open.row.staff.staffId)}
          onClose={close}
          onPick={(r) => handlers.onSwap({ staffId: open.row.staff.staffId, date: open.cell.date }, { staffId: r.staff.staffId, date: open.cell.date })}
        />
      )}
      {open?.kind === "swap" && swapDay?.periodId && <SwapDialog periodId={swapDay.periodId} versionNo={swapDay.versionNo ?? 1} a={open.a} b={open.b} nameOf={nameOf} onClose={close} />}
      {open?.kind === "replace" && withPeriod?.periodId && <ReplacementDialog periodId={withPeriod.periodId} row={open.row} date={open.cell.date} onClose={close} onPick={(changes) => setOpen({ kind: "change", changes })} />}
      {open?.kind === "training" && withPeriod?.periodId && <TrainingDialog periodId={withPeriod.periodId} row={open.row} date={open.cell.date} rows={allRows} nameOf={nameOf} onClose={close} />}
      {open?.kind === "history" && withPeriod?.periodId && <HistoryDialog periodId={withPeriod.periodId} row={open.row} date={open.cell.date} onClose={close} />}
      {open?.kind === "person" && <RotateDialog row={open.row} date={inRange(today) ? today : from} canEdit={perm.canEdit} nameOf={nameOf} onClose={close} />}
      {open?.kind === "import" && draft && <ImportDialog periodId={draft.periodId} versionNo={draft.currentVersion} sample={{ employeeNo: allRows[0]?.staff.employeeNo ?? "E0001", date: days.find((d) => d.periodId === draft.periodId)?.date ?? from }} nameOf={nameOf} onClose={close} />}
      {open?.kind === "export" && <ExportDialog from={from} to={to} groupBy={groupBy} positions={filters.positions ?? []} period={mainPeriod} initial={view === "summary" ? "PERSON_SUMMARY" : "ROSTER"} onClose={close} />}
    </div>
  );
}
