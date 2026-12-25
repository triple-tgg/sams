"use client";

import { useState, type ReactNode } from "react";
import { ArrowRight, CalendarDays, Clock, Coffee, Loader2, MapPin, Moon, Sparkles, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  WEEK_DAYS,
  isOvernight,
  suggestWorkingHours,
  toTimeInput,
  workDaysLabel,
  type StaffTimeTable,
  type StaffTimeTableFields,
  type WorkDayKey,
} from "@/lib/api/master/staff-time-table";
import { formatDateTime } from "../_components/CodeNameMasterFormDialog";

/** Select value for "no station" (Radix Select cannot use "") */
const ANY_STATION = "__any";

const WEEKDAYS: WorkDayKey[] = ["isWorkOnMonday", "isWorkOnTuesday", "isWorkOnWednesday", "isWorkOnThursday", "isWorkOnFriday"];
const DAY_PRESETS: { label: string; days: WorkDayKey[] }[] = [
  { label: "Mon–Fri", days: WEEKDAYS },
  { label: "Every day", days: WEEK_DAYS.map((d) => d.key) },
  { label: "Clear", days: [] },
];

type Props = {
  mode: "add" | "edit" | "view";
  item?: StaffTimeTable | null;
  isSaving?: boolean;
  /** Codes used by other rows (upper-case), for the duplicate check */
  existingCodes: string[];
  /** Station codes to pick from (Master Data › Stations) */
  stationCodes: string[];
  isLoadingStations?: boolean;
  onClose: () => void;
  onSubmit?: (values: StaffTimeTableFields) => void;
};

const initialValues = (item?: StaffTimeTable | null): StaffTimeTableFields => ({
  code: item?.code ?? "",
  stationCode: item?.stationCode ?? null,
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

/** A titled group of fields */
const Section = ({ icon, title, aside, children }: { icon: ReactNode; title: string; aside?: ReactNode; children: ReactNode }) => (
  <section className="space-y-3">
    <div className="flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {icon}
        {title}
      </h3>
      {aside}
    </div>
    {children}
  </section>
);

const Req = ({ show }: { show: boolean }) => (show ? <span className="text-destructive">*</span> : null);

const TimeTableFormDialog = ({
  mode,
  item,
  isSaving = false,
  existingCodes,
  stationCodes,
  isLoadingStations = false,
  onClose,
  onSubmit,
}: Props) => {
  const [values, setValues] = useState(() => initialValues(item));
  const [touched, setTouched] = useState(false);
  // New shifts fill Working Hours from the times until the user types their own value
  const [autoHours, setAutoHours] = useState(mode === "add");
  const isView = mode === "view";
  const disabled = isView || isSaving;

  const patch = (next: Partial<StaffTimeTableFields>) =>
    setValues((v) => {
      const merged = { ...v, ...next };
      if (autoHours) {
        const s = suggestWorkingHours(
          merged.validCheckInTime,
          merged.validCheckOutTime,
          merged.startRestTime,
          merged.endRestTime
        );
        if (s !== null) merged.workingHour = s;
      }
      return merged;
    });

  const code = values.code.trim();
  const restCount = [values.startRestTime, values.endRestTime].filter(Boolean).length;
  const errors = {
    code: !code ? "Code is required" : existingCodes.includes(code.toUpperCase()) ? "This code is already used" : "",
    name: values.name.trim() ? "" : "Name is required",
    checkIn: values.validCheckInTime ? "" : "Check-in time is required",
    checkOut: values.validCheckOutTime ? "" : "Check-out time is required",
    rest: restCount === 1 ? "Set both rest start and rest end, or neither" : "",
    hours: values.workingHour > 0 && values.workingHour <= 24 ? "" : "Working hours must be more than 0 and at most 24",
  };
  const hasError = Object.values(errors).some(Boolean);
  const err = (key: keyof typeof errors) =>
    touched && errors[key] ? <p className="text-xs text-destructive">{errors[key]}</p> : null;
  const invalid = (key: keyof typeof errors) => (touched && errors[key] ? "border-destructive" : "");

  // Keep a saved station visible even if it is no longer in the stations list
  const stationOptions =
    values.stationCode && !stationCodes.includes(values.stationCode)
      ? [values.stationCode, ...stationCodes]
      : stationCodes;

  const overnight = isOvernight(values.validCheckInTime, values.validCheckOutTime);
  const suggested = suggestWorkingHours(
    values.validCheckInTime,
    values.validCheckOutTime,
    values.startRestTime,
    values.endRestTime
  );
  const hasTimes = !!values.validCheckInTime && !!values.validCheckOutTime;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (hasError || !onSubmit) return;
    onSubmit(values);
  };

  const setDays = (days: WorkDayKey[]) =>
    patch(Object.fromEntries(WEEK_DAYS.map((d) => [d.key, days.includes(d.key)])) as Partial<StaffTimeTableFields>);

  const minutesField = (key: "allowLateMin" | "allowEarlyMin", label: string, hint: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`tt-${key}`} className="whitespace-nowrap">
        {label}
      </Label>
      <div className="relative">
        <Input
          id={`tt-${key}`}
          type="number"
          min={0}
          value={values[key]}
          onChange={(e) => patch({ [key]: Number(e.target.value) })}
          disabled={disabled}
          className="pr-12 tabular-nums"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
          min
        </span>
      </div>
      <p className="text-[11px] text-muted-foreground">{hint}</p>
    </div>
  );

  const title = mode === "add" ? "Add Time Table" : mode === "edit" ? "Edit Time Table" : "Time Table Details";

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-h-[85vh] flex-col">
      <DialogHeader className="pb-1">
        <DialogTitle className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Clock className="h-4 w-4" />
          </span>
          {title}
          {isView && (
            <span
              className={cn(
                "ml-1 rounded px-2 py-0.5 text-xs font-medium",
                values.isActive ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"
              )}
            >
              {values.isActive ? "Active" : "Inactive"}
            </span>
          )}
        </DialogTitle>
        <DialogDescription>A work shift: when staff check in and out, and on which days.</DialogDescription>
      </DialogHeader>

      {/* Live summary of the shift */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-primary/20 bg-primary/5 px-4 py-2.5 text-sm">
        <span className="flex items-center gap-1.5 font-semibold tabular-nums">
          {hasTimes ? (
            <>
              {values.validCheckInTime}
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              {values.validCheckOutTime}
              {overnight && (
                <span className="inline-flex items-center gap-0.5 text-xs font-normal text-muted-foreground">
                  <Moon className="h-3 w-3" />
                  +1
                </span>
              )}
            </>
          ) : (
            <span className="font-normal text-muted-foreground">Set check-in and check-out</span>
          )}
        </span>
        <span className="text-muted-foreground">
          <span className="font-medium text-foreground tabular-nums">{values.workingHour || 0}</span> h
        </span>
        <span className="text-muted-foreground">{workDaysLabel(values)}</span>
        <span className="flex items-center gap-1 text-muted-foreground">
          <MapPin className="h-3.5 w-3.5" />
          {values.stationCode || "Any station"}
        </span>
      </div>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overflow-x-hidden px-1 py-5">
        <Section icon={<MapPin className="h-3.5 w-3.5" />} title="Shift">
          <div className="grid gap-4 sm:grid-cols-[1fr_1fr]">
            <div className="space-y-1.5">
              <Label htmlFor="tt-code">
                Code <Req show={!isView} />
              </Label>
              <Input
                id="tt-code"
                value={values.code}
                onChange={(e) => patch({ code: e.target.value })}
                placeholder="e.g. BKK-D"
                maxLength={20}
                disabled={disabled}
                autoFocus={!isView}
                className={cn("font-medium", invalid("code"))}
              />
              {err("code")}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tt-station">Station</Label>
              <Select
                value={values.stationCode || ANY_STATION}
                onValueChange={(v) => patch({ stationCode: v === ANY_STATION ? null : v })}
                disabled={disabled}
              >
                <SelectTrigger id="tt-station">
                  <SelectValue placeholder={isLoadingStations ? "Loading stations..." : "Any station"} />
                </SelectTrigger>
                <SelectContent className="max-h-[280px]">
                  <SelectItem value={ANY_STATION}>Any station</SelectItem>
                  {stationOptions.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="tt-name">
                Name <Req show={!isView} />
              </Label>
              <Input
                id="tt-name"
                value={values.name}
                onChange={(e) => patch({ name: e.target.value })}
                placeholder="e.g. BKK Day Shift"
                maxLength={200}
                disabled={disabled}
                className={invalid("name")}
              />
              {err("name")}
            </div>
          </div>
        </Section>

        <Section icon={<Clock className="h-3.5 w-3.5" />} title="Working time">
          <div className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tt-in" className="flex h-5 items-center gap-1">
                Check-in <Req show={!isView} />
              </Label>
              <Input
                id="tt-in"
                type="time"
                value={values.validCheckInTime}
                onChange={(e) => patch({ validCheckInTime: e.target.value })}
                disabled={disabled}
                className={cn("tabular-nums", invalid("checkIn"))}
              />
              {err("checkIn")}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tt-out" className="flex h-5 items-center gap-2">
                <span className="flex items-center gap-1">
                  Check-out <Req show={!isView} />
                </span>
                {overnight && (
                  <span className="inline-flex items-center gap-1 rounded bg-info/10 px-1.5 py-0.5 text-[11px] font-medium text-info">
                    <Moon className="h-3 w-3" /> Next day
                  </span>
                )}
              </Label>
              <Input
                id="tt-out"
                type="time"
                value={values.validCheckOutTime}
                onChange={(e) => patch({ validCheckOutTime: e.target.value })}
                disabled={disabled}
                className={cn("tabular-nums", invalid("checkOut"))}
              />
              {err("checkOut")}
            </div>

            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground sm:col-span-2">
              <Coffee className="h-3.5 w-3.5" />
              Rest break <span className="font-normal">(optional)</span>
              <span className="h-px flex-1 bg-border" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tt-rest-start">Rest start</Label>
              <Input
                id="tt-rest-start"
                type="time"
                value={values.startRestTime ?? ""}
                onChange={(e) => patch({ startRestTime: e.target.value })}
                disabled={disabled}
                className={cn("tabular-nums", invalid("rest"))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tt-rest-end">Rest end</Label>
              <Input
                id="tt-rest-end"
                type="time"
                value={values.endRestTime ?? ""}
                onChange={(e) => patch({ endRestTime: e.target.value })}
                disabled={disabled}
                className={cn("tabular-nums", invalid("rest"))}
              />
            </div>
            {touched && errors.rest && <p className="-mt-2 text-xs text-destructive sm:col-span-2">{errors.rest}</p>}
          </div>
        </Section>

        <Section icon={<Timer className="h-3.5 w-3.5" />} title="Hours and tolerance">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="tt-hours" className="whitespace-nowrap">
                Working hours <Req show={!isView} />
              </Label>
              <div className="relative">
                <Input
                  id="tt-hours"
                  type="number"
                  min={0}
                  max={24}
                  step={0.25}
                  value={values.workingHour}
                  onChange={(e) => {
                    setAutoHours(false);
                    setValues((v) => ({ ...v, workingHour: Number(e.target.value) }));
                  }}
                  disabled={disabled}
                  className={cn("pr-8 tabular-nums", invalid("hours"))}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  h
                </span>
              </div>
              {err("hours")}
              {!isView &&
                (autoHours ? (
                  <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Sparkles className="h-3 w-3" /> Calculated from the times
                  </p>
                ) : (
                  suggested !== null &&
                  suggested !== values.workingHour && (
                    <button
                      type="button"
                      className="flex items-center gap-1 text-[11px] text-primary hover:underline"
                      onClick={() => {
                        setAutoHours(true);
                        setValues((v) => ({ ...v, workingHour: suggested }));
                      }}
                    >
                      <Sparkles className="h-3 w-3" /> Use {suggested} h from the times
                    </button>
                  )
                ))}
            </div>
            {minutesField("allowLateMin", "Late allowed", "After check-in")}
            {minutesField("allowEarlyMin", "Early leave allowed", "Before check-out")}
          </div>
        </Section>

        <Section
          icon={<CalendarDays className="h-3.5 w-3.5" />}
          title="Work days"
          aside={
            !isView && (
              <div className="flex gap-1">
                {DAY_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    disabled={disabled}
                    onClick={() => setDays(p.days)}
                    className="rounded px-2 py-0.5 text-xs text-primary hover:bg-primary/10 disabled:opacity-50"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )
          }
        >
          <div className="grid grid-cols-7 gap-1.5">
            {WEEK_DAYS.map((d) => {
              const on = values[d.key];
              const weekend = d.key === "isWorkOnSaturday" || d.key === "isWorkOnSunday";
              return (
                <button
                  key={d.key}
                  type="button"
                  aria-pressed={on}
                  disabled={disabled}
                  onClick={() => patch({ [d.key]: !on })}
                  className={cn(
                    "h-10 rounded-md border text-sm font-medium transition-colors disabled:cursor-not-allowed",
                    on
                      ? "border-primary bg-primary text-primary-foreground"
                      : cn("bg-background hover:bg-muted", weekend ? "text-destructive/70" : "text-muted-foreground")
                  )}
                >
                  {d.short}
                </button>
              );
            })}
          </div>
        </Section>

        <div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/30 px-4 py-3">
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
              <span className="text-xs text-muted-foreground">Created</span>
              <p className="font-medium">
                {formatDateTime(item.createddate)}
                {item.createdby ? ` · ${item.createdby}` : ""}
              </p>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Updated</span>
              <p className="font-medium">
                {formatDateTime(item.updateddate)}
                {item.updatedby ? ` · ${item.updatedby}` : ""}
              </p>
            </div>
          </div>
        )}
      </div>

      <DialogFooter className="border-t pt-4">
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
