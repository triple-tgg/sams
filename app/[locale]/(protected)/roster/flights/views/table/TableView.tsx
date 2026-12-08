"use client";

/**
 * Real-time table (prototype 9): Awaiting THF, On ground, Arriving. Refreshes every minute.
 * Order, phase and staffing come from the server.
 */
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { Fragment, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeftRight, ChevronDown, ChevronRight, Download, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DataFreshnessBadge, useRosterAccess, useRosterContext } from "@/components/roster";
import { useRealtimeBoard } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { FlightPhase, FlightRow, ShortRole } from "@/lib/api/roster-platform/flight-roster/types";
import { assigneesBySegment, flightLabel } from "@/lib/roster/flight-roster/timeline";
import { addDays } from "@/lib/roster/flight-roster/filterQuery";
import { formatDuration, formatStationDateTime, stationToday } from "@/lib/roster/time";
import {
  AircraftTypeSwatch,
  AttachThfDialog,
  EditFlightDialog,
  EmptyState,
  FlagChips,
  QueryState,
  ReassignDialog,
  StaffChip,
  SwapDialog,
  TimeCell,
  useExport,
  useFlightSelection,
  type FlightViewProps,
} from "../../_shared";

const GROUP_CLASS: Record<FlightPhase, string> = {
  AWAITING_THF: "bg-orange-50 text-orange-900",
  ON_GROUND: "bg-blue-50 text-blue-900",
  INCOMING: "bg-muted text-foreground",
  COMPLETED: "bg-emerald-50 text-emerald-900",
};
const COLUMNS = ["flight", "reg", "type", "sta", "eta", "departure", "toGo", "work", "cs", "mech", "thf"] as const;

interface RowActions {
  canAssign: boolean;
  canEdit: boolean;
  canThf: boolean;
  swapMode: boolean;
  selected: number[];
  onSelect: (flightId: number) => void;
  onEdit: (flightId: number) => void;
  onThf: (flightId: number) => void;
  onReassign: (t: { assignmentId: number; segmentId: number; flightId: number }) => void;
  onOpen: (flightId: number) => void;
}

export function TableView({ filter, onFilterChange }: FlightViewProps) {
  const t = useTranslations("RosterPlatform.flights");
  const { timezone, timeDisplay } = useRosterContext();
  const access = useRosterAccess();
  const { canEdit } = useMenuPermission(MENU.FLIGHT_ROSTER);
  const { openFlight } = useFlightSelection();
  const exporter = useExport("TABLE");
  const [showCompleted, setShowCompleted] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [swapMode, setSwapMode] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [swapOpen, setSwapOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [thfId, setThfId] = useState<number | null>(null);
  const [reassign, setReassign] = useState<{ assignmentId: number; segmentId: number; flightId: number } | null>(null);

  const query = useRealtimeBoard({ filter, range: filter.dateFrom === stationToday(timezone) ? "TODAY" : "CUSTOM", includeCompleted: showCompleted, includeNextDaySummary: true });
  const nextDate = addDays(filter.dateFrom, 1);
  const next = useRealtimeBoard(
    { filter: { ...filter, dateFrom: nextDate, dateTo: nextDate }, range: "CUSTOM", includeCompleted: false, includeNextDaySummary: false },
    { enabled: showNext },
  );
  const data = query.data;
  if (!data) return <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={10} />;

  const canAssign = canEdit && access.can("ASSIGNMENT_EDIT");
  const actions: RowActions = {
    canAssign,
    canEdit: canEdit && access.can("FLIGHT_STATUS_EDIT"),
    // Planners do not attach THFs (spec §4)
    canThf: canEdit && (access.can("THF_ATTACH") || access.hasRole("STATION_MANAGER") || access.hasRole("SHIFT_LEAD")),
    swapMode,
    selected,
    onSelect: (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id].slice(-2))),
    onEdit: setEditId,
    onThf: setThfId,
    onReassign: setReassign,
    onOpen: openFlight,
  };
  const toggleShort = (r: ShortRole) => onFilterChange({ shortRoles: filter.shortRoles.includes(r) ? filter.shortRoles.filter((x) => x !== r) : [...filter.shortRoles, r] });
  const toggleThf = () => onFilterChange({ phases: filter.phases.includes("AWAITING_THF") ? [] : ["AWAITING_THF"] });
  const colSpan = COLUMNS.length + 1 + (swapMode ? 1 : 0);
  const total = data.completed.count + data.groups.reduce((n, g) => n + g.rows.length, 0);
  // Rows of tomorrow's board that are not already listed today (night stops appear on both days)
  const todayIds = new Set(data.groups.flatMap((g) => g.rows.map((r) => r.flight.flightId)));
  const nextRows = next.data?.groups.flatMap((g) => g.rows).filter((r) => !todayIds.has(r.flight.flightId)) ?? [];

  const chip = (active: boolean, tone: string) => cn("h-8 rounded-full border px-3 text-xs font-semibold", tone, active && "ring-2 ring-primary/40");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={filter.shortRoles.includes("CS")} onClick={() => toggleShort("CS")} className={chip(filter.shortRoles.includes("CS"), "border-red-300 text-red-700")}>
          {t("filter.shortChip.CS", { count: data.chips.shortCs })}
        </button>
        <button type="button" aria-pressed={filter.shortRoles.includes("MECH")} onClick={() => toggleShort("MECH")} className={chip(filter.shortRoles.includes("MECH"), "border-orange-300 text-orange-700")}>
          {t("filter.shortChip.MECH", { count: data.chips.shortMech })}
        </button>
        <button type="button" aria-pressed={filter.phases.includes("AWAITING_THF")} onClick={toggleThf} className={chip(filter.phases.includes("AWAITING_THF"), "border-amber-300 text-amber-800")}>
          {t("phase.AWAITING_THF")} {data.chips.awaitingThf}
        </button>
        <DataFreshnessBadge syncedAt={data.aogSyncedAt} sourceLabel={t("source.schedule")} timezone={timezone} timeDisplay={timeDisplay} />
        <span className="text-xs text-muted-foreground">{t("table.updated", { time: formatStationDateTime(data.serverNow, timezone, timeDisplay, "HH:mm") })}</span>
        <div className="ml-auto flex flex-wrap gap-2">
          {canAssign &&
            (swapMode ? (
              <>
                <Button type="button" size="md" disabled={selected.length !== 2} onClick={() => setSwapOpen(true)}>
                  {t("table.swapSelected", { count: selected.length })}
                </Button>
                <Button
                  type="button"
                  size="md"
                  variant="outline"
                  color="secondary"
                  onClick={() => {
                    setSwapMode(false);
                    setSelected([]);
                  }}
                >
                  {t("cancel")}
                </Button>
              </>
            ) : (
              <Button type="button" size="md" variant="outline" onClick={() => setSwapMode(true)}>
                <ArrowLeftRight className="mr-1 h-4 w-4" aria-hidden="true" />
                {t("table.swap")}
              </Button>
            ))}
          {exporter.canExport && (
            <Button type="button" size="md" variant="outline" disabled={exporter.isPending} onClick={() => exporter.run(filter)}>
              <Download className="mr-1 h-4 w-4" aria-hidden="true" />
              {t("export")}
            </Button>
          )}
        </div>
      </div>

      {total === 0 ? (
        <EmptyState>{t("empty")}</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[1100px] text-sm">
            <thead className="bg-muted/50 text-left text-[11px] uppercase text-muted-foreground">
              <tr>
                {swapMode && <th className="w-8 px-2 py-2" />}
                {COLUMNS.map((c) => (
                  <th key={c} className="whitespace-nowrap px-2 py-2 font-semibold">
                    {t(`col.${c}`)}
                  </th>
                ))}
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              <tr className={GROUP_CLASS.COMPLETED}>
                <td colSpan={colSpan} className="px-3 py-1.5 text-xs">
                  <b>✓ {t("table.completed", { count: data.completed.count })}</b>{" "}
                  <button type="button" className="font-medium text-primary hover:underline" onClick={() => setShowCompleted((v) => !v)}>
                    {showCompleted ? t("table.hide") : t("table.show")}
                  </button>
                </td>
              </tr>
              {showCompleted && data.completed.rows.map((r) => <Row key={r.flight.flightId} row={r} a={actions} />)}
              {data.groups.map((g) =>
                // An empty group is hidden, except arrivals, which says there are no more
                g.rows.length === 0 && g.phase !== "INCOMING" ? null : (
                  <Fragment key={g.phase}>
                    <tr className={GROUP_CLASS[g.phase]}>
                      <td colSpan={colSpan} className="px-3 py-1.5 text-xs">
                        <b>
                          {t(`table.group.${g.phase}`)} · {g.rows.length}
                        </b>{" "}
                        · {t(`table.sorted.${g.sortedBy}`)}
                      </td>
                    </tr>
                    {g.rows.map((r) => (
                      <Row key={r.flight.flightId} row={r} a={actions} />
                    ))}
                    {g.rows.length === 0 && (
                      <tr>
                        <td colSpan={colSpan} className="px-3 py-3 text-center text-xs text-muted-foreground">
                          {t("table.noArrivals")}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ),
              )}
              {data.nextDay && (
                <>
                  <tr className="bg-muted/60">
                    <td colSpan={colSpan} className="px-3 py-1.5 text-xs">
                      <button type="button" aria-expanded={showNext} onClick={() => setShowNext((v) => !v)} className="inline-flex items-center gap-1">
                        {showNext ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                        <b>{formatStationDateTime(`${data.nextDay.date}T12:00:00Z`, "UTC", "UTC", "ddd D MMM")}</b> · {t("week.dayFlights", { count: data.nextDay.flights })} ·{" "}
                        <span className="font-semibold text-red-700">{t("week.dayShort", { cs: data.nextDay.shortCs, mech: data.nextDay.shortMech })}</span>
                      </button>
                    </td>
                  </tr>
                  {showNext && nextRows.map((r) => <Row key={`next-${r.flight.flightId}`} row={r} a={actions} />)}
                  {showNext && !next.data && (
                    <tr>
                      <td colSpan={colSpan} className="p-2">
                        <QueryState isError={next.isError} onRetry={() => void next.refetch()} rows={3} />
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t("table.footnote")}</p>

      <EditFlightDialog flightId={editId} onClose={() => setEditId(null)} />
      <AttachThfDialog flightId={thfId} onClose={() => setThfId(null)} />
      <ReassignDialog
        open={!!reassign}
        onOpenChange={(o) => !o && setReassign(null)}
        assignmentId={reassign?.assignmentId ?? null}
        segmentId={reassign?.segmentId ?? null}
        flightId={reassign?.flightId ?? null}
      />
      <SwapDialog
        open={swapOpen}
        onOpenChange={(o) => {
          setSwapOpen(o);
          if (!o) {
            setSelected([]);
            setSwapMode(false);
          }
        }}
        flightIdA={selected[0] ?? null}
        flightIdB={selected[1] ?? null}
      />
    </div>
  );
}

function PeopleCell({ row, group, a }: { row: FlightRow; group: "CS" | "MECH"; a: RowActions }) {
  const t = useTranslations("RosterPlatform.flights");
  const s = row.staffing;
  const need = group === "CS" ? s.cs.required : s.mech.required;
  const have = group === "CS" ? s.cs.assigned : s.mech.assigned + s.mech.csAsMech;
  if (row.flags.isCancelled || row.flags.isNotServiced) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-col items-start gap-0.5">
      {assigneesBySegment(row.assignees, group).map((seg) => (
        <div key={seg.kind} className="flex flex-wrap items-center gap-1">
          {seg.kind !== "FULL" && <span className="text-[10px] text-muted-foreground">{t(`segment.${seg.kind}`)}:</span>}
          {seg.people.map((p) => (
            <StaffChip
              key={p.assignmentId}
              staff={p.staff}
              role={p.role}
              acknowledged={p.acknowledged}
              checkSeverity={p.checkSeverity}
              level={p.level}
              onClick={a.canAssign ? () => a.onReassign({ assignmentId: p.assignmentId, segmentId: p.segmentId, flightId: row.flight.flightId }) : undefined}
            />
          ))}
        </div>
      ))}
      {have < need && (
        <button
          type="button"
          onClick={() => a.onOpen(row.flight.flightId)}
          className={cn("rounded px-1.5 text-xs font-bold hover:underline", s.status === "SHORT_BOTH" ? "bg-red-100 text-red-800" : "bg-orange-100 text-orange-800")}
        >
          {have}/{need}
        </button>
      )}
      {need === 0 && have === 0 && <span className="text-muted-foreground">—</span>}
    </div>
  );
}

function Row({ row, a }: { row: FlightRow; a: RowActions }) {
  const t = useTranslations("RosterPlatform.flights");
  const f = row.flight;
  const label = flightLabel(f);
  const isSelected = a.selected.includes(f.flightId);
  return (
    <tr className={cn("border-t border-border align-top hover:bg-muted/30", isSelected && "bg-primary/5", row.flags.isCancelled && "opacity-60")}>
      {a.swapMode && (
        <td className="px-2 py-2">
          <input type="checkbox" className="accent-primary" checked={isSelected} onChange={() => a.onSelect(f.flightId)} aria-label={t("table.select", { flight: label })} />
        </td>
      )}
      <td className="px-2 py-2">
        <button type="button" onClick={() => a.onOpen(f.flightId)} className="text-left font-semibold hover:underline">
          {label}
        </button>
        <div className="text-xs text-muted-foreground">
          {[row.routeFrom, f.stationCode, row.routeTo].filter(Boolean).join(" → ")}
          {row.stand && ` · ${t("stand", { stand: row.stand })}`}
        </div>
        <FlagChips flags={row.flags} />
      </td>
      <td className="whitespace-nowrap px-2 py-2 font-mono text-xs">{f.registration ?? "—"}</td>
      <td className="px-2 py-2">
        <AircraftTypeSwatch familyCode={row.aircraftFamilyCode} typeCode={f.aircraftTypeCodes.join(" / ")} />
        {f.engineCode && <div className="text-[10px] text-muted-foreground">{f.engineCode}</div>}
      </td>
      <td className="px-2 py-2">
        <TimeCell scheduled={f.sta} showDate={false} />
      </td>
      <td className="whitespace-nowrap px-2 py-2">
        <TimeCell estimated={f.eta} actual={f.ata} />
      </td>
      <td className="whitespace-nowrap px-2 py-2">
        <TimeCell scheduled={f.std} estimated={f.etd} actual={f.atd} />
      </td>
      <td className="whitespace-nowrap px-2 py-2 text-xs tabular-nums">{row.timeToGoMin === undefined ? "—" : formatDuration(row.timeToGoMin)}</td>
      <td className="whitespace-nowrap px-2 py-2 text-xs">{t(`workType.${f.workType}`)}</td>
      <td className="px-2 py-2">
        <PeopleCell row={row} group="CS" a={a} />
      </td>
      <td className="px-2 py-2">
        <PeopleCell row={row} group="MECH" a={a} />
      </td>
      <td className="px-2 py-2">
        {f.thfAttached ? (
          <span className="text-emerald-700">✓</span>
        ) : a.canThf && row.phase !== "INCOMING" ? (
          <Button type="button" size="sm" variant="outline" onClick={() => a.onThf(f.flightId)}>
            {t("thf.attach")}
          </Button>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className="px-2 py-2">
        {a.canEdit && (
          <button type="button" onClick={() => a.onEdit(f.flightId)} className="rounded p-1.5 text-muted-foreground hover:bg-muted" aria-label={t("table.edit", { flight: label })}>
            <Pencil className="h-4 w-4" />
          </button>
        )}
      </td>
    </tr>
  );
}
