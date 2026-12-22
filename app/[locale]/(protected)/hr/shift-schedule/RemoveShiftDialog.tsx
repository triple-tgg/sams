"use client";

import { Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { dateKeyOf, displayCode, type StaffTimeTableAssignment } from "@/lib/api/hr/staff-time-table-assignment";

interface Props {
  /** The shift to remove; null keeps the dialog closed. */
  target: StaffTimeTableAssignment | null;
  /** Staff name shown after the employee id, when known. */
  staffName?: string;
  isRemoving: boolean;
  onCancel: () => void;
  onConfirm: (assignment: StaffTimeTableAssignment) => void;
}

export const prettyDate = (key: string) =>
  key
    ? new Date(`${key}T00:00:00`).toLocaleDateString("en-GB", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "";

/** Asks before a shift is removed; the shift is deleted only on Remove. */
export default function RemoveShiftDialog({ target, staffName, isRemoving, onCancel, onConfirm }: Props) {
  const dateKey = target ? dateKeyOf(target.onDate) : "";
  return (
    <AlertDialog
      open={!!target}
      onOpenChange={(open) => {
        if (!open && !isRemoving) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove Shift</AlertDialogTitle>
          <AlertDialogDescription className="normal-case">
            Remove this shift?{" "}
            <strong>
              {target?.employeeId}
              {staffName ? ` ${staffName}` : ""} · {prettyDate(dateKey)} · {target ? displayCode(target) : ""}
            </strong>
            . This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isRemoving}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              if (target) onConfirm(target);
            }}
            disabled={isRemoving}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {isRemoving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isRemoving ? "Removing..." : "Remove"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
