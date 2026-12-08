"use client";

/**
 * Add a person to an open slot (prototype 6 "Assign", spec 01 §7.4 #27).
 * Choose a candidate → dryRun shows the check → reasons for warnings → save.
 * APPROVAL_REQUIRED saves as pending approval.
 */
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CheckResultPanel, useRosterContext } from "@/components/roster";
import { useAddAssignment, useFlightDetail } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { AssignmentLevel, AssignmentRole, CandidateCheck } from "@/lib/api/roster-platform/flight-roster/types";
import { flightLabel } from "@/lib/roster/flight-roster/timeline";
import { stationToday, toStationDate } from "@/lib/roster/time";
import { CandidatePicker, Checking, EMPTY_REASON, ImpactList, ReasonPicker, checkFromError, cleanReason, fieldClass, useApiErrorToast, useGuardedSave } from "./AssignBits";

export interface AddPersonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Segment with the open slot */
  segmentId: number | null;
  /** Flight of the segment, for the header and to refresh after saving */
  flightId: number | null;
  /** Slot role to fill (B1 / B2 / MECH; CS_AS_MECH comes from csAsMechFallback) */
  role: AssignmentRole | null;
  /** Person already chosen in the detail panel */
  initialStaffId?: number | null;
}

const LEVELS: AssignmentLevel[] = ["FORECAST", "CONFIRMED", "ACTUAL"];

export function AddPersonDialog(props: AddPersonDialogProps) {
  const { open, onOpenChange, segmentId, flightId, role } = props;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto md:max-w-2xl">
        {segmentId && flightId && role && <Body key={`${segmentId}-${role}`} {...props} segmentId={segmentId} flightId={flightId} role={role} />}
      </DialogContent>
    </Dialog>
  );
}

function Body({
  segmentId,
  flightId,
  role,
  initialStaffId,
  onOpenChange,
}: AddPersonDialogProps & { segmentId: number; flightId: number; role: AssignmentRole }) {
  const t = useTranslations("RosterPlatform.flights");
  const { timezone } = useRosterContext();
  const showError = useApiErrorToast();
  const { data: detail } = useFlightDetail(flightId);
  const [picked, setPicked] = useState<CandidateCheck | null>(null);
  const [levelChoice, setLevel] = useState<AssignmentLevel | null>(null);
  const [reason, setReason] = useState(EMPTY_REASON);
  const dry = useAddAssignment();
  const save = useAddAssignment();

  const segment = detail?.segments.find((s) => s.segment.segmentId === segmentId)?.segment;
  // Today's work is on the floor; later days are still the planner's forecast
  const level = levelChoice ?? (segment && toStationDate(segment.startAt, timezone) > stationToday(timezone) ? "FORECAST" : "ACTUAL");

  const runDry = dry.mutate;
  useEffect(() => {
    if (picked) runDry({ segmentId, staffId: picked.staff.staffId, role: picked.role, level, dryRun: true });
  }, [picked, level, segmentId, runDry]);

  const check = dry.data?.checkResult ?? checkFromError(dry.error);
  const { action, start, dialog } = useGuardedSave(
    check,
    (overrideReasons) =>
      picked &&
      save.mutate(
        { segmentId, staffId: picked.staff.staffId, role: picked.role, level, reason: reason.code ? cleanReason(reason) : undefined, overrideReasons },
        {
          onSuccess: (res) => {
            toast.success(t(res.approvalRequestId ? "assign.sentForApproval" : "assign.saved"));
            onOpenChange(false);
          },
          onError: showError,
        },
      ),
    save.isPending,
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("addPerson.title")}</DialogTitle>
        <DialogDescription>
          {detail ? flightLabel(detail.row.flight) : "…"} · {t(`role.${role}`)}
        </DialogDescription>
      </DialogHeader>
      <CandidatePicker segmentId={segmentId} role={role} selected={picked} onSelect={setPicked} initialStaffId={initialStaffId} />
      {picked && (dry.isPending ? <Checking /> : <CheckResultPanel result={check} />)}
      {picked && dry.error && !check && <p className="text-sm text-red-700">{dry.error.message}</p>}
      {dry.data && <ImpactList impacts={dry.data.impacts} staffName={(id) => (id === picked?.staff.staffId ? picked.staff.shortName : `#${id}`)} />}
      <label className="block space-y-1 text-sm">
        <span className="font-medium">{t("addPerson.level")}</span>
        <select value={level} onChange={(e) => setLevel(e.target.value as AssignmentLevel)} className={fieldClass}>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {t(`level.${l}`)}
            </option>
          ))}
        </select>
      </label>
      <ReasonPicker context="ASSIGN" value={reason} onChange={setReason} optional />
      <DialogFooter>
        <Button type="button" size="md" variant="outline" color="secondary" onClick={() => onOpenChange(false)}>
          {t("cancel")}
        </Button>
        <Button type="button" size="md" disabled={!picked || dry.isPending || !dry.data || action === "CANNOT_SAVE" || save.isPending} onClick={start}>
          {action === "SEND_FOR_APPROVAL" ? t("assign.submitApproval") : picked ? t("addPerson.confirm", { name: picked.staff.shortName }) : t("addPerson.choose")}
        </Button>
      </DialogFooter>
      {dialog}
    </>
  );
}
