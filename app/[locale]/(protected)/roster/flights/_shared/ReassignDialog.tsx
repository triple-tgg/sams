"use client";

/**
 * Change the person on one assignment (prototype 9b, spec 01 §7.5 #28).
 * Candidates are checked as if the current person had left; the dryRun shows what happens to
 * both people's other flights before saving.
 */
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CheckResultPanel } from "@/components/roster";
import { useFlightDetail, useReassignAssignment } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { Assignment, CandidateCheck, FlightDetail, StaffRef } from "@/lib/api/roster-platform/flight-roster/types";
import { flightLabel } from "@/lib/roster/flight-roster/timeline";
import {
  CandidatePicker,
  Checking,
  EMPTY_REASON,
  ImpactList,
  QueryState,
  ReasonPicker,
  checkFromError,
  cleanReason,
  fieldClass,
  useApiErrorToast,
  useGuardedSave,
  useReasonValid,
  useRuleText,
} from "./AssignBits";

export interface ReassignDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Assignment being changed (its rowVersion is read from the flight detail) */
  assignmentId: number | null;
  /** Segment of that assignment, for the candidate search */
  segmentId: number | null;
  /** Flight of that assignment, for the header and to refresh after saving */
  flightId: number | null;
}

export function ReassignDialog({ open, onOpenChange, assignmentId, segmentId, flightId }: ReassignDialogProps) {
  const t = useTranslations("RosterPlatform.flights.reassign");
  const query = useFlightDetail(flightId, { enabled: open });
  const slot = query.data?.segments.flatMap((s) => s.slots).find((s) => s.assignment?.assignmentId === assignmentId);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto md:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {query.data ? `${flightLabel(query.data.row.flight)} · ${query.data.aircraft.registration ?? "—"} · ${query.data.aircraft.aircraftTypeCode ?? "—"}` : "…"}
          </DialogDescription>
        </DialogHeader>
        {!query.data ? (
          <QueryState isError={query.isError} onRetry={() => void query.refetch()} />
        ) : slot?.assignment && segmentId ? (
          // A new rowVersion (someone else saved) starts the form again
          <Body
            key={`${slot.assignment.assignmentId}-${slot.assignment.rowVersion}`}
            detail={query.data}
            assignment={slot.assignment}
            staff={slot.staff}
            segmentId={segmentId}
            onClose={() => onOpenChange(false)}
          />
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("gone")}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Body({
  detail,
  assignment,
  staff,
  segmentId,
  onClose,
}: {
  detail: FlightDetail;
  assignment: Assignment;
  staff: StaffRef | null;
  segmentId: number;
  onClose: () => void;
}) {
  const t = useTranslations("RosterPlatform.flights");
  const ruleText = useRuleText();
  const showError = useApiErrorToast();
  const [picked, setPicked] = useState<CandidateCheck | null>(null);
  const [reason, setReason] = useState(EMPTY_REASON);
  const [handover, setHandover] = useState("");
  const [applySuggestions, setApplySuggestions] = useState(false);
  const reasonOk = useReasonValid("REASSIGN", reason);
  const dry = useReassignAssignment();
  const save = useReassignAssignment();

  const { assignmentId, rowVersion } = assignment;
  const runDry = dry.mutate;
  useEffect(() => {
    // The reason is required by the API but does not change the check
    if (picked) runDry({ assignmentId, body: { rowVersion, newStaffId: picked.staff.staffId, reason: { code: "OTHER" }, dryRun: true } });
  }, [picked, assignmentId, rowVersion, runDry]);

  const check = dry.data?.checkResult ?? checkFromError(dry.error);
  const impacts = dry.data?.impacts ?? [];
  const needsHandover = impacts.some((i) => i.effect === "HANDOVER_REQUIRED");
  const hasSuggestion = impacts.some((i) => i.suggestion);
  const currentName = staff?.shortName ?? `#${assignment.staffId}`;
  const problem = detail.segments.flatMap((s) => s.slots).find((s) => s.assignment?.assignmentId === assignmentId)?.warnings[0];

  const { action, start, dialog } = useGuardedSave(
    check,
    (overrideReasons) =>
      picked &&
      save.mutate(
        {
          assignmentId,
          body: {
            rowVersion,
            newStaffId: picked.staff.staffId,
            reason: cleanReason(reason),
            handover: handover.trim() ? { note: handover.trim() } : undefined,
            applySuggestionsForReleased: hasSuggestion && applySuggestions,
            overrideReasons,
          },
        },
        {
          onSuccess: () => {
            toast.success(t("reassign.saved"));
            onClose();
          },
          onError: showError,
        },
      ),
    save.isPending,
  );

  return (
    <>
      <div className="rounded-md border border-border p-3 text-sm">
        <p>
          <span className="text-muted-foreground">{t("reassign.current", { role: t(`role.${assignment.role}`) })}</span> <b>{currentName}</b>
        </p>
        {problem && <p className="text-xs text-amber-800">{ruleText(problem.ruleCode, problem.params)}</p>}
        <ArrowDown className="my-1 h-4 w-4 text-muted-foreground" aria-hidden="true" />
        <p>
          <span className="text-muted-foreground">{t("reassign.new", { role: t(`role.${assignment.role}`) })}</span> <b>{picked?.staff.shortName ?? "—"}</b>
        </p>
      </div>
      <CandidatePicker segmentId={segmentId} role={assignment.role} replacingAssignmentId={assignmentId} selected={picked} onSelect={setPicked} />
      {picked && (dry.isPending ? <Checking /> : <CheckResultPanel result={check} />)}
      {picked && dry.error && !check && <p className="text-sm text-red-700">{dry.error.message}</p>}
      <ImpactList
        impacts={impacts}
        staffName={(id) => (id === assignment.staffId ? currentName : id === picked?.staff.staffId ? picked.staff.shortName : `#${id}`)}
      />
      {dry.data?.noOtherFlightBecomesShort && <p className="text-sm text-emerald-700">✓ {t("assign.noOtherShort")}</p>}
      {hasSuggestion && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={applySuggestions} onChange={(e) => setApplySuggestions(e.target.checked)} className="accent-primary" />
          {t("reassign.applySuggestion", { name: currentName })}
        </label>
      )}
      <ReasonPicker context="REASSIGN" value={reason} onChange={setReason} />
      {needsHandover && (
        <label className="block space-y-1 text-sm">
          <span className="font-medium">
            {t("assign.handover")} <span className="text-red-600">*</span>
          </span>
          <input value={handover} onChange={(e) => setHandover(e.target.value)} className={fieldClass} />
        </label>
      )}
      <p className="text-xs text-muted-foreground">{t("assign.notifyHint")}</p>
      <DialogFooter>
        <Button type="button" size="md" variant="outline" color="secondary" onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button
          type="button"
          size="md"
          disabled={!picked || dry.isPending || !dry.data || !reasonOk || (needsHandover && !handover.trim()) || action === "CANNOT_SAVE" || save.isPending}
          onClick={start}
        >
          {action === "SEND_FOR_APPROVAL" ? t("assign.submitApproval") : picked ? t("reassign.confirm", { name: picked.staff.shortName }) : t("reassign.choose")}
        </Button>
      </DialogFooter>
      {dialog}
    </>
  );
}
