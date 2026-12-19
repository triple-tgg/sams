"use client";

import { useState } from "react";
import { Clock, Loader2, Moon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  WEEK_DAYS,
  isOvernight,
  suggestWorkingHours,
  toTimeInput,
  type StaffTimeTable,
  type StaffTimeTableFields,
} from "@/lib/api/master/staff-time-table";
import { formatDateTime } from "../_components/CodeNameMasterFormDialog";

type Props = {
  mode: "add" | "edit" | "view";
  item?: StaffTimeTable | null;
  isSaving?: boolean;
  /** Codes used by other rows (upper-case), for the duplicate check */
  existingCodes: string[];
  onClose: () => void;
  onSubmit?: (values: StaffTimeTableFields) => void;
};

const initialValues = (item?: StaffTimeTable | null): StaffTimeTableFields => ({
  code: item?.code ?? "",
  name: item?.name ?? "",
  validCheckInTime: toTimeInput(item?.validCheckInTime),
  validCheckOutTime: toTimeInput(item?.validCheckOutTime),
  startRestTime: toTimeInput(item?.startRestTime),
  endRestTime: toTimeInput(item?.endRestTime),
  workingHour: item?.workingHour ?? 0,
  allowLateMin: item?.allowLateMin ?? 0,
  allowEarlyMin: item?.allowEarlyMin ?? 0,
  isWorkOnMonday: item?.isWorkOnMonday ?? true,
  isWorkOnTuesday: item?.isWorkOnTuesday ?? true,
  isWorkOnWednesday: item?.isWorkOnWednesday ?? true,
  isWorkOnThursday: item?.isWorkOnThursday ?? true,
  isWorkOnFriday: item?.isWorkOnFriday ?? true,
  isWorkOnSaturday: item?.isWorkOnSaturday ?? false,
  isWorkOnSunday: item?.isWorkOnSunday ?? false,
  isActive: item?.isActive ?? true,
});

const TimeTableFormDialog = ({ mode, item, isSaving = false, existingCodes, onClose, onSubmit }: Props) => {
  const [values, setValues] = useState(() => initialValues(item));
  const [touched, setTouched] = useState(false);
  const isView = mode === "view";
  const disabled = isView || isSaving;

  const patch = (next: Partial<StaffTimeTableFields>) => setValues((v) => ({ ...v, ...next }));

  const code = values.code.trim();
  const restCount = [values.startRestTime, values.endRestTime].filter(Boolean).length;
  const errors = {
    code: !code ? "Code is required" : existingCodes.includes(code.toUpperCase()) ? "This code is already used" : "",
    name: values.name.trim() ? "" : "Name is required",
    checkIn: values.validCheckInTime ? "" : "Check-in time is required",
    checkOut: values.validCheckOutTime ? "" : "Check-out time is required",
    rest: restCount === 1 ? "Set both rest start and rest end, or neither" : "",
    hours: values.workingHour > 0 && values.workingHour <= 24 ? "" : "Working hours must be between 0 and 24",
  };
  const hasError = Object.values(errors).some(Boolean);
  const show = (key: keyof typeof errors) =>
    touched && errors[key] ? <p className="text-xs text-destructive">{errors[key]}</p> : null;

  const overnight = isOvernight(values.validCheckInTime, values.validCheckOutTime);
  const suggested = suggestWorkingHours(
    values.validCheckInTime,
    values.validCheckOutTime,
    values.startRestTime,
    values.endRestTime
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (hasError || !onSubmit) return;
    onSubmit(values);
  };

  const numberField = (key: "allowLateMin" | "allowEarlyMin", label: string) => (
    <div className="space-y-2">
      <Label htmlFor={`tt-${key}`}>{label}</Label>
      <Input
        id={`tt-${key}`}
        type="number"
        min={0}
        value={values[key]}
        onChange={(e) => patch({ [key]: Number(e.target.value) })}
        disabled={disabled}
      />
    </div>
  );

  const title = mode === "add" ? "Add Time Table" : mode === "edit" ? "Edit Time Table" : "Time Table Details";

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-h-[80vh] flex-col">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-primary" />
          {title}
        </DialogTitle>
        <DialogDescription>A work shift: when staff check in and out, and on which days.</DialogDescription>
      </DialogHeader>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-1 py-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="tt-code">Code {!isView && <span className="text-destructive">*</span>}</Label>
            <Input
              id="tt-code"
              value={values.code}
              onChange={(e) => patch({ code: e.target.value })}
              placeholder="e.g. BKK-D"
              maxLength={20}
              disabled={disabled}
              autoFocus={!isView}
            />
            {show("code")}
          </div>
          <div className="space-y-2">
            <Label htmlFor="tt-name">Name {!isView && <span className="text-destructive">*</span>}</Label>
            <Input
              id="tt-name"
              value={values.name}
              onChange={(e) => patch({ name: e.target.value })}
              placeholder="e.g. BKK Day Shift"
              maxLength={200}
              disabled={disabled}
            />
            {show("name")}
          </div>

          <div className="space-y-2">
            <Label htmlFor="tt-in">Check-in {!isView && <span className="text-destructive">*</span>}</Label>
            <Input
              id="tt-in"
              type="time"
              value={values.validCheckInTime}
              onChange={(e) => patch({ validCheckInTime: e.target.value })}
              disabled={disabled}
            />
            {show("checkIn")}
          </div>
          <div className="space-y-2">
            <Label htmlFor="tt-out">Check-out {!isView && <span className="text-destructive">*</span>}</Label>
            <Input
              id="tt-out"
              type="time"
              value={values.validCheckOutTime}
              onChange={(e) => patch({ validCheckOutTime: e.target.value })}
              disabled={disabled}
            />
            {show("checkOut")}
            {overnight && (
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Moon className="h-3 w-3" /> Ends the next day
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="tt-rest-start">Rest Start</Label>
            <Input
              id="tt-rest-start"
              type="time"
              value={values.startRestTime ?? ""}
              onChange={(e) => patch({ startRestTime: e.target.value })}
              disabled={disabled}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tt-rest-end">Rest End</Label>
            <Input
              id="tt-rest-end"
              type="time"
              value={values.endRestTime ?? ""}
              onChange={(e) => patch({ endRestTime: e.target.value })}
              disabled={disabled}
            />
          </div>
          {touched && errors.rest && <p className="text-xs text-destructive sm:col-span-2">{errors.rest}</p>}

          <div className="space-y-2">
            <Label htmlFor="tt-hours">
              Working Hours {!isView && <span className="text-destructive">*</span>}
            </Label>
            <Input
              id="tt-hours"
              type="number"
              min={0}
              max={24}
              step={0.25}
              value={values.workingHour}
              onChange={(e) => patch({ workingHour: Number(e.target.value) })}
              disabled={disabled}
            />
            {show("hours")}
            {!isView && suggested !== null && suggested !== values.workingHour && (
              <button
                type="button"
                className="text-xs text-primary hover:underline"
                onClick={() => patch({ workingHour: suggested })}
              >
                Use {suggested} h (check-in to check-out, minus rest)
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {numberField("allowLateMin", "Late OK (min)")}
            {numberField("allowEarlyMin", "Early OK (min)")}
          </div>
        </div>

        <div className="space-y-2">
          <Label>Work Days</Label>
          <div className="flex flex-wrap gap-2">
            {WEEK_DAYS.map((d) => {
              const on = values[d.key];
              return (
                <button
                  key={d.key}
                  type="button"
                  aria-pressed={on}
                  disabled={disabled}
                  onClick={() => patch({ [d.key]: !on })}
                  className={`h-9 w-12 rounded-md border text-sm font-medium transition-colors disabled:cursor-not-allowed ${
                    on ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground"
                  }`}
                >
                  {d.short}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-md border px-4 py-3">
          <div>
            <Label htmlFor="tt-active">Active</Label>
            <p className="text-xs text-muted-foreground">Inactive time tables cannot be picked in the Shift Schedule.</p>
          </div>
          <Switch
            id="tt-active"
            checked={values.isActive}
            onCheckedChange={(checked) => patch({ isActive: checked })}
            disabled={disabled}
          />
        </div>

        {isView && item && (
          <div className="grid grid-cols-2 gap-4 border-t pt-4 text-sm">
            <div>
              <span className="text-muted-foreground">Created</span>
              <p className="font-medium">
                {formatDateTime(item.createddate)}
                {item.createdby ? ` · ${item.createdby}` : ""}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">Updated</span>
              <p className="font-medium">
                {formatDateTime(item.updateddate)}
                {item.updatedby ? ` · ${item.updatedby}` : ""}
              </p>
            </div>
          </div>
        )}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
          {isView ? "Close" : "Cancel"}
        </Button>
        {!isView && (
          <Button type="submit" disabled={isSaving}>
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === "add" ? "Add Time Table" : "Save Changes"}
          </Button>
        )}
      </DialogFooter>
    </form>
  );
};

export default TimeTableFormDialog;
