"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, Loader2, MapPin, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import OptionCombobox, {
  type IdOption,
} from "@/app/[locale]/(protected)/master-data/staff-department-mapping/components/OptionCombobox";
import {
  isOvernight,
  isTimeTableForStation,
  toTimeInput,
  type StaffTimeTable,
} from "@/lib/api/master/staff-time-table";
import {
  shiftKindOf,
  STATE_OF_KIND,
  timeTableCodeKey,
  type AssignState,
  type StaffTimeTableAssignment,
} from "@/lib/api/hr/staff-time-table-assignment";
import type { StaffOption } from "@/lib/api/hr/time-leave.hooks";

export type ShiftAssignValues = {
  employeeId: string;
  dateKey: string;
  /** The Time Table code, with a "*" in front when the day is a day off */
  timeTableCode: string;
  /** Day off ("off"), or kept from the shift being changed so a leave stays one; left out for a new work day */
  assignState?: AssignState;
};

type Props = {
  /** Staff and date are fixed when opened from a grid cell */
  employeeId?: string;
  dateKey?: string;
  existing?: StaffTimeTableAssignment | null;
  staff: StaffOption[];
  timeTables: StaffTimeTable[];
  canSave: boolean;
  canRemove: boolean;
  isSaving?: boolean;
  isRemoving?: boolean;
  onClose: () => void;
  onSave: (values: ShiftAssignValues) => void;
  onRemove: (assignment: StaffTimeTableAssignment) => void;
};

/** Day off switch: turned off for now (2026-12-23) until the staff upsert is confirmed to take "*" + code */
const DAY_OFF_ENABLED = false;

export const timeTableLabel = (t: Pick<StaffTimeTable, "code" | "validCheckInTime" | "validCheckOutTime">) =>
  `${t.code} · ${toTimeInput(t.validCheckInTime)}–${toTimeInput(t.validCheckOutTime)}${
    isOvernight(t.validCheckInTime, t.validCheckOutTime) ? " (+1)" : ""
  }`;

const ShiftAssignDialog = ({
  employeeId,
  dateKey,
  existing,
  staff,
  timeTables,
  canSave,
  canRemove,
  isSaving = false,
  isRemoving = false,
  onClose,
  onSave,
  onRemove,
}: Props) => {
  const fixed = !!employeeId && !!dateKey;
  const [staffId, setStaffId] = useState<number | null>(
    () => staff.find((s) => s.employeeId === (existing?.employeeId ?? employeeId))?.id ?? null
  );
  const [date, setDate] = useState(dateKey ?? existing?.onDate?.slice(0, 10) ?? "");
  const [timeTableId, setTimeTableId] = useState<number | null>(
    () =>
      timeTables.find((t) => !!existing && t.code?.trim().toUpperCase() === timeTableCodeKey(existing.timeTableCode))?.id ??
      null
  );
  const existingKind = existing ? shiftKindOf(existing.timeTableCode, existing.assignState) : null;
  const [dayOff, setDayOff] = useState(existingKind === "dayOff");
  const [touched, setTouched] = useState(false);
  // Time tables of other stations are hidden unless the user asks to see them
  const [showAllStations, setShowAllStations] = useState(false);

  const person = staff.find((s) => s.id === staffId);
  const station = person?.stationCode?.trim() || null;

  // Inactive time tables can't be picked, but the one already assigned stays selectable
  const activeTables = useMemo(
    () => timeTables.filter((t) => t.isActive || t.id === timeTableId),
    [timeTables, timeTableId]
  );
  const otherStationCount = activeTables.filter((t) => !isTimeTableForStation(t, station)).length;
  const options: IdOption[] = useMemo(
    () =>
      activeTables
        .filter((t) => showAllStations || t.id === timeTableId || isTimeTableForStation(t, station))
        .map((t) => ({
          id: t.id,
          label: `${timeTableLabel(t)}${t.name && t.name !== t.code ? ` — ${t.name}` : ""}${
            t.stationCode ? ` [${t.stationCode}]` : ""
          }`,
        })),
    [activeTables, showAllStations, timeTableId, station]
  );
  const staffOptions: IdOption[] = useMemo(() => staff.map((s) => ({ id: s.id, label: s.label })), [staff]);

  const table = timeTables.find((t) => t.id === timeTableId);
  const wrongStation = !!table && !isTimeTableForStation(table, station);

  const pickStaff = (id: number | null) => {
    setStaffId(id);
    // A picked time table of another station no longer fits the new staff member
    const next = staff.find((s) => s.id === id)?.stationCode ?? null;
    if (table && !showAllStations && !isTimeTableForStation(table, next)) setTimeTableId(null);
  };
  const errors = {
    staff: person?.employeeId ? "" : "Select a staff member",
    date: date ? "" : "Select a date",
    table: table?.code ? "" : "Select a time table",
  };
  const busy = isSaving || isRemoving;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (Object.values(errors).some(Boolean) || !person?.employeeId || !table?.code) return;
    // A day off is sent as "*" + code; a leave being changed stays a leave, otherwise a work day
    // While the switch is off, the code goes without a mark and a change keeps the shift's own kind
    const kind = dayOff ? "dayOff" : existingKind === "leave" ? "leave" : "work";
    onSave({
      employeeId: person.employeeId,
      dateKey: date,
      timeTableCode: dayOff && DAY_OFF_ENABLED ? `*${table.code.trim()}` : table.code,
      ...(existing || dayOff ? { assignState: STATE_OF_KIND[kind] } : {}),
    });
  };

  const fixedLabel = staff.find((s) => s.employeeId === employeeId)?.label ?? employeeId;
  const prettyDate = date
    ? new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "";

  return (
    <form onSubmit={submit} noValidate>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-primary" />
          {existing ? "Change Shift" : "Assign Shift"}
        </DialogTitle>
        <DialogDescription>
          {fixed
            ? [fixedLabel, station, prettyDate].filter(Boolean).join(" · ")
            : "Pick the staff member, the date and the time table."}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4 py-4">
        {!fixed && (
          <>
            <div className="space-y-2">
              <Label htmlFor="shift-staff">Staff</Label>
              <OptionCombobox
                id="shift-staff"
                value={staffId}
                options={staffOptions}
                placeholder="Select staff"
                disabled={busy || !!existing}
                onChange={pickStaff}
              />
              {touched && errors.staff && <p className="text-xs text-destructive">{errors.staff}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="shift-date">Date</Label>
              <Input
                id="shift-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                disabled={busy || !!existing}
              />
              {touched && errors.date && <p className="text-xs text-destructive">{errors.date}</p>}
            </div>
          </>
        )}
        <div className="space-y-2">
          <Label htmlFor="shift-table">Time Table</Label>
          <OptionCombobox
            id="shift-table"
            value={timeTableId}
            options={options}
            fallbackLabel={existing?.timeTableCode ? `${existing.timeTableCode} (not in Time Tables)` : undefined}
            placeholder="Select time table"
            disabled={busy || !canSave}
            onChange={setTimeTableId}
          />
          {touched && errors.table && <p className="text-xs text-destructive">{errors.table}</p>}
          {table && (
            <p className="text-xs text-muted-foreground">
              {table.workingHour} h
              {table.startRestTime && table.endRestTime
                ? ` · rest ${toTimeInput(table.startRestTime)}–${toTimeInput(table.endRestTime)}`
                : ""}
            </p>
          )}
          {station && (otherStationCount > 0 || showAllStations) && (
            <p className="flex items-start gap-1 text-xs text-muted-foreground">
              <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
              <span>
                {showAllStations
                  ? "Showing time tables of every station."
                  : `Showing time tables for ${station} and any station (${otherStationCount} of other stations hidden).`}{" "}
                <button
                  type="button"
                  className="text-primary hover:underline disabled:opacity-50"
                  disabled={busy || !canSave}
                  onClick={() => setShowAllStations((v) => !v)}
                >
                  {showAllStations ? `Only ${station}` : "Show all"}
                </button>
              </span>
            </p>
          )}
          {wrongStation && (
            <p className="flex items-start gap-1 text-xs text-warning">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              {table?.code} is for {table?.stationCode}; this staff member is at {station}.
            </p>
          )}
        </div>
        <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2">
          <div>
            <Label htmlFor="shift-day-off">Day off</Label>
            <p className="text-xs text-muted-foreground">
              {!DAY_OFF_ENABLED
                ? "Not available yet"
                : dayOff && table?.code
                  ? `Saved as *${table.code.trim()}`
                  : existingKind === "leave"
                    ? "Stays a leave"
                    : "Saved as a work day"}
            </p>
          </div>
          <Switch
            id="shift-day-off"
            color="destructive"
            checked={dayOff}
            onCheckedChange={setDayOff}
            disabled={!DAY_OFF_ENABLED || busy || !canSave}
          />
        </div>
      </div>

      <DialogFooter className="gap-2 sm:justify-between">
        <div>
          {existing && canRemove && (
            <Button
              type="button"
              variant="outline"
              color="destructive"
              onClick={() => onRemove(existing)}
              disabled={busy}
            >
              {isRemoving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
              Remove Shift
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            {canSave ? "Cancel" : "Close"}
          </Button>
          {canSave && (
            <Button type="submit" disabled={busy}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Shift
            </Button>
          )}
        </div>
      </DialogFooter>
    </form>
  );
};

export default ShiftAssignDialog;
