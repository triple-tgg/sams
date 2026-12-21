"use client";

/** Dialogs that change shifts: confirm a change, swap, find a replacement, history. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CheckResultPanel, useRosterContext } from "@/components/roster";
import type { OverrideReason, Reason } from "@/lib/api/roster-platform/common/types";
import { changeCells, swapCells } from "@/lib/api/roster-platform/schedule/api";
import { useCellCandidates, useChangeLog, usePeriod, useScheduleWrite } from "@/lib/api/roster-platform/schedule/hooks";
import type { CellChange, CellRef, GridDay, PersonRow, SwapRequest } from "@/lib/api/roster-platform/schedule/types";
import { blockingItems } from "@/lib/roster/checkResult";
import { dayMonth, dowLabel, fullDate, hours, splitByPeriod } from "@/lib/roster/schedule/grid";
import { formatDuration, formatStationDateTime } from "@/lib/roster/time";
import { Checking, EMPTY_REASON, EmptyState, QueryState, ReasonPicker, cleanReason, useGuardedSave, useReasonValid } from "../../flights/_shared/AssignBits";
import { CancelButton, Modal, Notice, ShiftChip, useDryRun, useReasonText, useScheduleError } from "./common";

const REASON_CONTEXT = "ROSTER_EDIT";
type NameOf = (staffId: number) => string;

/** Reason field for rosters that are already published; null in a draft */
export function useEditReason(periodId: number | null) {
  const { data } = usePeriod(periodId);
  const [reason, setReason] = useState<Reason>(EMPTY_REASON);
  const mode = data?.myPermissions.editMode;
  const needed = mode === "REASON_REQUIRED" || mode === "APPROVAL_REQUIRED";
  const valid = useReasonValid(REASON_CONTEXT, reason, needed);
  return {
    mode,
    needed,
    ok: !!mode && mode !== "NONE" && (!needed || valid),
    value: needed ? cleanReason(reason) : null,
    field: needed ? <ReasonPicker context={REASON_CONTEXT} value={reason} onChange={setReason} /> : null,
    nextVersion: (data?.period.currentVersion ?? 0) + 1,
  };
}

/** What the save button says for the server's answer */
function useSaveLabel() {
  const t = useTranslations("RosterPlatform.schedule.change");
  return (action: string, plain: string) => (action === "SEND_FOR_APPROVAL" ? t("requestApproval") : plain);
}

// ── Change one or more cells ───────────────────────────────

export interface PendingChange {
  days: GridDay[];
  changes: CellChange[];
}

/** Checks the change, shows the effect, asks for reasons, saves. Changes over two periods are saved one by one. */
export function ChangeDialog({ pending, rows, nameOf, onClose }: { pending: PendingChange; rows: PersonRow[]; nameOf: NameOf; onClose: (saved: boolean) => void }) {
  const [groups] = useState(() => splitByPeriod(pending.changes, pending.days));
  const [index, setIndex] = useState(0);
  const g = groups[index];
  if (!g) return null;
  return (
    <ChangeStep
      key={g.periodId}
      periodId={g.periodId}
      versionNo={g.versionNo}
      changes={g.items}
      rows={rows}
      nameOf={nameOf}
      parts={groups.length > 1 ? { n: index + 1, total: groups.length } : null}
      onClose={() => onClose(index > 0)}
      onSaved={() => (index + 1 < groups.length ? setIndex(index + 1) : onClose(true))}
    />
  );
}

function ChangeStep({ periodId, versionNo, changes: initial, rows, nameOf, parts, onClose, onSaved }: {
  periodId: number;
  versionNo: number;
  changes: CellChange[];
  rows: PersonRow[];
  nameOf: NameOf;
  parts: { n: number; total: number } | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("RosterPlatform.schedule.change");
  const showError = useScheduleError();
  const label = useSaveLabel();
  const reason = useEditReason(periodId);
  const [changes, setChanges] = useState(initial);
  const body = { expectedVersionNo: versionNo, changes };
  const dry = useDryRun(["cells", periodId, body], () => changeCells(periodId, { ...body, dryRun: true }));
  const check = dry.data?.checkResult;
  const write = useScheduleWrite((v: { reasons: OverrideReason[]; approval: boolean }) =>
    changeCells(periodId, { ...body, dryRun: false, reason: reason.value, overrideReasons: v.reasons, requestApproval: v.approval }),
  );
  const guard = useGuardedSave(
    check,
    (reasons) =>
      write.mutate(
        { reasons, approval: check?.outcome === "APPROVAL_REQUIRED" },
        {
          onSuccess: (r) => {
            toast.success(r.requestId ? t("requested") : r.newVersionCreated ? t("savedVersion", { version: r.versionNo, count: r.affectedStaffIds.length }) : t("saved"));
            onSaved();
          },
          onError: showError,
        },
      ),
    write.isPending,
  );
  const blockedPeople = new Set(blockingItems(check).map((i) => i.staffId));
  const remaining = changes.filter((c) => !blockedPeople.has(c.staffId));
  const before = (c: CellChange) => rows.find((r) => r.staff.staffId === c.staffId)?.cells.find((x) => x.date === c.date)?.shiftCode ?? "OFF";

  return (
    <Modal
      title={t("title", { count: changes.length })}
      description={parts ? t("twoPeriods", parts) : undefined}
      onClose={onClose}
      footer={
        <>
          <CancelButton onClick={onClose} />
          {blockedPeople.size > 0 && remaining.length > 0 && (
            <Button type="button" size="md" variant="outline" onClick={() => setChanges(remaining)}>
              {t("removeBlocked")}
            </Button>
          )}
          <Button type="button" size="md" disabled={!check || guard.action === "CANNOT_SAVE" || !reason.ok || write.isPending} onClick={guard.start}>
            {label(guard.action, t("save"))}
          </Button>
        </>
      }
    >
      <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
        {changes.map((c) => (
          <li key={`${c.staffId}${c.date}`} className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{nameOf(c.staffId)}</span>
            <span className="text-muted-foreground">{fullDate(c.date)}</span>
            <ShiftChip code={before(c)} />
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            <ShiftChip code={c.shiftCode} />
          </li>
        ))}
      </ul>
      {dry.isError ? <QueryState isError onRetry={() => void dry.refetch()} /> : !dry.data ? <Checking /> : (
        <>
          <CheckResultPanel result={check} staffName={nameOf} />
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p className="font-semibold">{t("hours")}</p>
              {dry.data.hoursByStaff.slice(0, 6).map((h) => (
                <p key={h.staffId}>{nameOf(h.staffId)} · {t("hoursLine", { before: hours(h.before.dutyMinutes), after: hours(h.after.dutyMinutes), net: hours(h.after.netMinutes) })}</p>
              ))}
            </div>
            {dry.data.coverageDelta.length > 0 && (
              <div>
                <p className="font-semibold">{t("coverage")}</p>
                {dry.data.coverageDelta.slice(0, 6).map(({ before: b, after: a }) => (
                  <p key={`${a.date}${a.shiftCode}`} className={cn(a.status !== "OK" && "text-red-700")}>
                    {dayMonth(a.date)} {a.shiftCode}: {b.headcount} → {a.headcount} ({t("minimum", { count: a.minimum })})
                  </p>
                ))}
              </div>
            )}
          </div>
          {reason.needed && guard.action !== "CANNOT_SAVE" && (
            <>
              {reason.field}
              {guard.action !== "SEND_FOR_APPROVAL" && <Notice>{t("newVersion", { version: reason.nextVersion, count: dry.data.affectedStaffIds.length })}</Notice>}
            </>
          )}
        </>
      )}
      {guard.dialog}
    </Modal>
  );
}

// ── Swap (25b) ─────────────────────────────────────────────

export function SwapDialog({ periodId, versionNo, a, b, nameOf, onClose }: { periodId: number; versionNo: number; a: CellRef; b: CellRef; nameOf: NameOf; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.schedule.swap");
  const tc = useTranslations("RosterPlatform.schedule.change");
  const ts = useTranslations("RosterPlatform.schedule.suggestion");
  const showError = useScheduleError();
  const label = useSaveLabel();
  const reason = useEditReason(periodId);
  const base: Omit<SwapRequest, "dryRun"> = { expectedVersionNo: versionNo, a, b, context: { daysBefore: 1, daysAfter: 2 } };
  const dry = useDryRun(["swap", periodId, base], () => swapCells(periodId, { ...base, dryRun: true }));
  const data = dry.data;
  const [picked, setPicked] = useState<string | null>(null);
  const suggestion = data?.suggestions.find((s) => s.suggestionId === picked) ?? data?.suggestions[0];

  const write = useScheduleWrite((v: { reasons: OverrideReason[]; suggestionId: string | null; approval: boolean }) =>
    swapCells(periodId, { ...base, dryRun: false, applySuggestionId: v.suggestionId, reason: reason.value, overrideReasons: v.reasons, requestApproval: v.approval }),
  );
  const send = (reasons: OverrideReason[], suggestionId: string | null, outcome?: string) =>
    write.mutate(
      { reasons, suggestionId, approval: outcome === "APPROVAL_REQUIRED" },
      {
        onSuccess: (r) => {
          toast.success(r.requestId ? tc("requested") : t("saved"));
          onClose();
        },
        onError: showError,
      },
    );
  const only = useGuardedSave(data?.checkResult, (r) => send(r, null, data?.checkResult.outcome), write.isPending);
  const withSuggestion = useGuardedSave(suggestion?.checkResult, (r) => send(r, suggestion!.suggestionId, suggestion!.checkResult.outcome), write.isPending);

  return (
    <Modal
      wide
      title={data ? `${nameOf(a.staffId)} ↔ ${nameOf(b.staffId)}` : t("title")}
      description={`${t("title")} · ${fullDate(a.date)}`}
      onClose={onClose}
      footer={
        <>
          <CancelButton onClick={onClose} />
          <Button type="button" size="md" variant={suggestion ? "outline" : undefined} disabled={!data?.canSwapOnly || !reason.ok || write.isPending} title={data && !data.canSwapOnly ? t("blocked") : undefined} onClick={only.start}>
            {label(only.action, t("swapOnly"))}
          </Button>
          {suggestion && (
            <Button type="button" size="md" disabled={!reason.ok || write.isPending || withSuggestion.action === "CANNOT_SAVE"} onClick={withSuggestion.start}>
              {label(withSuggestion.action, t("swapAndApply"))}
            </Button>
          )}
        </>
      }
    >
      {dry.isError ? (
        <Notice tone="warn">{dry.error instanceof Error ? dry.error.message : t("blocked")}</Notice>
      ) : !data ? (
        <Checking />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-center text-sm">
              <thead>
                <tr className="bg-muted text-xs">
                  <th />
                  {data.preview[0].dates.map((d) => <th key={d} className="p-2 font-medium">{dowLabel(d)} {+d.slice(8)}</th>)}
                </tr>
              </thead>
              <tbody>
                {data.preview.flatMap((p) =>
                  (["before", "after"] as const).map((when) => (
                    <tr key={`${p.staffId}${when}`} className="border-t border-border">
                      <th className="whitespace-nowrap p-2 text-left font-medium">
                        {p.shortName} <span className="block text-xs font-normal text-muted-foreground">{t(when)}</span>
                      </th>
                      {p[when].map((code, i) => (
                        <td key={p.dates[i]} className="p-1">
                          <ShiftChip code={code} className={cn("w-full py-1.5", when === "after" && p.before[i] !== p.after[i] && "ring-2 ring-violet-600")} />
                        </td>
                      ))}
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-semibold">{t("check")}</p>
            {data.improvements.map((i) => (
              <p key={i.staffId} className="flex items-center gap-1.5 text-sm text-emerald-800">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {t("improved", { name: nameOf(i.staffId), before: i.params.before, after: i.params.after })}
              </p>
            ))}
            <CheckResultPanel result={data.checkResult} staffName={nameOf} />
          </div>
          {data.suggestions.map((s) => {
            const p = s.summary.params;
            return (
              <label key={s.suggestionId} className="flex gap-2 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm">
                {data.suggestions.length > 1 && <input type="radio" name="suggestion" checked={suggestion === s} onChange={() => setPicked(s.suggestionId)} />}
                <span>
                  <b className="text-blue-800">{t("suggestion")}</b>{" "}
                  {ts.has(s.summary.code) ? ts(s.summary.code, { from: nameOf(p.fromStaffId ?? 0), to: nameOf(p.toStaffId ?? 0), date: p.date ? fullDate(p.date) : "", code: p.shiftCode ?? "" }) : s.summary.code}
                  {" · "}
                  {ts(`outcome.${s.checkResult.outcome}`)}
                </span>
              </label>
            );
          })}
          {reason.needed && (data.canSwapOnly || suggestion) && (
            <>
              {reason.field}
              <Notice>{tc("newVersion", { version: reason.nextVersion, count: data.affectedStaffIds.length })}</Notice>
            </>
          )}
        </>
      )}
      {only.dialog}
      {withSuggestion.dialog}
    </Modal>
  );
}

/** Keyboard-friendly way to start a swap: pick a name */
export function PickSwapDialog({ row, date, rows, onPick, onClose }: { row: PersonRow; date: string; rows: PersonRow[]; onPick: (r: PersonRow) => void; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.schedule.swap");
  const [q, setQ] = useState("");
  const list = rows.filter((r) => {
    const c = r.cells.find((x) => x.date === date);
    return r !== row && c?.editable && c.shiftCode && c.leave?.status !== "APPROVED" && `${r.staff.shortName} ${r.staff.nameEn ?? ""} ${r.staff.employeeNo}`.toLowerCase().includes(q.trim().toLowerCase());
  });
  return (
    <Modal title={t("pickTitle", { name: row.staff.shortName })} description={fullDate(date)} onClose={onClose}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} aria-label={t("search")} className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm" />
      <ul className="max-h-80 divide-y divide-border overflow-y-auto">
        {list.map((r) => (
          <li key={r.staff.staffId}>
            <button type="button" onClick={() => onPick(r)} className="flex w-full items-center justify-between gap-2 px-2 py-2 text-left text-sm hover:bg-muted">
              <span>
                <b className="font-medium">{r.staff.shortName}</b> <span className="text-muted-foreground">{r.staff.employeeNo} · {r.staff.position === "CS" ? r.staff.licenseCategories.join("/") : "Mech"}</span>
              </span>
              <ShiftChip code={r.cells.find((x) => x.date === date)!.shiftCode!} />
            </button>
          </li>
        ))}
        {!list.length && <li className="py-6 text-center text-sm text-muted-foreground">{t("nobody")}</li>}
      </ul>
    </Modal>
  );
}

// ── Find a replacement ─────────────────────────────────────

export function ReplacementDialog({ periodId, row, date, onPick, onClose }: { periodId: number; row: PersonRow; date: string; onPick: (changes: CellChange[]) => void; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.schedule.replace");
  const query = useCellCandidates(periodId, row.staff.staffId, date);
  return (
    <Modal title={t("title", { name: row.staff.shortName })} description={fullDate(date)} onClose={onClose}>
      {!query.data ? (
        <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={3} />
      ) : !query.data.candidates.length ? (
        <EmptyState>{t("none")}</EmptyState>
      ) : (
        query.data.candidates.map((c) => (
          <button key={c.staffId} type="button" onClick={() => onPick(c.changes)} className="block w-full rounded-md border border-border p-3 text-left text-sm hover:bg-muted">
            <span className="flex justify-between gap-2">
              <b>{c.shortName}</b>
              <span className={cn("text-xs font-semibold", c.checkResult.outcome === "PASS" ? "text-emerald-700" : "text-amber-700")}>{t(`outcome.${c.checkResult.outcome}`)}</span>
            </span>
            <span className="text-xs text-muted-foreground">
              {t("facts", { nights: c.fairness.nightShiftsInPeriod, ot: hours(c.fairness.otMinutesInPeriod), rest: formatDuration(c.fairness.restBeforeMinutes) })}
            </span>
          </button>
        ))
      )}
    </Modal>
  );
}

// ── History ────────────────────────────────────────────────

export function HistoryDialog({ periodId, row, date, onClose }: { periodId: number; row: PersonRow; date: string; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.schedule.history");
  const { timezone, timeDisplay } = useRosterContext();
  const reasonText = useReasonText(REASON_CONTEXT);
  const query = useChangeLog(periodId, { staffId: row.staff.staffId, date });
  return (
    <Modal title={t("title", { name: row.staff.shortName })} description={fullDate(date)} onClose={onClose}>
      {!query.data ? (
        <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={3} />
      ) : !query.data.length ? (
        <EmptyState>{t("none")}</EmptyState>
      ) : (
        <ul className="space-y-2 text-sm">
          {query.data.map((l) => (
            <li key={l.changeId} className="rounded-md border border-border p-2">
              <p className="flex items-center gap-2">
                <ShiftChip code={l.before} /> → <ShiftChip code={l.after} /> <span className="text-muted-foreground">v{l.versionNo} · {t(`channel.${l.channel}`)}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                {formatStationDateTime(l.at, timezone, timeDisplay)} · {l.actor.shortName}
                {l.reason && ` · ${reasonText(l.reason)}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
