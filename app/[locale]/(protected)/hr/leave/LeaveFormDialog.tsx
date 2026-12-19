"use client";

import { useMemo, useState } from "react";
import { Loader2, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import OptionCombobox, {
  type IdOption,
} from "@/app/[locale]/(protected)/master-data/staff-department-mapping/components/OptionCombobox";
import { dateKeyOf } from "@/lib/api/hr/staff-time-table-assignment";
import { countLeaveDays, leaveStatusOf, type LeaveFormValues, type StaffLeave } from "@/lib/api/hr/staff-leave";
import { formatDateTime } from "@/app/[locale]/(protected)/master-data/_components/CodeNameMasterFormDialog";

type Props = {
  mode: "add" | "edit" | "view";
  item?: StaffLeave | null;
  staffOptions: IdOption[];
  leaveTypeOptions: IdOption[];
  /** Names for a view of a leave whose staff or type is not in the lists */
  staffName?: string;
  leaveTypeName?: string;
  isSaving?: boolean;
  onClose: () => void;
  onSubmit?: (values: LeaveFormValues) => void;
};

const LeaveFormDialog = ({
  mode,
  item,
  staffOptions,
  leaveTypeOptions,
  staffName,
  leaveTypeName,
  isSaving = false,
  onClose,
  onSubmit,
}: Props) => {
  const [values, setValues] = useState<LeaveFormValues>(() => ({
    staffId: item?.staffId ?? null,
    staffLeaveTypeId: item?.staffLeaveTypeId ?? null,
    startDate: dateKeyOf(item?.startDate),
    endDate: dateKeyOf(item?.endDate),
    amountDay: item?.amountDay ?? null,
    reason: item?.reason ?? "",
  }));
  // Days follow the dates until the user types a number (e.g. 0.5 for a half day)
  const [daysEdited, setDaysEdited] = useState(() => !!item);
  const [touched, setTouched] = useState(false);
  const isView = mode === "view";
  const disabled = isView || isSaving;

  const setDates = (next: Pick<Partial<LeaveFormValues>, "startDate" | "endDate">) =>
    setValues((v) => {
      const merged = { ...v, ...next };
      // A start after the end (or no end yet) moves the end to the start: one-day leave by default
      if (next.startDate && (!merged.endDate || merged.endDate < next.startDate)) merged.endDate = next.startDate;
      const days = countLeaveDays(merged.startDate, merged.endDate);
      return daysEdited ? merged : { ...merged, amountDay: days || null };
    });

  const calendarDays = countLeaveDays(values.startDate, values.endDate);
  const errors = useMemo(
    () => ({
      staff: values.staffId ? "" : "Select a staff member",
      type: values.staffLeaveTypeId ? "" : "Select a leave type",
      start: values.startDate ? "" : "Start date is required",
      end: !values.endDate
        ? "End date is required"
        : values.startDate && values.endDate < values.startDate
          ? "End date is before the start date"
          : "",
      days:
        values.amountDay == null || values.amountDay <= 0
          ? "Days must be more than 0"
          : calendarDays && values.amountDay > calendarDays
            ? `Days cannot be more than the ${calendarDays} calendar day${calendarDays === 1 ? "" : "s"} selected`
            : "",
    }),
    [values, calendarDays]
  );
  const show = (key: keyof typeof errors) =>
    touched && errors[key] ? <p className="text-xs text-destructive">{errors[key]}</p> : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (Object.values(errors).some(Boolean) || !onSubmit) return;
    onSubmit(values);
  };

  const status = leaveStatusOf(item?.staffLeaveStatusId);
  const title = mode === "add" ? "Add Leave" : mode === "edit" ? "Edit Leave" : "Leave Details";

  return (
    <form onSubmit={submit} noValidate className="flex max-h-[80vh] flex-col">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Sun className="h-5 w-5 text-primary" />
          {title}
        </DialogTitle>
        <DialogDescription>
          {mode === "add" ? "A new leave starts as Pending until it is approved." : status ? `Status: ${status.label}` : ""}
        </DialogDescription>
      </DialogHeader>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-1 py-4">
        <div className="space-y-2">
          <Label htmlFor="leave-staff">Staff {!isView && <span className="text-destructive">*</span>}</Label>
          <OptionCombobox
            id="leave-staff"
            value={values.staffId}
            options={staffOptions}
            fallbackLabel={staffName}
            placeholder={isView ? "-" : "Select staff"}
            disabled={disabled || mode === "edit"}
            onChange={(staffId) => setValues((v) => ({ ...v, staffId }))}
          />
          {show("staff")}
        </div>
        <div className="space-y-2">
          <Label htmlFor="leave-type">Leave Type {!isView && <span className="text-destructive">*</span>}</Label>
          <OptionCombobox
            id="leave-type"
            value={values.staffLeaveTypeId}
            options={leaveTypeOptions}
            fallbackLabel={leaveTypeName}
            placeholder={isView ? "-" : "Select leave type"}
            disabled={disabled}
            onChange={(staffLeaveTypeId) => setValues((v) => ({ ...v, staffLeaveTypeId }))}
          />
          {show("type")}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="leave-start">From {!isView && <span className="text-destructive">*</span>}</Label>
            <Input
              id="leave-start"
              type="date"
              value={values.startDate}
              onChange={(e) => setDates({ startDate: e.target.value })}
              disabled={disabled}
            />
            {show("start")}
          </div>
          <div className="space-y-2">
            <Label htmlFor="leave-end">To {!isView && <span className="text-destructive">*</span>}</Label>
            <Input
              id="leave-end"
              type="date"
              value={values.endDate}
              min={values.startDate || undefined}
              onChange={(e) => setDates({ endDate: e.target.value })}
              disabled={disabled}
            />
            {show("end")}
          </div>
          <div className="space-y-2">
            <Label htmlFor="leave-days">Days {!isView && <span className="text-destructive">*</span>}</Label>
            <Input
              id="leave-days"
              type="number"
              min={0.5}
              step={0.5}
              value={values.amountDay ?? ""}
              onChange={(e) => {
                setDaysEdited(true);
                setValues((v) => ({ ...v, amountDay: e.target.value === "" ? null : Number(e.target.value) }));
              }}
              disabled={disabled}
            />
            {show("days")}
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="leave-reason">Reason</Label>
          <Textarea
            id="leave-reason"
            rows={3}
            maxLength={500}
            value={values.reason}
            onChange={(e) => setValues((v) => ({ ...v, reason: e.target.value }))}
            placeholder={isView ? "-" : "Optional"}
            disabled={disabled}
          />
        </div>

        {isView && item && (
          <div className="grid grid-cols-2 gap-4 border-t pt-4 text-sm">
            <div>
              <span className="text-muted-foreground">Reviewed</span>
              <p className="font-medium">
                {item.reviewedBy ? `${item.reviewedBy} · ${formatDateTime(item.reviewedDate)}` : "-"}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">Reviewer Note</span>
              <p className="font-medium normal-case">{item.approverNote || "-"}</p>
            </div>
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
            {mode === "add" ? "Add Leave" : "Save Changes"}
          </Button>
        )}
      </DialogFooter>
    </form>
  );
};

export default LeaveFormDialog;
