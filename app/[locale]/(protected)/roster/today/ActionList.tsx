"use client";

/** "Needs action now" on Today (#2). The server decides the order and which buttons the user may use. */
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useRosterContext } from "@/components/roster";
import { useMarkChangeNotified, useOpsTodayActions } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { TodayActionItem, TodayActionType } from "@/lib/api/roster-platform/flight-roster/types";
import { formatDuration, formatStationDateTime, formatStationTime } from "@/lib/roster/time";
import { AttachThfDialog, QueryState, ServiceProposalDialog, SolverDialog, useApiErrorToast } from "../flights/_shared";

const TONE: Partial<Record<TodayActionType, string>> = {
  AWAITING_THF: "border-orange-200 bg-orange-50",
  SHORT_FLIGHT: "border-orange-200 bg-orange-50",
  ASSIGN_CONFIRM_OVERDUE: "border-red-200 bg-red-50",
  AOG_OPEN: "border-red-200 bg-red-50",
};

export function ActionList({
  stationCode,
  staffName,
  onOpenFlight,
}: {
  stationCode: string;
  staffName: (staffId: number) => string | undefined;
  onOpenFlight: (flightId: number) => void;
}) {
  const t = useTranslations("RosterPlatform.today");
  const tc = useTranslations("RosterPlatform.flights");
  const locale = useLocale();
  const { timezone, timeDisplay } = useRosterContext();
  const flightMenu = useMenuPermission(MENU.FLIGHT_ROSTER);
  const todayMenu = useMenuPermission(MENU.ROSTER_TODAY);
  const query = useOpsTodayActions(stationCode);
  const showError = useApiErrorToast();
  const mark = useMarkChangeNotified();
  const [dialog, setDialog] = useState<{ kind: "thf" | "proposal" | "solver"; flightId: number } | null>(null);
  const [notify, setNotify] = useState<{ changeId: number; staffId: number } | null>(null);
  const close = () => setDialog(null);
  const time = (v: unknown) => (typeof v === "string" ? formatStationTime(v, timezone, timeDisplay) : "—");
  const date = (v: unknown) => (typeof v === "string" ? formatStationDateTime(`${v.slice(0, 10)}T12:00:00Z`, "UTC", "UTC", "D MMM") : "—");
  const nameOf = (id: unknown) => staffName(Number(id)) ?? `#${id}`;

  /** Values for the title / detail messages of each type */
  const values = (i: TodayActionItem): Record<string, string | number> => {
    const p = i.params;
    return {
      flight: i.subject.label ?? "",
      registration: String(p.registration ?? "—"),
      time: time(p.atd ?? p.startedAt ?? p.sentAt ?? p.briefingAt ?? i.dueAt),
      oldType: String(p.oldType ?? ""),
      newType: String(p.newType ?? ""),
      covers: Array.isArray(p.contractCoversTypes) ? p.contractCoversTypes.join(", ") : "",
      name: nameOf(p.staffId ?? i.subject.staffId),
      team: String(p.teamName ?? ""),
      issues: Number(p.openIssues ?? 0),
      roles: Array.isArray(p.shortRoles) ? p.shortRoles.map((r) => (r === "CS" ? "CS" : "Mech")).join(" + ") : "",
      handledBy: String(p.handledBy ?? "—"),
      qualification: [p.qualificationKind && t.has(`qualification.${p.qualificationKind}`) ? t(`qualification.${p.qualificationKind}`) : p.qualificationKind, p.aircraftTypeCode].filter(Boolean).join(" "),
      validTo: date(p.validTo),
      flights: Array.isArray(p.affectedFlights) ? p.affectedFlights.length : 0,
      count: Number(p.count ?? 0),
      from: date(p.dateFrom),
      to: date(p.dateTo),
    };
  };

  const copyMessage = (i: TodayActionItem) => {
    const { changeId, staffId } = i.subject;
    if (!changeId || !staffId) return;
    const text = t("lineMessage", { name: nameOf(staffId), url: `${window.location.origin}/${locale}/roster/my-work` });
    const done = () => setNotify({ changeId, staffId });
    navigator.clipboard.writeText(text).then(
      () => {
        toast.success(t("copied"));
        done();
      },
      () => toast.error(t("copyFailed")),
    );
  };

  const button = (i: TodayActionItem) => {
    const a = i.primaryAction;
    if (!a.allowed) return null;
    // The menu permission and the server's role × station answer must both allow it
    if (["ATTACH_THF", "CONFIRM_SERVICE_STATUS", "APPLY_PROPOSAL"].includes(a.code) && !flightMenu.canEdit) return null;
    if (a.code === "COPY_LINE_MESSAGE" && !todayMenu.canEdit) return null;
    const { flightId, blockId } = i.subject;
    const label = t.has(`action.${a.code}`) ? t(`action.${a.code}`) : a.code;
    const linkTo = (path: string) => (
      <Link href={`/${locale}${path}`} className="inline-flex h-7 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90">
        {label}
      </Link>
    );
    const click = (onClick: () => void) => (
      <Button type="button" size="sm" onClick={onClick}>
        {label}
      </Button>
    );
    switch (a.code) {
      case "ATTACH_THF":
        return flightId && click(() => setDialog({ kind: "thf", flightId }));
      case "CONFIRM_SERVICE_STATUS":
        // The dialog has both "confirm" and "keep servicing" (the secondary action)
        return flightId && click(() => setDialog({ kind: "proposal", flightId }));
      case "APPLY_PROPOSAL":
        return flightId && click(() => setDialog({ kind: "solver", flightId }));
      case "COPY_LINE_MESSAGE":
        return click(() => copyMessage(i));
      case "OPEN_CONFIRMATION":
        return blockId && linkTo(`/roster/flights?view=confirm&station=${stationCode}`);
      case "VIEW_EVENT":
        return linkTo(`/roster/requests?station=${stationCode}&type=CALLOUT`);
      case "CONFIRM_OT":
        return linkTo(`/roster/requests?station=${stationCode}&type=OT`);
      case "VIEW_FIX":
        return flightId && click(() => onOpenFlight(flightId));
      default:
        return null;
    }
  };

  const items = query.data?.items;
  return (
    <section className="rounded-lg border-2 border-primary bg-card p-3">
      <h2 className="mb-2 text-sm font-semibold">
        {t("actions")} {items && items.length > 0 && <span className="text-muted-foreground">({items.length})</span>}
      </h2>
      {!items ? (
        <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={4} />
      ) : items.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">{t("noActions")}</p>
      ) : (
        <ul className="max-h-[640px] space-y-2 overflow-y-auto">
          {items.map((i) => {
            const v = values(i);
            return (
              <li key={i.actionId} className={cn("rounded-md border p-2.5", TONE[i.type] ?? "border-border")}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold">{t(`actionTitle.${i.type}`, v)}</p>
                  {i.ageMinutes !== null && i.ageMinutes > 0 && <span className="shrink-0 text-xs font-semibold text-orange-700">{formatDuration(i.ageMinutes)}</span>}
                </div>
                <p className="mb-1.5 text-xs text-muted-foreground">{t(`actionDetail.${i.type}`, v)}</p>
                {button(i)}
              </li>
            );
          })}
        </ul>
      )}

      <AttachThfDialog flightId={dialog?.kind === "thf" ? dialog.flightId : null} onClose={close} />
      <ServiceProposalDialog flightId={dialog?.kind === "proposal" ? dialog.flightId : null} onClose={close} />
      <SolverDialog flightId={dialog?.kind === "solver" ? dialog.flightId : null} onClose={close} />
      <Dialog open={!!notify} onOpenChange={(o) => !o && setNotify(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("notify.title")}</DialogTitle>
            <DialogDescription>{t("notify.detail", { name: notify ? nameOf(notify.staffId) : "" })}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" size="md" variant="outline" color="secondary" onClick={() => setNotify(null)}>
              {tc("cancel")}
            </Button>
            <Button
              type="button"
              size="md"
              disabled={mark.isPending}
              onClick={() =>
                notify &&
                mark.mutate(
                  { changeId: notify.changeId, body: { staffId: notify.staffId, channel: "LINE_MANUAL" } },
                  {
                    onSuccess: () => {
                      toast.success(t("notify.saved"));
                      setNotify(null);
                    },
                    onError: showError,
                  },
                )
              }
            >
              {t("notify.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
