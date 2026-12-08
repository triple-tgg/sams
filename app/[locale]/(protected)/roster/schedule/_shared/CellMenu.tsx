"use client";

/** Menu of one cell (prototype 25a): change the shift, swap, find a replacement, training, lock, history. */
import { useMemo } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { toast } from "sonner";
import { Check, Loader2, ShieldAlert, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { changeCells, deleteTrainingBlock, lockCells } from "@/lib/api/roster-platform/schedule/api";
import { useCellOptions, useScheduleWrite } from "@/lib/api/roster-platform/schedule/hooks";
import type { CellOptions, GridCell, GridDay, PersonRow, ShiftCode } from "@/lib/api/roster-platform/schedule/types";
import { fullDate, shiftTimes } from "@/lib/roster/schedule/grid";
import { useRuleText } from "../../flights/_shared/AssignBits";
import { ShiftChip, useScheduleError } from "./common";

export type MenuAction = { kind: "change"; shiftCode: string } | { kind: "swap" | "replace" | "training" | "history" };

const ICON = {
  PASS: <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />,
  WARN: <TriangleAlert className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />,
  APPROVAL_REQUIRED: <ShieldAlert className="h-3.5 w-3.5 text-violet-700" aria-hidden="true" />,
  BLOCK: <X className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />,
};

export function CellMenu({ anchor, row, cell, day, shifts, canEditMenu, onAction, onClose }: {
  anchor: HTMLElement;
  row: PersonRow;
  cell: GridCell;
  day: GridDay;
  shifts: ShiftCode[];
  /** Menu permission (ROSTER_SCHEDULE canEdit) */
  canEditMenu: boolean;
  onAction: (a: MenuAction) => void;
  onClose: () => void;
}) {
  const t = useTranslations("RosterPlatform.schedule.menu");
  const locale = useLocale();
  const ruleText = useRuleText();
  const showError = useScheduleError();
  const { data, isError } = useCellOptions(day.periodId, row.staff.staffId, cell.date);
  const ref = useMemo(() => ({ current: anchor }), [anchor]);
  const direct = useScheduleWrite((shiftCode: string) =>
    changeCells(day.periodId!, { dryRun: false, expectedVersionNo: day.versionNo!, changes: [{ staffId: row.staff.staffId, date: cell.date, shiftCode, rowVersion: cell.rowVersion }] }),
  );
  const lock = useScheduleWrite((on: boolean) => lockCells(day.periodId!, { lock: on, cells: [{ staffId: row.staff.staffId, date: cell.date, rowVersion: cell.rowVersion }] }));
  const removeBlock = useScheduleWrite((id: number) => deleteTrainingBlock(id));
  const busy = direct.isPending || lock.isPending || removeBlock.isPending;

  const canEdit = canEditMenu && cell.editable && !!data?.canEdit && data.editMode !== "NONE" && data.editMode !== "REQUEST_ONLY";
  const choose = (o: CellOptions["shiftOptions"][number]) => {
    // A draft change the server already passed needs no second question
    if (o.outcome === "PASS" && data?.editMode === "DIRECT") {
      direct.mutate(o.shiftCode, {
        onSuccess: () => {
          toast.success(t("saved"));
          onClose();
        },
        onError: showError,
      });
    } else onAction({ kind: "change", shiftCode: o.shiftCode });
  };
  const now = shifts.find((s) => s.code === cell.shiftCode);
  const item = (label: string, hint: string, onClick: () => void) => (
    <button type="button" disabled={busy} onClick={onClick} className="flex w-full items-center justify-between gap-3 rounded px-2 py-1.5 text-left text-sm hover:bg-muted disabled:opacity-50">
      <span>{label}</span>
      <span className="text-xs text-muted-foreground">{hint}</span>
    </button>
  );
  const inStation = cell.trainingBlocks.filter((b) => b.kind === "IN_STATION");

  return (
    <Popover open onOpenChange={(o) => !o && onClose()}>
      <PopoverPrimitive.Anchor virtualRef={ref} />
      <PopoverContent align="start" collisionPadding={8} className="max-h-[var(--radix-popover-content-available-height)] w-80 overflow-y-auto p-3">
        <p className="text-sm font-semibold">{row.staff.shortName} · {fullDate(cell.date)}</p>
        <p className="mb-2 text-xs text-muted-foreground">
          {cell.rotation
            ? t("rotated", { station: cell.rotation.toStationCode })
            : cell.leave
              ? t(cell.leave.status === "APPROVED" ? "onLeave" : "leavePending")
              : cell.shiftCode
                ? t("now", { shift: now ? `${now.name ?? now.code} ${shiftTimes(now.segments)}` : cell.shiftCode })
                : t("noPeriod")}
        </p>
        {cell.checkItems?.map((i, n) => (
          <p key={n} className={cn("mb-1 flex gap-1 text-xs", i.severity === "BLOCK" ? "text-red-700" : "text-amber-800")}>
            <TriangleAlert className="mt-px h-3 w-3 shrink-0" aria-hidden="true" />
            {ruleText(i.ruleCode, i.params)}
          </p>
        ))}
        {cell.rotation && (
          <Link href={`/${locale}/roster/schedule?station=${cell.rotation.toStationCode}&from=${cell.date}`} className="text-sm font-medium text-primary hover:underline">
            {t("openStation", { station: cell.rotation.toStationCode })}
          </Link>
        )}
        {day.periodId && !data && !isError && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label={t("loading")} />}
        {isError && <p className="text-xs text-red-700">{t("loadFailed")}</p>}
        {canEdit && (
          <div className="border-t border-border pt-2">
            <p className="mb-1 text-xs font-medium text-muted-foreground">{t("changeTo")}</p>
            {data.shiftOptions.map((o) => {
              const s = shifts.find((x) => x.code === o.shiftCode);
              const top = o.topItems[0];
              return (
                <button key={o.shiftCode} type="button" disabled={o.isCurrent || o.outcome === "BLOCK" || busy} onClick={() => choose(o)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm enabled:hover:bg-muted disabled:opacity-60">
                  <ShiftChip code={o.shiftCode} shifts={shifts} className="w-11" />
                  <span className="min-w-0 flex-1">
                    {s?.name ?? o.shiftCode} {s ? shiftTimes(s.segments) : ""} {o.isCurrent && t("current")}
                    {top && <span className="block text-xs text-muted-foreground">{ruleText(top.ruleCode, top.params)}</span>}
                  </span>
                  {o.outcome && (
                    <span title={t(`outcome.${o.outcome}`)}>
                      {ICON[o.outcome]}
                      <span className="sr-only">{t(`outcome.${o.outcome}`)}</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {canEditMenu && data?.editMode === "REQUEST_ONLY" && (
          <Link href={`/${locale}/roster/requests?type=SCHEDULE_CHANGE`} className="block py-1 text-sm font-medium text-primary hover:underline">
            {t("sendRequest")}
          </Link>
        )}
        {data && (
          <div className="mt-2 border-t border-border pt-1">
            {canEdit && item(t("swap"), t("swapHint"), () => onAction({ kind: "swap" }))}
            {canEdit && data.candidateCount > 0 && item(t("replace"), t("replaceHint", { count: data.candidateCount }), () => onAction({ kind: "replace" }))}
            {canEdit && item(t("training"), t("trainingHint"), () => onAction({ kind: "training" }))}
            {canEdit &&
              inStation.map((b) => (
                <div key={b.blockId}>
                  {item(t("removeTraining", { topic: b.topic ?? "" }), `${b.start}–${b.end}`, () => removeBlock.mutate(b.blockId!, { onSuccess: onClose, onError: showError }))}
                </div>
              ))}
            {canEdit && data.editMode === "DIRECT" && item(t(cell.locked ? "unlock" : "lock"), t("lockHint"), () => lock.mutate(!cell.locked, { onSuccess: onClose, onError: showError }))}
            {item(t("history"), t("historyHint", { count: data.historyCount }), () => onAction({ kind: "history" }))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
