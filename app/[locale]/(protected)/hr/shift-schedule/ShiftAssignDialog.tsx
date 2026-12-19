"use client";

import { useMemo, useState } from "react";
import { CalendarDays, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import OptionCombobox, {
  type IdOption,
} from "@/app/[locale]/(protected)/master-data/staff-department-mapping/components/OptionCombobox";
import { isOvernight, toTimeInput, type StaffTimeTable } from "@/lib/api/master/staff-time-table";
import type { StaffTimeTableAssignment } from "@/lib/api/hr/staff-time-table-assignment";
import type { StaffOption } from "@/lib/api/hr/time-leave.hooks";

export type ShiftAssignValues = { employeeId: string; dateKey: string; timeTableCode: string };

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
      timeTables.find((t) => t.code?.trim().toUpperCase() === existing?.timeTableCode?.trim().toUpperCase())?.id ??
      null
  );
  const [touched, setTouched] = useState(false);

  // Inactive time tables can't be picked, but the one already assigned stays selectable
  const options: IdOption[] = useMemo(
    () =>
      timeTables
        .filter((t) => t.isActive || t.id === timeTableId)
        .map((t) => ({ id: t.id, label: `${timeTableLabel(t)}${t.name && t.name !== t.code ? ` — ${t.name}` : ""}` })),
    [timeTables, timeTableId]
  );
  const staffOptions: IdOption[] = useMemo(() => staff.map((s) => ({ id: s.id, label: s.label })), [staff]);

  const person = staff.find((s) => s.id === staffId);
  const table = timeTables.find((t) => t.id === timeTableId);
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
    onSave({ employeeId: person.employeeId, dateKey: date, timeTableCode: table.code });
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
          {fixed ? `${fixedLabel} · ${prettyDate}` : "Pick the staff member, the date and the time table."}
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
                onChange={setStaffId}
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
