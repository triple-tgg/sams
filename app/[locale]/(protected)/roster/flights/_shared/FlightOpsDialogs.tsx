"use client";

/**
 * Dialogs that change a flight itself: edit times / status (screens/01 §7.2), attach THF (§7.3),
 * remove a person (#30), confirm a "not serviced" proposal (#21 / #22) and apply a solver proposal (#26).
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CheckResultPanel, useRosterContext } from "@/components/roster";
import {
  useApplySolverProposal,
  useAttachThf,
  useConfirmServiceProposal,
  useFlightDetail,
  useRejectServiceProposal,
  useRemoveAssignment,
  useSegmentCandidates,
  useSolverProposals,
  useThfCandidates,
  useUpdateFlightOps,
} from "@/lib/api/roster-platform/flight-roster/hooks";
import type { Assignment, FlightDetail, OpsUpdateRequest, SolverOperation, StaffRef } from "@/lib/api/roster-platform/flight-roster/types";
import { flightLabel } from "@/lib/roster/flight-roster/timeline";
import { formatStationDateTime, stationLocalToUtc } from "@/lib/roster/time";
import { cn } from "@/lib/utils";
import { Checking, EMPTY_REASON, FlightName, ImpactList, QueryState, ReasonPicker, checkFromError, cleanReason, fieldClass, useApiErrorToast, useGuardedSave, useReasonValid } from "./AssignBits";

interface FlightDialogProps {
  /** null = closed */
  flightId: number | null;
  onClose: () => void;
}

/** Dialog that loads one flight, then shows its form */
function FlightDialog({
  flightId,
  onClose,
  title,
  children,
}: FlightDialogProps & { title: string; children: (detail: FlightDetail) => ReactNode }) {
  const query = useFlightDetail(flightId);
  return (
    <Dialog open={flightId !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto md:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {query.data ? `${flightLabel(query.data.row.flight)} · ${query.data.aircraft.registration ?? "—"}` : "…"}
          </DialogDescription>
        </DialogHeader>
        {query.data ? children(query.data) : <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={3} />}
      </DialogContent>
    </Dialog>
  );
}

// ── Edit times / status ────────────────────────────────────

const TIME_FIELDS = ["eta", "ata", "etd", "atd"] as const;
const DAY_STATUSES = ["CURRENT", "PLANNING", "DISCUSSING", "CANCEL"] as const;

export function EditFlightDialog({ flightId, onClose }: FlightDialogProps) {
  const t = useTranslations("RosterPlatform.flights.edit");
  return (
    <FlightDialog flightId={flightId} onClose={onClose} title={t("title")}>
      {(d) => <EditBody key={d.rowVersion} detail={d} onClose={onClose} />}
    </FlightDialog>
  );
}

function EditBody({ detail, onClose }: { detail: FlightDetail; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.flights");
  const { stations, timezone: selectedTz, timeDisplay } = useRosterContext();
  const showError = useApiErrorToast();
  const f = detail.row.flight;
  const tz = timeDisplay === "UTC" ? "UTC" : (stations.find((s) => s.code === f.stationCode)?.timezone ?? selectedTz);
  const [initial] = useState(() =>
    Object.fromEntries(TIME_FIELDS.map((k) => [k, formatStationDateTime(f[k], tz, "LT", "YYYY-MM-DDTHH:mm")])) as Record<(typeof TIME_FIELDS)[number], string>,
  );
  const [times, setTimes] = useState(initial);
  const [status, setStatus] = useState<string>(f.airlineStatus);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState(EMPTY_REASON);
  const statusChanged = status !== f.airlineStatus;
  const reasonOk = useReasonValid("FLIGHT_STATUS", reason);
  const dry = useUpdateFlightOps();
  const save = useUpdateFlightOps();

  // Only the fields the user changed; an emptied time goes back to the AOG value
  const changes = useMemo(() => {
    const out: Partial<OpsUpdateRequest> = {};
    for (const k of TIME_FIELDS) {
      if (times[k] === initial[k]) continue;
      out[k] = times[k] ? stationLocalToUtc(times[k].slice(0, 10), times[k].slice(11, 16), tz) : null;
    }
    return out;
  }, [times, initial, tz]);
  const timesChanged = Object.keys(changes).length > 0;

  const runDry = dry.mutate;
  const resetDry = dry.reset;
  const { flightId } = f;
  const { rowVersion } = detail;
  useEffect(() => {
    resetDry();
    if (!timesChanged) return;
    const id = setTimeout(() => runDry({ flightId, body: { rowVersion, ...changes, dryRun: true } }), 500);
    return () => clearTimeout(id);
  }, [changes, timesChanged, flightId, rowVersion, runDry, resetDry]);

  const names = new Map(detail.segments.flatMap((s) => s.slots).flatMap((s) => (s.staff ? [[s.staff.staffId, s.staff.shortName] as const] : [])));
  const staffName = (id: number) => names.get(id) ?? `#${id}`;
  const dirty = timesChanged || statusChanged || !!note.trim();

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {TIME_FIELDS.map((k) => (
          <label key={k} className="space-y-1 text-sm">
            <span className="font-medium">
              {t(`edit.${k}`)} <span className="text-xs font-normal text-muted-foreground">{timeDisplay}</span>
            </span>
            <input type="datetime-local" value={times[k]} onChange={(e) => setTimes((p) => ({ ...p, [k]: e.target.value }))} className={fieldClass} />
          </label>
        ))}
      </div>
      {dry.isPending && <Checking />}
      {dry.data && (
        <div className="space-y-2">
          <CheckResultPanel result={dry.data.recheck.checkResult} staffName={staffName} />
          <ImpactList impacts={dry.data.recheck.impacts} staffName={staffName} />
        </div>
      )}
      {dry.error && <p className="text-sm text-red-700">{dry.error.message}</p>}
      <label className="block space-y-1 text-sm">
        <span className="font-medium">{t("edit.status")}</span>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={fieldClass}>
          {[...new Set<string>([f.airlineStatus, ...DAY_STATUSES])].map((s) => (
            <option key={s} value={s}>
              {t(`airlineStatus.${s}`)}
            </option>
          ))}
        </select>
      </label>
      {statusChanged && (
        <>
          <p className="text-xs text-amber-800">{t("edit.dayOnly")}</p>
          <ReasonPicker context="FLIGHT_STATUS" value={reason} onChange={setReason} />
        </>
      )}
      <label className="block space-y-1 text-sm">
        <span className="font-medium">{t("assign.note")}</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} className={fieldClass} />
      </label>
      <p className="text-xs text-muted-foreground">{t("edit.audit")}</p>
      <DialogFooter>
        <Button type="button" size="md" variant="outline" color="secondary" onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button
          type="button"
          size="md"
          disabled={!dirty || (statusChanged && !reasonOk) || !!dry.error || save.isPending}
          onClick={() =>
            save.mutate(
              {
                flightId,
                body: {
                  rowVersion,
                  ...changes,
                  ...(statusChanged ? { airlineStatusForDay: status as OpsUpdateRequest["airlineStatusForDay"], reason: cleanReason(reason) } : {}),
                  ...(note.trim() ? { note: note.trim() } : {}),
                },
              },
              {
                onSuccess: () => {
                  toast.success(t("edit.saved"));
                  onClose();
                },
                onError: showError,
              },
            )
          }
        >
          {t("save")}
        </Button>
      </DialogFooter>
    </>
  );
}

// ── Attach THF ─────────────────────────────────────────────

export function AttachThfDialog({ flightId, onClose }: FlightDialogProps) {
  const t = useTranslations("RosterPlatform.flights.thf");
  return (
    <FlightDialog flightId={flightId} onClose={onClose} title={t("title")}>
      {(d) => <ThfBody key={d.rowVersion} detail={d} onClose={onClose} />}
    </FlightDialog>
  );
}

function ThfBody({ detail, onClose }: { detail: FlightDetail; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.flights");
  const { timezone, timeDisplay } = useRosterContext();
  const showError = useApiErrorToast();
  const { flightId } = detail.row.flight;
  const query = useThfCandidates(flightId);
  const attach = useAttachThf();
  const [picked, setPicked] = useState<number | null>(null);
  const [thfNo, setThfNo] = useState("");
  const list = query.data?.candidates ?? [];
  return (
    <>
      {query.isLoading || query.isError ? (
        <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={2} />
      ) : list.length ? (
        <div className="max-h-60 space-y-1.5 overflow-y-auto">
          {list.map((c) => (
            <label key={c.lineMaintenancesId} className={cn("flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm", picked === c.lineMaintenancesId ? "border-primary bg-primary/5" : "border-border")}>
              <input
                type="radio"
                name="thf"
                className="accent-primary"
                checked={picked === c.lineMaintenancesId}
                onChange={() => {
                  setPicked(c.lineMaintenancesId);
                  setThfNo("");
                }}
              />
              <span className="font-semibold">{c.thfNo}</span>
              <span className="text-xs text-muted-foreground">
                {[c.registration, formatStationDateTime(c.createdAt, timezone, timeDisplay, "DD-MMM HH:mm"), c.thfState].filter(Boolean).join(" · ")}
              </span>
            </label>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("thf.none")}</p>
      )}
      <label className="block space-y-1 text-sm">
        <span className="font-medium">{t("thf.typed")}</span>
        <input
          value={thfNo}
          onChange={(e) => {
            setThfNo(e.target.value);
            setPicked(null);
          }}
          className={fieldClass}
        />
      </label>
      <DialogFooter>
        <Button type="button" size="md" variant="outline" color="secondary" onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button
          type="button"
          size="md"
          disabled={(!picked && !thfNo.trim()) || attach.isPending}
          onClick={() =>
            attach.mutate(
              { flightId, body: { rowVersion: detail.rowVersion, ...(picked ? { lineMaintenancesId: picked } : { thfNo: thfNo.trim() }) } },
              {
                onSuccess: () => {
                  toast.success(t("thf.saved"));
                  onClose();
                },
                onError: showError,
              },
            )
          }
        >
          {t("thf.attach")}
        </Button>
      </DialogFooter>
    </>
  );
}

// ── Remove a person ────────────────────────────────────────

export function RemovePersonDialog({ target, onClose }: { target: { assignment: Assignment; staff: StaffRef | null } | null; onClose: () => void }) {
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="md:max-w-xl">{target && <RemoveBody {...target} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function RemoveBody({ assignment, staff, onClose }: { assignment: Assignment; staff: StaffRef | null; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.flights");
  const showError = useApiErrorToast();
  const [reason, setReason] = useState(EMPTY_REASON);
  const [handover, setHandover] = useState("");
  const reasonOk = useReasonValid("REMOVE", reason);
  const dry = useRemoveAssignment();
  const save = useRemoveAssignment();
  const { assignmentId, rowVersion } = assignment;
  const name = staff?.shortName ?? `#${assignment.staffId}`;
  const runDry = dry.mutate;
  useEffect(() => {
    runDry({ assignmentId, body: { rowVersion, reason: { code: "OTHER" }, dryRun: true } });
  }, [assignmentId, rowVersion, runDry]);
  const check = dry.data?.checkResult ?? checkFromError(dry.error);
  const { action, start, dialog } = useGuardedSave(
    check,
    (overrideReasons) =>
      save.mutate(
        { assignmentId, body: { rowVersion, reason: cleanReason(reason), overrideReasons, handover: handover.trim() ? { note: handover.trim() } : undefined } },
        {
          onSuccess: () => {
            toast.success(t("remove.saved"));
            onClose();
          },
          onError: showError,
        },
      ),
    save.isPending,
  );
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("remove.title", { name })}</DialogTitle>
        <DialogDescription>
          <FlightName flightId={assignment.flightId} /> · {t(`role.${assignment.role}`)}
        </DialogDescription>
      </DialogHeader>
      {dry.isPending ? <Checking /> : check && <CheckResultPanel result={check} />}
      {dry.error && !check && <p className="text-sm text-red-700">{dry.error.message}</p>}
      <ReasonPicker context="REMOVE" value={reason} onChange={setReason} />
      <label className="block space-y-1 text-sm">
        <span className="font-medium">{t("remove.handover")}</span>
        <input value={handover} onChange={(e) => setHandover(e.target.value)} className={fieldClass} />
      </label>
      <DialogFooter>
        <Button type="button" size="md" variant="outline" color="secondary" onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button type="button" size="md" color="destructive" disabled={!dry.data || !reasonOk || action === "CANNOT_SAVE" || save.isPending} onClick={start}>
          {t("remove.confirm")}
        </Button>
      </DialogFooter>
      {dialog}
    </>
  );
}

// ── Service-status proposal ────────────────────────────────

/** The aircraft type left the contract: confirm "not serviced" (releases the people) or keep servicing */
export function ServiceProposalDialog({ flightId, onClose }: FlightDialogProps) {
  const t = useTranslations("RosterPlatform.flights.proposal");
  return (
    <FlightDialog flightId={flightId} onClose={onClose} title={t("title")}>
      {(d) => <ProposalBody detail={d} onClose={onClose} />}
    </FlightDialog>
  );
}

function ProposalBody({ detail, onClose }: { detail: FlightDetail; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.flights");
  const showError = useApiErrorToast();
  const [reason, setReason] = useState(EMPTY_REASON);
  const reasonOk = useReasonValid("SERVICE_STATUS", reason);
  const confirm = useConfirmServiceProposal();
  const reject = useRejectServiceProposal();
  const p = detail.serviceStatusProposal;
  if (!p || p.status !== "PENDING") return <p className="py-6 text-center text-sm text-muted-foreground">{t("proposal.closed")}</p>;
  const busy = confirm.isPending || reject.isPending || !reasonOk;
  const done = (key: string) => ({
    onSuccess: () => {
      toast.success(t(key));
      onClose();
    },
    onError: showError,
  });
  return (
    <>
      <div className="space-y-1 rounded-md border border-border p-3 text-sm">
        <p>{t("proposal.changed", { from: p.trigger.oldValue.join("/"), to: p.trigger.newValue.join("/") })}</p>
        <p className="text-muted-foreground">{t("proposal.covers", { types: p.contractCoversTypes.join(", ") || "—" })}</p>
        {p.affectedAssignments.length > 0 && <p>{t("proposal.released", { names: p.affectedAssignments.map((a) => a.staff.shortName).join(", ") })}</p>}
      </div>
      <ReasonPicker context="SERVICE_STATUS" value={reason} onChange={setReason} />
      <DialogFooter>
        <Button
          type="button"
          size="md"
          variant="outline"
          color="secondary"
          disabled={busy}
          onClick={() => reject.mutate({ proposalId: p.proposalId, body: { reason: cleanReason(reason) } }, done("proposal.rejected"))}
        >
          {t("proposal.reject")}
        </Button>
        <Button type="button" size="md" disabled={busy} onClick={() => confirm.mutate({ proposalId: p.proposalId, body: { reason: cleanReason(reason) } }, done("proposal.confirmed"))}>
          {t("proposal.confirm")}
        </Button>
      </DialogFooter>
    </>
  );
}

// ── Solver proposals ───────────────────────────────────────

/** Operations only carry staff ids; the slot's candidate list has the name */
function OperationText({ op }: { op: SolverOperation }) {
  const t = useTranslations("RosterPlatform.flights");
  const { data } = useSegmentCandidates(op.segmentId, { role: op.role, includeIneligible: true });
  const nameOf = (id?: number) => (id ? ([...(data?.eligible ?? []), ...(data?.ineligible ?? [])].find((c) => c.staff.staffId === id)?.staff.shortName ?? `#${id}`) : "—");
  return (
    <li>
      {t(`solver.op.${op.op}`, { name: nameOf(op.staffId ?? op.fromStaffId), from: nameOf(op.fromStaffId), role: t(`role.${op.role}`) })} · <FlightName flightId={op.flightId} />
    </li>
  );
}

export function SolverDialog({ flightId, onClose }: FlightDialogProps) {
  const t = useTranslations("RosterPlatform.flights.solver");
  return (
    <FlightDialog flightId={flightId} onClose={onClose} title={t("title")}>
      {(d) => <SolverBody flightId={d.row.flight.flightId} onClose={onClose} />}
    </FlightDialog>
  );
}

function SolverBody({ flightId, onClose }: { flightId: number; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.flights");
  const showError = useApiErrorToast();
  const query = useSolverProposals(flightId);
  const apply = useApplySolverProposal();
  const [idx, setIdx] = useState(0);
  const proposals = query.data?.proposals ?? [];
  const p = proposals[idx];
  const { action, start, dialog } = useGuardedSave(
    p?.checkResult,
    (overrideReasons) =>
      p &&
      apply.mutate(
        { proposalId: p.proposalId, body: { proposalToken: p.proposalToken, reason: { code: "SOLVER" }, overrideReasons } },
        {
          onSuccess: () => {
            toast.success(t("assign.saved"));
            onClose();
          },
          onError: showError,
        },
      ),
    apply.isPending,
  );
  if (!query.data) return <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={2} />;
  if (!p) return <p className="py-6 text-center text-sm text-muted-foreground">{t("solver.none")}</p>;
  return (
    <>
      {proposals.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {proposals.map((x, i) => (
            <button
              key={x.proposalId}
              type="button"
              aria-pressed={i === idx}
              onClick={() => setIdx(i)}
              className={cn("rounded-full border px-3 py-1 text-xs font-medium", i === idx ? "border-primary bg-primary/10 text-primary" : "border-border")}
            >
              {i === 0 ? t("solver.recommended") : t("solver.option", { n: i + 1 })}
            </button>
          ))}
        </div>
      )}
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {p.operations.map((op, i) => (
          <OperationText key={i} op={op} />
        ))}
      </ul>
      <p className={cn("text-sm", p.summary.fillsAll ? "text-emerald-700" : "text-amber-800")}>{p.summary.fillsAll ? t("solver.fillsAll") : t("solver.fillsSome")}</p>
      <CheckResultPanel result={p.checkResult} />
      <DialogFooter>
        <Button type="button" size="md" variant="outline" color="secondary" onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button type="button" size="md" disabled={action === "CANNOT_SAVE" || apply.isPending || query.isFetching} onClick={start}>
          {t("solver.apply")}
        </Button>
      </DialogFooter>
      {dialog}
    </>
  );
}
