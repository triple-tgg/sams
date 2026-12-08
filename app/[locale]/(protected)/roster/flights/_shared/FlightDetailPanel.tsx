"use client";

/**
 * Flight detail side panel (prototype 6, spec 01 §6.1, screens/01 §5).
 * The page mounts it once; views open it with useFlightSelection().openFlight(flightId).
 * Buttons follow `detail.permissions` from the API. The MRO and history tabs wait for a data source.
 */
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { AlertTriangle, FileCheck2, Pencil, Sparkles, UserMinus, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DataFreshnessBadge, useRosterContext } from "@/components/roster";
import { useFlightDetail, useSegmentCandidates } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { Assignment, AssignmentRole, FlightDetail, FlightDetailSegment, StaffRef } from "@/lib/api/roster-platform/flight-roster/types";
import { flightLabel } from "@/lib/roster/flight-roster/timeline";
import { formatDuration, formatStationDateTime } from "@/lib/roster/time";
import { cn } from "@/lib/utils";
import { AddPersonDialog } from "./AddPersonDialog";
import { GateChecks, QueryState, useRuleText } from "./AssignBits";
import { FlagChips, PhaseBadge, StaffingPill } from "./FlightBits";
import { AttachThfDialog, EditFlightDialog, RemovePersonDialog, ServiceProposalDialog, SolverDialog } from "./FlightOpsDialogs";

export interface FlightDetailPanelProps {
  /** Flight to show; null = closed */
  flightId: number | null;
  /** Called when the panel closes (the page clears ?flight=) */
  onClose: () => void;
  /** Open "change person" for one assignment of this flight (the page opens ReassignDialog) */
  onOpenReassign: (assignmentId: number, segmentId: number) => void;
}

export function FlightDetailPanel({ flightId, onClose, onOpenReassign }: FlightDetailPanelProps) {
  const t = useTranslations("RosterPlatform.flights");
  const query = useFlightDetail(flightId);
  const d = query.data;
  return (
    <Sheet open={flightId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-[560px]">
        <SheetHeader className="border-b border-border px-5 py-4 pr-12 text-left">
          <SheetTitle>{d ? flightLabel(d.row.flight) : t("detail.title")}</SheetTitle>
          <SheetDescription>
            {d ? [d.row.airlineName ?? d.row.flight.airlineCode, [d.row.routeFrom, d.row.flight.stationCode, d.row.routeTo].filter(Boolean).join(" → ")].join(" · ") : "…"}
          </SheetDescription>
        </SheetHeader>
        {d ? (
          <PanelBody key={d.row.flight.flightId} detail={d} onOpenReassign={onOpenReassign} />
        ) : (
          <div className="p-5">
            <QueryState isError={query.isError} onRetry={() => void query.refetch()} />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium">{children}</dd>
    </div>
  );
}

function PanelBody({ detail, onOpenReassign }: { detail: FlightDetail; onOpenReassign: FlightDetailPanelProps["onOpenReassign"] }) {
  const t = useTranslations("RosterPlatform.flights");
  const locale = useLocale();
  const { stations, timezone: selectedTz, timeDisplay } = useRosterContext();
  const { row, aircraft, times, manning, thf } = detail;
  const { canEdit } = useMenuPermission(MENU.FLIGHT_ROSTER);
  // The menu permission and the server's role × station answer must both allow it
  const permissions = {
    ...detail.permissions,
    canAssign: canEdit && detail.permissions.canAssign,
    canEditOps: canEdit && detail.permissions.canEditOps,
    canAttachThf: canEdit && detail.permissions.canAttachThf,
    canConfirmServiceStatus: canEdit && detail.permissions.canConfirmServiceStatus,
  };
  const f = row.flight;
  const tz = stations.find((s) => s.code === f.stationCode)?.timezone ?? selectedTz;
  const dt = (v: string | null) => formatStationDateTime(v, tz, timeDisplay, "DD MMM HH:mm") || "—";
  const [dialog, setDialog] = useState<"edit" | "thf" | "proposal" | "solver" | null>(null);
  const [segmentIdx, setSegmentIdx] = useState(0);
  const [add, setAdd] = useState<{ role: AssignmentRole; staffId?: number } | null>(null);
  const [remove, setRemove] = useState<{ assignment: Assignment; staff: StaffRef | null } | null>(null);

  const segment = detail.segments[segmentIdx] ?? detail.segments[0];
  const noStaffing = row.flags.isCancelled || row.flags.isNotServiced;
  const isShort = detail.segments.some((s) => s.slots.some((x) => !x.assignment));
  // The server refuses edits outside the duty window, so the buttons stay visible but disabled
  const canAssign = permissions.canAssign && permissions.withinEditWindow;

  return (
    <div className="space-y-5 px-5 py-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <PhaseBadge phase={row.phase} />
        <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-medium">{t(`airlineStatus.${f.airlineStatus}`)}</span>
        <StaffingPill staffing={row.staffing} />
        {detail.staffingDeadline && detail.staffingDeadline.minutesUntilStart > 0 && (
          <span className="text-xs font-medium text-red-700">{t("detail.timeLeft", { time: formatDuration(detail.staffingDeadline.minutesUntilStart) })}</span>
        )}
        <FlagChips flags={row.flags} />
      </div>

      {detail.serviceStatusProposal?.status === "PENDING" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-purple-200 bg-purple-50 px-3 py-2 text-sm text-purple-900">
          {t("proposal.changed", { from: detail.serviceStatusProposal.trigger.oldValue.join("/"), to: detail.serviceStatusProposal.trigger.newValue.join("/") })}
          {permissions.canConfirmServiceStatus && (
            <Button type="button" size="sm" onClick={() => setDialog("proposal")}>
              {t("detail.review")}
            </Button>
          )}
        </div>
      )}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Fact label={t("detail.registration")}>{aircraft.registration ?? "—"}</Fact>
        <Fact label={t("detail.type")}>{[aircraft.aircraftTypeCode, aircraft.engineCode].filter(Boolean).join(" · ") || "—"}</Fact>
        <Fact label={t("detail.country")}>
          {aircraft.registrationCountry ? (
            <>
              {aircraft.registrationCountry.countryName} ({aircraft.registrationCountry.prefix})
              {aircraft.registrationCountry.approvalRequired && (
                <span className={cn("block text-xs", aircraft.registrationCountry.orgApprovalValid ? "text-purple-700" : "text-red-700")}>
                  {aircraft.registrationCountry.orgApprovalValid ? t("detail.approvalNeeded") : t("detail.approvalMissing")}
                </span>
              )}
            </>
          ) : (
            "—"
          )}
        </Fact>
        <Fact label={t("detail.contract")}>{manning.contract ? `${manning.contract.airlineCode} · ${manning.contract.contractRef}` : "—"}</Fact>
        <Fact label={t("detail.stand")}>{aircraft.stand ?? "—"}</Fact>
        <Fact label={t("detail.category")}>{t.has(`detail.categoryName.${aircraft.flightCategory}`) ? t(`detail.categoryName.${aircraft.flightCategory}`) : aircraft.flightCategory}</Fact>
      </dl>

      <section>
        <div className="mb-1 flex items-center justify-between">
          <h3 className="text-sm font-semibold">
            {t("detail.times")} ({timeDisplay})
          </h3>
          {permissions.canEditOps && (
            <button type="button" onClick={() => setDialog("edit")} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              <Pencil className="h-3 w-3" aria-hidden="true" />
              {t("detail.editTimes")}
            </button>
          )}
        </div>
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-2 py-1.5" />
                {(["scheduled", "estimated", "actual"] as const).map((k) => (
                  <th key={k} className="px-2 py-1.5 text-left font-medium">
                    {t(`detail.${k}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(["arrival", "departure"] as const).map((leg) => (
                <tr key={leg} className="border-t border-border">
                  <th className="px-2 py-1.5 text-left text-xs font-medium">{t(`detail.${leg}`)}</th>
                  {(["scheduled", "estimated", "actual"] as const).map((k) => (
                    <td key={k} className="whitespace-nowrap px-2 py-1.5 font-mono text-xs">
                      {dt(times[leg][k])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("detail.ground", { time: formatDuration(times.groundMinutes) })}
          {times.shiftsCovered.length > 0 && ` · ${t("detail.shifts", { list: times.shiftsCovered.map((s) => s.shiftCode).join(", ") })}`}
        </p>
      </section>

      {noStaffing || !segment ? (
        <p className="rounded-md bg-muted px-3 py-3 text-sm text-muted-foreground">{t("detail.noStaffing")}</p>
      ) : (
        <section className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">{t("detail.manning", { work: t(`workType.${f.workType}`) })}</h3>
            <span className="text-xs text-muted-foreground">
              {manning.contract ? `${manning.contract.scopeLabel} · ~${manning.contract.estimatedManHours} MH` : ""}
              {manning.isOrgDefault && <span className="ml-1 rounded bg-amber-100 px-1.5 text-amber-800">{t("detail.orgDefault")}</span>}
            </span>
          </div>
          {detail.segments.length > 1 && (
            <div className="grid grid-cols-2 gap-2">
              {detail.segments.map((s, i) => (
                <button
                  key={s.segment.segmentId}
                  type="button"
                  aria-pressed={s === segment}
                  onClick={() => setSegmentIdx(i)}
                  className={cn("rounded-md border px-3 py-2 text-left text-xs", s === segment ? "border-primary bg-primary/5" : "border-border")}
                >
                  <span className="block font-semibold">{t(`segment.${s.segment.kind}`)}</span>
                  {dt(s.segment.startAt)}
                  {s.shiftCode && ` · ${t("candidate.shift", { code: s.shiftCode })}`}
                </button>
              ))}
            </div>
          )}
          {detail.segments.length > 1 && <p className="text-xs text-muted-foreground">{t("detail.overnightHint")}</p>}
          <Slots segment={segment} canAssign={canAssign} onAdd={(role) => setAdd({ role })} onReassign={(id) => onOpenReassign(id, segment.segment.segmentId)} onRemove={setRemove} />
          {permissions.canAssign && !permissions.withinEditWindow && <p className="text-xs text-amber-800">{t("errors.OUTSIDE_DUTY_WINDOW")}</p>}
          {canAssign && isShort && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-900">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {t("detail.solverHint")}
              </span>
              <Button type="button" size="sm" onClick={() => setDialog("solver")}>
                {t("detail.viewProposals")}
              </Button>
            </div>
          )}
          {canAssign && segment.slots.some((s) => !s.assignment) && (
            <TopCandidates segmentId={segment.segment.segmentId} role={segment.slots.find((s) => !s.assignment)!.role} onAssign={(role, staffId) => setAdd({ role, staffId })} />
          )}
        </section>
      )}

      <footer className="space-y-2 border-t border-border pt-3 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1">
            <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
            {thf.attached ? t("detail.thf", { no: thf.thfNo ?? "✓" }) : t("detail.noThf")}
          </span>
          {permissions.canAttachThf && !thf.attached && row.phase !== "INCOMING" && (
            <Button type="button" size="sm" variant="outline" onClick={() => setDialog("thf")}>
              {t("thf.attach")}
            </Button>
          )}
          {canAssign && (
            <Link href={`/${locale}/roster/requests?station=${f.stationCode}&type=OT`} className="ml-auto font-medium text-primary hover:underline">
              {t("detail.requestOt")}
            </Link>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DataFreshnessBadge syncedAt={detail.sourceInfo.syncedAt} sourceLabel={detail.sourceInfo.sourceLabel} timezone={tz} timeDisplay={timeDisplay} />
          {detail.sourceInfo.lastEditedBy && t("detail.editedBy", { name: detail.sourceInfo.lastEditedBy.shortName, time: dt(detail.sourceInfo.lastEditedAt) })}
        </div>
      </footer>

      <EditFlightDialog flightId={dialog === "edit" ? f.flightId : null} onClose={() => setDialog(null)} />
      <AttachThfDialog flightId={dialog === "thf" ? f.flightId : null} onClose={() => setDialog(null)} />
      <ServiceProposalDialog flightId={dialog === "proposal" ? f.flightId : null} onClose={() => setDialog(null)} />
      <SolverDialog flightId={dialog === "solver" ? f.flightId : null} onClose={() => setDialog(null)} />
      <RemovePersonDialog target={remove} onClose={() => setRemove(null)} />
      <AddPersonDialog
        open={!!add}
        onOpenChange={(o) => !o && setAdd(null)}
        segmentId={segment?.segment.segmentId ?? null}
        flightId={f.flightId}
        role={add?.role ?? null}
        initialStaffId={add?.staffId}
      />
    </div>
  );
}

function Slots({
  segment,
  canAssign,
  onAdd,
  onReassign,
  onRemove,
}: {
  segment: FlightDetailSegment;
  canAssign: boolean;
  onAdd: (role: AssignmentRole) => void;
  onReassign: (assignmentId: number) => void;
  onRemove: (target: { assignment: Assignment; staff: StaffRef | null }) => void;
}) {
  const t = useTranslations("RosterPlatform.flights");
  const ruleText = useRuleText();
  return (
    <ul className="space-y-1.5">
      {segment.slots.map((s, i) => (
        <li key={s.assignment?.assignmentId ?? `open-${i}`} className={cn("rounded-md border px-3 py-2 text-sm", s.assignment ? "border-border" : "border-red-200 bg-red-50")}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-24 font-semibold">{t(`slotRole.${s.role}`)}</span>
            <span className="text-xs text-muted-foreground">
              {[s.requirementLabel.aircraftTypeCode, s.requirementLabel.customerAuthAirline && t("detail.customerAuth", { airline: s.requirementLabel.customerAuthAirline })].filter(Boolean).join(" · ")}
            </span>
            <span className="ml-auto flex items-center gap-1">
              {s.assignment ? (
                <>
                  {s.assignment.approvalStatus === "PENDING_APPROVAL" && <span className="rounded bg-purple-100 px-1.5 text-[10px] text-purple-800">{t("detail.pendingApproval")}</span>}
                  {canAssign ? (
                    <button type="button" className="font-semibold text-primary hover:underline" onClick={() => onReassign(s.assignment!.assignmentId)} title={t("reassign.title")}>
                      {s.staff?.shortName ?? `#${s.assignment.staffId}`}
                    </button>
                  ) : (
                    <span className="font-semibold">{s.staff?.shortName ?? `#${s.assignment.staffId}`}</span>
                  )}
                  {canAssign && (
                    <button type="button" className="rounded p-1 text-muted-foreground hover:bg-muted" aria-label={t("remove.title", { name: s.staff?.shortName ?? "" })} onClick={() => onRemove({ assignment: s.assignment!, staff: s.staff })}>
                      <UserMinus className="h-3.5 w-3.5" />
                    </button>
                  )}
                </>
              ) : canAssign ? (
                <Button type="button" size="sm" onClick={() => onAdd(s.role)}>
                  <UserPlus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  {t("detail.assign")}
                </Button>
              ) : (
                <span className="font-semibold text-red-700">{t("detail.open")}</span>
              )}
            </span>
          </div>
          {s.warnings
            .filter((w) => w.severity !== "INFO")
            .map((w, k) => (
              <p key={k} className="mt-1 flex items-center gap-1 text-xs text-amber-800">
                <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                {ruleText(w.ruleCode, w.params)}
              </p>
            ))}
        </li>
      ))}
    </ul>
  );
}

/** Best people for the first open slot */
function TopCandidates({ segmentId, role, onAssign }: { segmentId: number; role: AssignmentRole; onAssign: (role: AssignmentRole, staffId: number) => void }) {
  const t = useTranslations("RosterPlatform.flights");
  const { data } = useSegmentCandidates(segmentId, { role, includeIneligible: true });
  if (!data) return null;
  const list = data.eligible.slice(0, 3);
  return (
    <div className="space-y-1.5">
      <h4 className="text-sm font-semibold">{t("detail.candidates", { role: t(`role.${role}`) })}</h4>
      {list.length === 0 && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{t("candidate.none")}</p>}
      {list.map((c) => (
        <div key={c.staff.staffId} className="flex items-center gap-2 rounded-md border border-border p-2.5">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm">
              <b>{c.staff.shortName}</b> {c.shiftCode && <span className="text-xs text-muted-foreground">{t("candidate.shift", { code: c.shiftCode })}</span>}
            </p>
            <GateChecks gates={c.gateSummary} />
          </div>
          <Button type="button" size="sm" onClick={() => onAssign(role, c.staff.staffId)}>
            {t("detail.assign")}
          </Button>
        </div>
      ))}
    </div>
  );
}
