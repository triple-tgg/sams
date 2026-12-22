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
import { prettyDate } from "./RemoveShiftDialog";

export interface ReplaceShiftTarget {
  /** The shift already saved for this staff member on this date */
  existing: StaffTimeTableAssignment;
  /** The time table code that would replace it */
  newCode: string;
}

interface Props {
  /** The pending replacement; null keeps the dialog closed. */
  target: ReplaceShiftTarget | null;
  /** Staff name shown after the employee id, when known. */
  staffName?: string;
  isSaving: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Asks before an Assign Shift save replaces the shift a staff member already has that day. */
export default function ReplaceShiftDialog({ target, staffName, isSaving, onCancel, onConfirm }: Props) {
  const existing = target?.existing;
  return (
    <AlertDialog
      open={!!target}
      onOpenChange={(open) => {
        if (!open && !isSaving) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Replace Shift</AlertDialogTitle>
          <AlertDialogDescription className="normal-case">
            <strong>
              {existing?.employeeId}
              {staffName ? ` ${staffName}` : ""}
            </strong>{" "}
            already has <strong>{existing ? displayCode(existing) : ""}</strong> on{" "}
            <strong>{prettyDate(dateKeyOf(existing?.onDate))}</strong>. Replace it with{" "}
            <strong>{target?.newCode}</strong>?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSaving}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              onConfirm();
            }}
            disabled={isSaving}
          >
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isSaving ? "Replacing..." : "Replace"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
