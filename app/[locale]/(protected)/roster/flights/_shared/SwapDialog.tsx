"use client";

/**
 * Swap people between two flights (prototype 9a, spec 01 §7.6 #29). A dryRun without pairs asks the
 * server which pairs can swap; the swap then saves all chosen pairs or none.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CheckResultPanel } from "@/components/roster";
import { useFlightDetail, useSwapAssignments } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { FlightDetail, SwapPairResult } from "@/lib/api/roster-platform/flight-roster/types";
import { flightLabel, mergeChecks } from "@/lib/roster/flight-roster/timeline";
import { Checking, EMPTY_REASON, ImpactList, QueryState, ReasonPicker, cleanReason, useApiErrorToast, useGuardedSave, useReasonValid } from "./AssignBits";
import { TimeCell } from "./FlightBits";

export interface SwapDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The two flights picked in the table ("select 2 flights"), at the same station */
  flightIdA: number | null;
  flightIdB: number | null;
}

export function SwapDialog({ open, onOpenChange, flightIdA, flightIdB }: SwapDialogProps) {
  const t = useTranslations("RosterPlatform.flights.swap");
  const a = useFlightDetail(flightIdA, { enabled: open });
  const b = useFlightDetail(flightIdB, { enabled: open });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto md:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        {a.data && b.data ? (
          <Body a={a.data} b={b.data} onClose={() => onOpenChange(false)} />
        ) : (
          <QueryState
            isError={a.isError || b.isError}
            onRetry={() => {
              void a.refetch();
              void b.refetch();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

const assignmentsOf = (d: FlightDetail) => d.segments.flatMap((s) => s.slots).flatMap((s) => (s.assignment ? [s.assignment] : []));
const pairKey = (p: SwapPairResult) => `${p.assignmentIdA}-${p.assignmentIdB}`;

function Body({ a, b, onClose }: { a: FlightDetail; b: FlightDetail; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.flights");
  const showError = useApiErrorToast();
  const [off, setOff] = useState<string[]>([]);
  const [reason, setReason] = useState(EMPTY_REASON);
  const reasonOk = useReasonValid("SWAP", reason);
  const propose = useSwapAssignments();
  const save = useSwapAssignments();

  const idA = a.row.flight.flightId;
  const idB = b.row.flight.flightId;
  const versions = assignmentsOf(a).concat(assignmentsOf(b)).map((x) => `${x.assignmentId}:${x.rowVersion}`).join();
  const run = propose.mutate;
  useEffect(() => {
    run({ flightIdA: idA, flightIdB: idB, pairs: [], reason: { code: "OTHER" }, dryRun: true });
  }, [run, idA, idB, versions]);

  const proposal = propose.data;
  const chosen = useMemo(() => (proposal?.pairs ?? []).filter((p) => p.swappable && !off.includes(pairKey(p))), [proposal, off]);
  const check = useMemo(() => mergeChecks(chosen.flatMap((p) => [p.aToB.checkResult, p.bToA.checkResult])), [chosen]);
  const names = new Map((proposal?.pairs ?? []).flatMap((p) => [p.aToB.staff, p.bToA.staff]).map((s) => [s.staffId, s.shortName]));
  const chosenStaff = new Set(chosen.flatMap((p) => [p.aToB.staff.staffId, p.bToA.staff.staffId]));
  const version = (d: FlightDetail, id: number) => assignmentsOf(d).find((x) => x.assignmentId === id)?.rowVersion ?? 0;

  const { action, start, dialog } = useGuardedSave(
    check,
    (overrideReasons) =>
      save.mutate(
        {
          flightIdA: idA,
          flightIdB: idB,
          pairs: chosen.map((p) => ({
            assignmentIdA: p.assignmentIdA,
            assignmentIdB: p.assignmentIdB,
            rowVersionA: version(a, p.assignmentIdA),
            rowVersionB: version(b, p.assignmentIdB),
          })),
          reason: cleanReason(reason),
          overrideReasons,
        },
        {
          onSuccess: () => {
            toast.success(t("swap.saved"));
            onClose();
          },
          onError: showError,
        },
      ),
    save.isPending,
  );

  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2">
        {[a, b].map((d, i) => (
          <div key={i} className="rounded-md border border-border p-3 text-sm">
            <p className="font-semibold">
              {i === 0 ? "A" : "B"} · {flightLabel(d.row.flight)}
            </p>
            <p className="text-xs text-muted-foreground">
              {d.aircraft.registration ?? "—"} · {d.aircraft.aircraftTypeCode ?? "—"} · {t(`workType.${d.row.flight.workType}`)}
            </p>
            <p className="flex items-center gap-1">
              <TimeCell scheduled={d.times.arrival.scheduled} estimated={d.times.arrival.estimated} actual={d.times.arrival.actual} /> –
              <TimeCell scheduled={d.times.departure.scheduled} estimated={d.times.departure.estimated} actual={d.times.departure.actual} />
            </p>
          </div>
        ))}
      </div>
      {propose.isPending && <Checking />}
      {propose.error && <p className="text-sm text-red-700">{propose.error.message}</p>}
      {proposal && (
        <div className="space-y-2">
          {proposal.pairs.map((p) => (
            <div key={pairKey(p)} className="space-y-2 rounded-md border border-border p-3">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  className="accent-primary"
                  disabled={!p.swappable}
                  checked={p.swappable && !off.includes(pairKey(p))}
                  onChange={() => setOff((o) => (o.includes(pairKey(p)) ? o.filter((k) => k !== pairKey(p)) : [...o, pairKey(p)]))}
                />
                {t(`role.${p.role}`)}
                {!p.swappable && <span className="text-xs font-normal text-red-700">{t("swap.cannot")}</span>}
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { r: p.aToB, to: b },
                  { r: p.bToA, to: a },
                ].map(({ r, to }, i) => (
                  <div key={i} className="space-y-1">
                    <p className="flex items-center gap-1 text-sm">
                      {r.staff.shortName} <ArrowRight className="h-3 w-3" aria-hidden="true" /> {flightLabel(to.row.flight)}
                    </p>
                    <CheckResultPanel result={r.checkResult} />
                  </div>
                ))}
              </div>
            </div>
          ))}
          {proposal.unswappableRoles.map((u) => (
            <p key={u.role} className="text-sm text-muted-foreground">
              {t(`role.${u.role}`)}: {t("swap.noCounterpart")}
            </p>
          ))}
          {!proposal.pairs.length && <p className="rounded-md bg-muted px-3 py-2 text-sm">{t("swap.none")}</p>}
          <ImpactList impacts={proposal.impacts.filter((i) => chosenStaff.has(i.staffId))} staffName={(id) => names.get(id) ?? `#${id}`} />
          {proposal.pairs.length > 0 && proposal.noOtherFlightBecomesShort && <p className="text-sm text-emerald-700">✓ {t("assign.noOtherShort")}</p>}
        </div>
      )}
      <ReasonPicker context="SWAP" value={reason} onChange={setReason} />
      <p className="text-xs text-muted-foreground">{t("assign.notifyHint")}</p>
      <DialogFooter>
        <Button type="button" size="md" variant="outline" color="secondary" onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button type="button" size="md" disabled={!chosen.length || !reasonOk || action === "CANNOT_SAVE" || propose.isPending || save.isPending} onClick={start}>
          {t("swap.confirm", { count: chosen.length })}
        </Button>
      </DialogFooter>
      {dialog}
    </>
  );
}
