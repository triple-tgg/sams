"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { Check, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CheckResultPanel, useRosterAccess, useRosterContext } from "@/components/roster";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { canDo } from "@/lib/roster/access";
import { RosterApiError } from "@/lib/api/roster-platform/common/client";
import type { CheckResult, Reason } from "@/lib/api/roster-platform/common/types";
import * as api from "@/lib/api/roster-platform/auto-roster/api";
import { isRunning, useRun, useRunChanges, useRunResult, useRunWrite, useRuns } from "@/lib/api/roster-platform/auto-roster/hooks";
import type * as T from "@/lib/api/roster-platform/auto-roster/types";
import { scheduleKeys, usePeriod, usePeriods } from "@/lib/api/roster-platform/schedule/hooks";
import { dayMonth, monthLabel, rangeLabel } from "@/lib/roster/schedule/grid";
import { EMPTY_REASON, EmptyState, ReasonPicker, cleanReason, fieldClass, useReasonValid } from "../../flights/_shared/AssignBits";
import { useFlightNav } from "../../flights/_shared/useFlightFilter";
import { MetricsTable } from "../../publish/_shared/Compare";
import { CancelButton, Card, Field, Modal, Notice, ShiftChip, useScheduleError } from "../../schedule/_shared/common";
import { DataTable, Tag, useDateTime, type Tone } from "../../settings/_shared/common";
import { Check as Tick, Loaded, useHref } from "../../staff/_shared/common";

const TONE: Record<T.RunStatus, Tone> = { INPUT_CHECK: "amber", READY: "grey", QUEUED: "blue", COMPUTING: "blue", COMPLETED: "violet", FAILED: "red", CANCELLED: "grey", ACCEPTED: "green", STALE: "amber" };

function useRunError() {
  const t = useTranslations("RosterPlatform.autoRoster.errors");
  const fallback = useScheduleError();
  return (err: unknown) => {
    const code = err instanceof RosterApiError ? err.errorCode : "";
    if (["RUN_IN_PROGRESS", "INPUT_CHECK_BLOCKED", "INVALID_STATE"].includes(code)) toast.error(t(code));
    else fallback(err);
  };
}

export function AutoRoster() {
  const id = Number(useSearchParams().get("run")) || 0;
  return id ? <RunView key={id} id={id} /> : <RunList />;
}

// ── List ───────────────────────────────────────────────────

function RunList() {
  const t = useTranslations("RosterPlatform.autoRoster");
  const nav = useFlightNav();
  const at = useDateTime();
  const { stationCode, me } = useRosterContext();
  const station = stationCode === "ALL" ? null : stationCode;
  const perm = useMenuPermission(MENU.ROSTER_AUTO_ROSTER);
  const q = useRuns(station);
  const [creating, setCreating] = useState(false);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{t("listHint")}</p>
        {perm.canCreate && canDo(me, "ROSTER_EDIT", station) && <Button type="button" size="md" onClick={() => setCreating(true)}>{t("newRun")}</Button>}
      </div>
      <Loaded q={q}>
        {(list) => !list.length ? <EmptyState>{t("none")}</EmptyState> : (
          <DataTable head={[t("run"), t("station"), t("period"), t("statusLabel"), t("started"), t("by"), t("saved")]}>
            {list.map((r) => (
              <tr key={r.runId}>
                <td><button type="button" className="font-medium text-primary hover:underline" onClick={() => nav({ run: String(r.runId) })}>#{r.runNo}</button></td>
                <td>{r.stationCode}</td>
                <td className="whitespace-nowrap">{rangeLabel(r.startDate, r.endDate)}</td>
                <td><Tag tone={TONE[r.status]}>{t(`status.${r.status}`)}</Tag></td>
                <td className="whitespace-nowrap">{at(r.computedAt ?? r.createdAt)}</td>
                <td>{r.createdByName}</td>
                <td>{r.acceptedVersionNo ? `v${r.acceptedVersionNo}` : "—"}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </Loaded>
      {creating && <NewRun station={station} onClose={() => setCreating(false)} />}
    </div>
  );
}

function NewRun({ station, onClose }: { station: string | null; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.autoRoster");
  const nav = useFlightNav();
  const { me } = useRosterContext();
  const showError = useRunError();
  const periods = usePeriods({ stationCodes: station ? [station] : [], includeNotStarted: false });
  const list = (periods.data?.items ?? []).filter((p) => p.periodId && p.status === "DRAFT" && canDo(me, "ROSTER_EDIT", p.stationCode));
  const [picked, setPicked] = useState(0);
  const [dates, setDates] = useState<{ from?: string; to?: string }>({});
  const p = list.find((x) => x.periodId === picked) ?? list[0];
  const from = dates.from ?? p?.startDate ?? "";
  const to = dates.to ?? p?.endDate ?? "";
  const ok = !!p && from >= p.startDate && to <= p.endDate && from <= to;
  const write = useRunWrite(api.createRun);
  return (
    <Modal title={t("newRun")} description={t("newHint")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!ok || write.isPending} onClick={() => write.mutate({ stationCode: p!.stationCode, periodId: p!.periodId!, startDate: from, endDate: to, baseVersionNo: p!.currentVersion ?? 1 }, { onSuccess: (r) => nav({ run: String(r.runId) }), onError: showError })}>{t("start")}</Button></>}>
      <Loaded q={periods} rows={2}>
        {() => !p ? <EmptyState>{t("noDraft")}</EmptyState> : (
          <div className="space-y-3">
            <Field label={t("draft")}><select value={p.periodId!} onChange={(e) => { setPicked(Number(e.target.value)); setDates({}); }} className={fieldClass}>{list.map((x) => <option key={x.periodId} value={x.periodId!}>{x.stationCode} · {monthLabel(x.startDate)} · v{x.currentVersion}</option>)}</select></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("from")}><input type="date" value={from} min={p.startDate} max={to} onChange={(e) => setDates({ ...dates, from: e.target.value })} className={fieldClass} /></Field>
              <Field label={t("to")}><input type="date" value={to} min={from} max={p.endDate} onChange={(e) => setDates({ ...dates, to: e.target.value })} className={fieldClass} /></Field>
            </div>
          </div>
        )}
      </Loaded>
    </Modal>
  );
}

// ── One run ────────────────────────────────────────────────

const STEPS = ["inputs", "weights", "compute", "review"] as const;
type Step = (typeof STEPS)[number];

function RunView({ id }: { id: number }) {
  const t = useTranslations("RosterPlatform.autoRoster");
  const nav = useFlightNav();
  const q = useRun(id);
  return (
    <div className="space-y-4">
      <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => nav({ run: null, step: null })}>‹ {t("allRuns")}</button>
      <Loaded q={q}>{(run) => <RunSteps run={run} />}</Loaded>
    </div>
  );
}

function RunSteps({ run }: { run: T.AutoRosterRun }) {
  const t = useTranslations("RosterPlatform.autoRoster");
  const params = useSearchParams();
  const nav = useFlightNav();
  const at = useDateTime();
  const href = useHref();
  const perm = useMenuPermission(MENU.ROSTER_AUTO_ROSTER);
  const access = useRosterAccess(run.stationCode);
  const period = usePeriod(run.basePeriodId);
  const draft = period.data?.period.status === "DRAFT";
  const canEdit = perm.canEdit && access.can("ROSTER_EDIT") && run.status !== "ACCEPTED" && draft;
  const hasResult = !!run.computedAt && ["COMPLETED", "ACCEPTED", "STALE"].includes(run.status);
  const blocked = run.inputCheck.some((i) => i.level === "BLOCK");
  const asked = params.get("step") as Step | null;
  const open = (s: Step) => s === "inputs" || s === "weights" ? true : s === "compute" ? !blocked : hasResult;
  const auto: Step = hasResult ? "review" : isRunning(run.status) && !blocked ? "compute" : "inputs";
  const step = asked && STEPS.includes(asked) && open(asked) ? asked : auto;
  const go = (s: Step) => nav({ step: s });
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">{t("runTitle", { no: run.runNo })} <Tag tone={TONE[run.status]}>{t(`status.${run.status}`)}</Tag></h2>
        <p className="text-sm text-muted-foreground">{[run.stationCode, rangeLabel(run.startDate, run.endDate), t("people", { count: run.staffCount }), t("turnarounds", { count: run.turnaroundCount }), t("locked", { count: run.lockedCellCount }), run.computedAt && t("computedAt", { time: at(run.computedAt), sec: run.durationSec ?? 0 })].filter(Boolean).join(" · ")}</p>
      </div>
      {run.status === "STALE" && <Notice tone="warn">{t("staleHint")}</Notice>}
      {run.status === "FAILED" && <Notice tone="warn">{t("failed", { code: run.errorCode ?? "" })}</Notice>}
      {run.status === "ACCEPTED" && <Notice>{t("acceptedHint", { version: run.acceptedVersionNo ?? 0 })} <Link className="font-medium underline" href={href(`/roster/schedule?station=${run.stationCode}&view=month&from=${run.startDate}`)}>{t("openSchedule")}</Link></Notice>}
      {period.data && !draft && run.status !== "ACCEPTED" && <Notice>{t("notDraft")}</Notice>}
      <ol className="grid gap-2 sm:grid-cols-4">
        {STEPS.map((s, i) => (
          <li key={s}><button type="button" disabled={!open(s)} aria-current={s === step ? "step" : undefined} onClick={() => go(s)} className={cn("flex w-full items-center gap-2 rounded-md border px-3 py-2 text-left text-sm font-medium disabled:opacity-50", s === step ? "border-primary bg-primary/5 text-primary" : "border-border hover:bg-muted")}><span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs", s === step ? "bg-primary text-primary-foreground" : "bg-muted")}>{i + 1}</span>{t(`step.${s}`)}</button></li>
        ))}
      </ol>
      {step === "inputs" && <Inputs run={run} canEdit={canEdit} onNext={() => go("weights")} blocked={blocked} />}
      {step === "weights" && <Weights key={run.rowVersion} run={run} canEdit={canEdit && !isRunning(run.status)} onNext={blocked ? undefined : () => go("compute")} />}
      {step === "compute" && <Compute run={run} canEdit={canEdit} hasResult={hasResult} onStart={() => nav({ step: null })} onReview={() => go("review")} />}
      {step === "review" && <Review run={run} canEdit={canEdit && run.status === "COMPLETED"} current={period.data?.period.currentVersion ?? run.baseVersionNo} onRecompute={() => go("compute")} />}
    </div>
  );
}

const ICON = { OK: [Check, "bg-emerald-100 text-emerald-700"], WARN: [TriangleAlert, "bg-amber-100 text-amber-800"], BLOCK: [X, "bg-red-100 text-red-700"] } as const;
/** Where to correct each input */
const FIX: Record<string, [menu: (typeof MENU)[keyof typeof MENU], path: string]> = {
  FLIGHT_SCHEDULE: [MENU.FLIGHT_ROSTER, "/roster/flights"],
  MANNING_STANDARD: [MENU.ROSTER_SETTINGS, "/roster/settings/manning"],
  QUALIFICATIONS: [MENU.ROSTER_QUALIFICATIONS, "/roster/qualifications"],
  LEAVE_TRAINING_AVAILABILITY: [MENU.ROSTER_REQUESTS, "/roster/requests"],
  SHIFT_PATTERNS_EXCEPTIONS: [MENU.ROSTER_SETTINGS, "/roster/settings/shifts"],
  ROTATION_PLAN: [MENU.ROSTER_SCHEDULE, "/roster/schedule"],
  LOCKED_CELLS: [MENU.ROSTER_SCHEDULE, "/roster/schedule"],
};
function FixLink({ code, station }: { code: string; station: string }) {
  const t = useTranslations("RosterPlatform.autoRoster");
  const href = useHref();
  const [menu, path] = FIX[code];
  const { canView } = useMenuPermission(menu);
  return canView ? <Link href={href(`${path}?station=${station}`)} className="text-sm font-medium text-primary hover:underline">{t("openPage")}<span className="sr-only"> {t(`input.${code}.name`)}</span></Link> : null;
}
function Inputs({ run, canEdit, onNext, blocked }: { run: T.AutoRosterRun; canEdit: boolean; onNext: () => void; blocked: boolean }) {
  const t = useTranslations("RosterPlatform.autoRoster");
  const at = useDateTime();
  const showError = useRunError();
  const write = useRunWrite(() => api.validateRun(run.runId));
  return (
    <Card title={t("inputsTitle")} action={canEdit && <Button type="button" size="sm" variant="outline" disabled={write.isPending || isRunning(run.status) && !blocked} onClick={() => write.mutate(undefined, { onError: showError, onSuccess: () => toast.success(t("checked")) })}>{t("recheck")}</Button>}>
      <ul className="divide-y divide-border">
        {run.inputCheck.map((i) => {
          const [Icon, cls] = ICON[i.level];
          return (
            <li key={i.code} className="flex items-start gap-3 py-2 text-sm">
              <Icon className={cn("mt-0.5 h-5 w-5 shrink-0 rounded-full p-1", cls)} aria-label={t(`level.${i.level}`)} />
              <span className="flex-1"><b className="font-medium">{t.has(`input.${i.code}.name`) ? t(`input.${i.code}.name`) : i.code}</b>{t.has(`input.${i.code}.${i.level}`) && <span className="block text-muted-foreground">{t(`input.${i.code}.${i.level}`, i.params)}</span>}</span>
              {FIX[i.code] && <FixLink code={i.code} station={run.stationCode} />}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">{t("checkedAt", { time: at(run.inputCheckedAt) })}</p><Button type="button" size="md" disabled={blocked} onClick={onNext}>{t("next")}</Button></div>
    </Card>
  );
}

function Weights({ run, canEdit, onNext }: { run: T.AutoRosterRun; canEdit: boolean; onNext?: () => void }) {
  const t = useTranslations("RosterPlatform.autoRoster");
  const name = useTranslations("RosterPlatform.settings.rules");
  const href = useHref();
  const settings = useMenuPermission(MENU.ROSTER_SETTINGS).canView;
  const showError = useRunError();
  const [w, setW] = useState<Record<number, number>>(() => Object.fromEntries(run.softWeights.map((x) => [x.ruleId, x.weight])));
  const dirty = run.softWeights.some((x) => x.weight !== w[x.ruleId]);
  const write = useRunWrite(() => api.saveWeights(run.runId, { rowVersion: run.rowVersion, softWeights: run.softWeights.map((x) => ({ ruleId: x.ruleId, weight: w[x.ruleId] })) }));
  const label = (ns: "name" | "soft", code: string) => (name.has(`${ns}.${code}`) ? name(`${ns}.${code}`) : code);
  const next = () => (dirty ? write.mutate(undefined, { onSuccess: onNext, onError: showError }) : onNext?.());
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card title={name("hardTitle")} action={settings && <Link href={href("/roster/settings/rules")} className="text-sm font-medium text-primary hover:underline">{t("editRules")}</Link>}>
        <p className="text-sm text-muted-foreground">{t("hardHint")}</p>
        <ul className="space-y-1.5 text-sm">{run.hardRules.map((r) => <li key={r.ruleId} className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />{label("name", r.code)}</li>)}</ul>
      </Card>
      <Card title={name("softTitle")} action={canEdit && run.softWeights.some((x) => w[x.ruleId] !== x.defaultWeight) && <Button type="button" size="sm" variant="outline" onClick={() => setW(Object.fromEntries(run.softWeights.map((x) => [x.ruleId, x.defaultWeight])))}>{t("reset")}</Button>}>
        <p className="text-sm text-muted-foreground">{t("softHint")}</p>
        {run.softWeights.map((x) => (
          <label key={x.ruleId} className="grid grid-cols-[minmax(0,1fr)_minmax(0,9rem)_4.5rem] items-center gap-3 text-sm">
            <span>{label("soft", x.code)}</span>
            <input type="range" min={0} max={10} value={w[x.ruleId]} disabled={!canEdit} onChange={(e) => setW({ ...w, [x.ruleId]: Number(e.target.value) })} className="w-full accent-primary" />
            <span className="tabular-nums"><b>{w[x.ruleId]}</b>{w[x.ruleId] !== x.defaultWeight && <span className="ml-1 text-xs text-muted-foreground">{t("usual", { value: x.defaultWeight })}</span>}</span>
          </label>
        ))}
        {onNext && <div className="text-right"><Button type="button" size="md" disabled={write.isPending} onClick={next}>{dirty ? t("saveNext") : t("next")}</Button></div>}
      </Card>
    </div>
  );
}

function Compute({ run, canEdit, hasResult, onStart, onReview }: { run: T.AutoRosterRun; canEdit: boolean; hasResult: boolean; onStart: () => void; onReview: () => void }) {
  const t = useTranslations("RosterPlatform.autoRoster");
  const showError = useRunError();
  const start = useRunWrite(() => api.computeRun(run.runId, run.rowVersion));
  const stop = useRunWrite(() => api.cancelRun(run.runId));
  const busy = run.status === "QUEUED" || run.status === "COMPUTING";
  const pct = run.progress?.pct ?? 0;
  return (
    <Card title={t("step.compute")}>
      {busy ? (
        <div className="space-y-2" aria-live="polite">
          <div className="h-3 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t("step.compute")}><div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} /></div>
          <p className="text-sm text-muted-foreground">{t(`phase.${run.progress?.phase ?? "LOADING"}`)} · {pct}%{run.progress?.etaSec ? ` · ${t("eta", { sec: run.progress.etaSec })}` : ""}</p>
          {canEdit && <Button type="button" size="md" variant="outline" color="destructive" disabled={stop.isPending} onClick={() => stop.mutate(undefined, { onError: showError })}>{t("stop")}</Button>}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t("computeHint")}</p>
          <div className="flex gap-2">
            {canEdit && <Button type="button" size="md" disabled={start.isPending} onClick={() => start.mutate(undefined, { onSuccess: onStart, onError: showError })}>{t(hasResult ? "recompute" : "compute")}</Button>}
            {hasResult && <Button type="button" size="md" variant="outline" onClick={onReview}>{t("step.review")}</Button>}
          </div>
        </div>
      )}
    </Card>
  );
}

// ── Review ─────────────────────────────────────────────────

function Review({ run, canEdit, current, onRecompute }: { run: T.AutoRosterRun; canEdit: boolean; current: number; onRecompute: () => void }) {
  const t = useTranslations("RosterPlatform.autoRoster");
  const q = useRunResult(run.runId, run.computedAt);
  return <Loaded q={q}>{(d) => <ReviewBody run={run} d={d} canEdit={canEdit} current={current} onRecompute={onRecompute} key={t("run") + run.computedAt} />}</Loaded>;
}

function ReviewBody({ run, d, canEdit, current, onRecompute }: { run: T.AutoRosterRun; d: T.RunResult; canEdit: boolean; current: number; onRecompute: () => void }) {
  const t = useTranslations("RosterPlatform.autoRoster");
  const nav = useFlightNav();
  const qc = useQueryClient();
  const showError = useRunError();
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [reason, setReason] = useState<Reason>(EMPTY_REASON);
  const [skip, setSkip] = useState<number[]>([]);
  const [list, setList] = useState(false);
  const [blocked, setBlocked] = useState<CheckResult | null>(null);
  const [changed, setChanged] = useState<number | null>(null);
  const changes = useRunChanges(run.runId, run.computedAt, list || skip.length > 0);
  const people = [...new Map((changes.data ?? []).map((c) => [c.staffId, c.shortName]))];
  const picked = d.unresolvedSlots.flatMap((s) => s.alternatives.filter((a) => a.alternativeId === choice[s.slotId]));
  const warnings = picked.flatMap((a) => a.checkResult.items.filter((i) => i.severity === "WARN"));
  const reasonOk = useReasonValid("ROSTER_EDIT", reason, warnings.length > 0);
  const write = useRunWrite((expectedVersionNo: number) => {
    const r = cleanReason(reason);
    return api.acceptRun(run.runId, {
      mode: skip.length ? "PARTIAL" : "ALL", include: skip.length ? { staffIds: people.map(([id]) => id).filter((id) => !skip.includes(id)) } : undefined,
      unresolvedDecisions: Object.entries(choice).filter(([, v]) => v).map(([slotId, alternativeId]) => ({ slotId, alternativeId })), expectedVersionNo,
      overrideReasons: [...new Set(warnings.map((w) => w.ruleCode))].map((ruleCode) => ({ ruleCode, reasonCode: r.code, text: r.text })),
    });
  });
  const accept = (version: number) => {
    setBlocked(null);
    write.mutate(version, {
      onSuccess: (r) => { setChanged(null); toast.success(t("accepted", { version: r.versionNo, count: r.appliedCellCount })); nav({ step: null }); },
      onError: (err) => {
        const e = err instanceof RosterApiError ? err : null;
        if (e?.errorCode === "VERSION_CONFLICT") { setChanged((e.data as { currentVersion?: number } | null)?.currentVersion ?? current); void qc.invalidateQueries({ queryKey: scheduleKeys.all }); }
        else if (e?.errorCode === "RULE_BLOCKED" && e.checkResult) setBlocked(e.checkResult);
        else showError(err);
      },
    });
  };
  const none = people.length > 0 && skip.length >= people.length;
  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title={t("compareTitle")} action={<button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => setList(true)}>{t("viewChanges", { count: d.changedCellCount })}</button>}>
          <MetricsTable base={d.metrics.base} target={d.metrics.solver} baseLabel={`v${d.baseVersionNo}`} targetLabel={t("solver")} />
        </Card>
        <Card title={t("unresolved", { count: d.unresolvedSlots.length })}>
          {!d.unresolvedSlots.length && <p className="text-sm text-muted-foreground">{t("allFilled")}</p>}
          {d.unresolvedSlots.map((s) => <Slot key={s.slotId} s={s} value={choice[s.slotId] ?? ""} disabled={!canEdit} onChange={(v) => setChoice({ ...choice, [s.slotId]: v })} />)}
          {canEdit && warnings.length > 0 && <div className="space-y-2"><p className="text-sm">{t("reasonHint")}</p><ReasonPicker context="ROSTER_EDIT" value={reason} onChange={setReason} /></div>}
        </Card>
      </div>
      <Nights d={d} />
      {blocked && <div className="space-y-2"><p className="text-sm font-medium">{t("blockedHint")}</p><CheckResultPanel result={blocked} /></div>}
      {canEdit && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {skip.length > 0 && <span className="text-sm text-muted-foreground">{t("leftOut", { count: skip.length })}</span>}
          <Button type="button" size="md" variant="outline" onClick={onRecompute}>{t("recompute")}</Button>
          <Button type="button" size="md" disabled={write.isPending || none || (skip.length > 0 && !changes.data) || (warnings.length > 0 && !reasonOk)} onClick={() => accept(run.baseVersionNo)}>{t("accept", { version: current + 1 })}</Button>
        </div>
      )}
      {list && (
        <Modal wide title={t("changesTitle")} description={canEdit ? t("changesHint") : undefined} onClose={() => setList(false)} footer={<CancelButton onClick={() => setList(false)}>{t("done")}</CancelButton>}>
          <Loaded q={changes}>
            {(rows) => !rows.length ? <EmptyState>{t("noChanges")}</EmptyState> : (
              <ul className="divide-y divide-border">
                {people.map(([id, name]) => (
                  <li key={id} className="grid gap-1 py-2 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
                    {canEdit ? <Tick checked={!skip.includes(id)} onChange={(on) => setSkip(on ? skip.filter((x) => x !== id) : [...skip, id])}>{name}</Tick> : <span>{name}</span>}
                    <span className={cn("flex flex-wrap items-center gap-3", skip.includes(id) && "opacity-40")}>{rows.filter((c) => c.staffId === id).map((c) => <span key={c.date} className="whitespace-nowrap">{dayMonth(c.date)} <ShiftChip code={c.before} /> → <ShiftChip code={c.after} /></span>)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Loaded>
        </Modal>
      )}
      {changed !== null && (
        <Modal title={t("conflictTitle")} description={t("conflictHint", { version: changed })} onClose={() => setChanged(null)} footer={<><CancelButton onClick={() => setChanged(null)} /><Button type="button" size="md" variant="outline" onClick={() => { setChanged(null); onRecompute(); }}>{t("recompute")}</Button><Button type="button" size="md" disabled={write.isPending} onClick={() => accept(changed)}>{t("acceptLatest")}</Button></>}>{null}</Modal>
      )}
    </div>
  );
}

function Slot({ s, value, onChange, disabled }: { s: T.UnresolvedSlot; value: string; onChange: (v: string) => void; disabled: boolean }) {
  const t = useTranslations("RosterPlatform.autoRoster");
  const at = useDateTime();
  const why = (codes: string[]) => codes.map((c) => (t.has(`why.${c}`) ? t(`why.${c}`) : c)).join(", ");
  return (
    <fieldset disabled={disabled} className="space-y-2 text-sm">
      <legend className="font-medium">{at(s.startAt)} – {at(s.endAt, "HH:mm")} · {[s.requirement.category, s.requirement.aircraftTypeCode, s.requirement.crs && "CRS", s.requirement.airlineCode].filter(Boolean).join(" ")}</legend>
      <p className="text-muted-foreground">{t("eligible", { count: s.eligibleStaff.length })} {s.eligibleStaff.map((e) => `${e.shortName} (${why(e.blockedBy)})`).join(", ")}</p>
      {[...s.alternatives, null].map((a) => {
        const out = a?.checkResult.outcome;
        return (
          <label key={a?.alternativeId ?? "none"} className={cn("flex items-start gap-2 rounded-md border border-border p-2", out === "BLOCK" && "opacity-60")}>
            <input type="radio" name={s.slotId} className="mt-1 accent-primary" checked={value === (a?.alternativeId ?? "")} disabled={out === "BLOCK"} onChange={() => onChange(a?.alternativeId ?? "")} />
            <span className="flex-1">{a ? t(`alt.${a.kind}`, { name: a.shortName ?? "", hours: (a.otMinutes ?? 0) / 60, station: a.fromStationCode ?? "" }) : t("alt.NONE")}{a && a.checkResult.items.length > 0 && <span className="mt-1 block"><CheckResultPanel result={a.checkResult} /></span>}</span>
            {out && <Tag tone={out === "PASS" ? "green" : out === "BLOCK" ? "red" : "amber"}>{t(`outcome.${out}`)}</Tag>}
          </label>
        );
      })}
    </fieldset>
  );
}

function Nights({ d }: { d: T.RunResult }) {
  const t = useTranslations("RosterPlatform.autoRoster");
  const rows = [...d.nightDistribution].sort((a, b) => b.cumulativePrevious + b.thisRun - a.cumulativePrevious - a.thisRun);
  const max = Math.max(1, d.teamNightAverage, ...rows.map((r) => r.cumulativePrevious + r.thisRun));
  return (
    <Card title={t("nights")}>
      <p className="flex flex-wrap gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-sm bg-primary" />{t("nightsBefore")}</span><span className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-sm bg-primary/40" />{t("nightsRun")}</span><span className="flex items-center gap-1"><i className="inline-block h-3 border-l-2 border-dashed border-slate-700" />{t("nightsAvg", { value: d.teamNightAverage })}</span></p>
      <div className="relative max-h-80 overflow-y-auto">
        <ul className="space-y-1">
          {rows.map((r) => (
            <li key={r.staffId} className="grid grid-cols-[7rem_minmax(0,1fr)_3.5rem] items-center gap-2 text-xs">
              <span className="truncate">{r.shortName}</span>
              <span className="relative flex h-4" aria-hidden="true"><i className="rounded-l bg-primary" style={{ width: `${(r.cumulativePrevious / max) * 100}%` }} /><i className="rounded-r bg-primary/40" style={{ width: `${(r.thisRun / max) * 100}%` }} /><i className="absolute -inset-y-1 border-l-2 border-dashed border-slate-700" style={{ left: `${(d.teamNightAverage / max) * 100}%` }} /></span>
              <span className="tabular-nums">{r.cumulativePrevious} + {r.thisRun}</span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
