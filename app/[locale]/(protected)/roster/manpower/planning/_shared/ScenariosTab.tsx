"use client";

/** Scenarios (prototype 21a): compare up to four ways to staff a station, then send the choice to the LM Manager. */
import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useRosterContext } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/manpower/api";
import { useManpower } from "@/lib/api/roster-platform/manpower/hooks";
import { OPTION_KINDS, REVIEW_METRICS, TRIGGER_KINDS } from "@/lib/api/roster-platform/manpower/types";
import type * as T from "@/lib/api/roster-platform/manpower/types";
import { formatDuration } from "@/lib/roster/time";
import { EMPTY_REASON, EmptyState, ReasonPicker, cleanReason, fieldClass, useReasonValid } from "../../../flights/_shared/AssignBits";
import { useFlightNav } from "../../../flights/_shared/useFlightFilter";
import { CancelButton, Card, Field, Modal, Notice, useReasonText } from "../../../schedule/_shared/common";
import { ConfirmModal, NumberInput, Tag, fullDay, type Tone } from "../../../settings/_shared/common";
import { Check, Loaded, useStationScope } from "../../../staff/_shared/common";
import { CommentModal, FileButton, isMonth, signed, useMpLabel, useMpMenu, useMpSave, useOneStation, useParam, ym } from "./common";

const TONE: Record<T.ScenarioStatus, Tone> = { DRAFT: "grey", SAVED: "grey", PENDING_APPROVAL: "amber", APPROVED: "blue", REJECTED: "red", APPLIED: "green", REVIEW_DUE: "violet", ARCHIVED: "grey" };
const can = (s: T.Scenario, a: T.ScenarioAction) => s.allowedActions.includes(a);

export function ScenariosTab({ plan }: { plan: T.ManpowerPlan }) {
  const t = useTranslations("RosterPlatform.manpower.scenario");
  const menu = useMpMenu();
  const nav = useFlightNav();
  const { station } = useStationScope();
  const picked = Number(useParam("scenarioId"));
  const template = useParam("new");
  const [adding, setAdding] = useState(false);
  const q = useManpower(["scenarios", station], () => api.searchScenarios(station), { keep: true });
  const open = adding || (!!template && menu.canCreate);
  const close = () => (setAdding(false), template && nav({ new: null }));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-muted-foreground">{t("hint")}</p>{menu.canCreate && <Button type="button" size="sm" onClick={() => setAdding(true)}><Plus className="mr-1 h-4 w-4" aria-hidden="true" />{t("add")}</Button>}</div>
      <Loaded q={q}>
        {(list) => {
          const id = list.some((s) => s.scenarioId === picked) ? picked : list[0]?.scenarioId;
          if (!id) return <EmptyState>{t("none")}</EmptyState>;
          return (
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
              <ul className="space-y-2">
                {list.map((s) => (
                  <li key={s.scenarioId}>
                    <button type="button" aria-current={s.scenarioId === id ? "true" : undefined} onClick={() => nav({ scenarioId: String(s.scenarioId) })} className={cn("w-full rounded-md border p-3 text-left text-sm", s.scenarioId === id ? "border-primary bg-primary/5" : "border-border hover:bg-muted")}>
                      <b className="block">{s.title}</b>
                      <span className="block text-xs text-muted-foreground">{s.stationCodes.join(", ")} · {ym(s.periodFrom)}</span>
                      <Tag tone={TONE[s.status]}>{t(`status.${s.status}`)}</Tag>
                      {s.decision && <span className="mt-1 block text-xs text-muted-foreground">{t(s.decision.followsRecommendation ? "chose" : "choseOther", { label: s.options.find((o) => o.optionId === s.decision!.optionId)?.label ?? "" })}</span>}
                    </button>
                  </li>
                ))}
              </ul>
              <Detail key={id} id={id} plan={plan} />
            </div>
          );
        }}
      </Loaded>
      {open && <ScenarioModal template={template} plan={plan} onClose={close} onDone={(id) => nav({ new: null, scenarioId: String(id) })} />}
    </div>
  );
}

function Detail({ id, plan }: { id: number; plan: T.ManpowerPlan }) {
  const q = useManpower(["scenario", id], () => api.getScenario(id), { poll: (s) => s.evaluation.status === "RUNNING" });
  return <Loaded q={q}>{(s) => <DetailBody s={s} plan={plan} />}</Loaded>;
}

function DetailBody({ s, plan }: { s: T.Scenario; plan: T.ManpowerPlan }) {
  const t = useTranslations("RosterPlatform.manpower.scenario");
  const menu = useMpMenu();
  const nav = useFlightNav();
  const [dialog, setDialog] = useState<"edit" | "option" | "approve" | "reject" | "apply" | "delete" | null>(null);
  const [option, setOption] = useState<T.ScenarioOption | null>(null);
  const [choice, setChoice] = useState<number | null>(null);
  const close = () => (setDialog(null), setOption(null));
  const evaluate = useMpSave(() => api.evaluateScenario(s.scenarioId), t("evaluating"));
  const act = useMpSave((v: { action: "approve" | "reject"; comment?: string }) => api.actOnScenario(s.scenarioId, v.action, { comment: v.comment, rowVersion: s.rowVersion }));
  const apply = useMpSave(() => api.applyScenario(s.scenarioId, plan.planYear, s.rowVersion), t("applied"));
  const remove = useMpSave(() => (can(s, "DELETE") ? api.deleteScenario(s.scenarioId) : api.archiveScenario(s.scenarioId)));
  const removeOption = useMpSave((oid: number) => api.deleteOption(s.scenarioId, oid));
  const running = s.evaluation.status === "RUNNING";
  const done = s.evaluation.status === "DONE";
  const canEdit = menu.canEdit && can(s, "EDIT");
  const canRemove = menu.canDelete && (can(s, "DELETE") || can(s, "ARCHIVE"));
  const d = s.trigger.demandDelta;
  const trigger = [t(`trigger.${s.trigger.kind}`), t("from", { month: ym(s.periodFrom) }), d?.flightsPerWeek && t("flights", { count: d.flightsPerWeek }), d?.timeWindow && `${d.timeWindow.from}–${d.timeWindow.to}`, s.trigger.sourceText].filter(Boolean).join(" · ");
  const shown = choice ?? s.decision?.optionId ?? null;
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h2 className="font-semibold">{s.title} <Tag tone={TONE[s.status]}>{t(`status.${s.status}`)}</Tag></h2><p className="text-sm text-muted-foreground">{trigger}</p></div>
        <span className="flex flex-wrap gap-2">
          {menu.canExport && can(s, "EXPORT") && <FileButton run={() => api.exportScenario(s.scenarioId)}>{t("export")}</FileButton>}
          {canEdit && <Button type="button" size="sm" variant="outline" onClick={() => setDialog("edit")}>{t("edit")}</Button>}
          {canRemove && <Button type="button" size="sm" variant="outline" color="destructive" onClick={() => setDialog("delete")}>{t(can(s, "DELETE") ? "delete" : "archive")}</Button>}
          {menu.canEdit && can(s, "EVALUATE") && s.options.length > 0 && !done && <Button type="button" size="sm" disabled={running || evaluate.pending} onClick={() => evaluate.save(undefined)}>{running && <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />}{t(running ? "evaluating" : "evaluate")}</Button>}
        </span>
      </div>
      {s.status === "REVIEW_DUE" && <Notice tone="warn">{t("reviewDue")} {s.decision?.reviewConditions.filter((c) => c.triggeredAt).map((c) => t("reviewMet", { metric: t(`metric.${c.metric}`), station: c.stationCode, value: c.lastValue ?? 0, limit: c.threshold })).join(" · ")}</Notice>}
      {s.status === "APPLIED" && s.appliedToPlanVersion && <Notice>{t("appliedTo", { version: s.appliedToPlanVersion })}</Notice>}
      {s.status === "REJECTED" && s.decision?.rejectReason && <Notice tone="warn">{t("rejectedFor", { reason: s.decision.rejectReason })}</Notice>}
      {s.options.length > 0 && <Timeline id={s.scenarioId} version={s.rowVersion} />}
      <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
        {s.options.map((o) => <OptionCard key={o.optionId} s={s} o={o} running={running} selected={shown === o.optionId} canEdit={canEdit} onChoose={menu.canEdit && can(s, "DECIDE") && done ? () => setChoice(o.optionId) : undefined} onEdit={() => (setOption(o), setDialog("option"))} onDelete={() => removeOption.save(o.optionId)} />)}
        {canEdit && s.options.length < 4 && <button type="button" className="min-h-32 rounded-lg border border-dashed border-border text-sm font-medium text-primary hover:bg-muted" onClick={() => setDialog("option")}>+ {t("addOption")}</button>}
      </div>
      {choice !== null && done && can(s, "DECIDE") ? <Decide key={choice} s={s} optionId={choice} onClose={() => setChoice(null)} /> : s.decision && <Decision s={s} />}
      <div className="flex flex-wrap gap-2">
        {menu.canEdit && can(s, "APPROVE") && <Button type="button" size="md" onClick={() => setDialog("approve")}>{t("approve")}</Button>}
        {menu.canEdit && can(s, "REJECT") && <Button type="button" size="md" variant="outline" color="destructive" onClick={() => setDialog("reject")}>{t("reject")}</Button>}
        {menu.canEdit && can(s, "APPLY") && <Button type="button" size="md" onClick={() => setDialog("apply")}>{t("apply")}</Button>}
      </div>
      {dialog === "edit" && <ScenarioModal value={s} plan={plan} template={null} onClose={close} onDone={() => undefined} />}
      {dialog === "option" && <OptionModal s={s} value={option} onClose={close} />}
      {dialog === "approve" && <ConfirmModal title={t("approveTitle")} confirm={t("approve")} pending={act.pending} onClose={close} onConfirm={() => act.save({ action: "approve" }, close)} />}
      {dialog === "reject" && <CommentModal title={t("rejectTitle")} confirm={t("reject")} pending={act.pending} onClose={close} onConfirm={(comment) => act.save({ action: "reject", comment }, close)} />}
      {dialog === "apply" && <ConfirmModal title={t("applyTitle")} description={t("applyHint", { year: plan.planYear })} confirm={t("apply")} pending={apply.pending} onClose={close} onConfirm={() => apply.save(undefined, (r) => nav({ tab: "plan", plan: String(r.planId) }))} />}
      {dialog === "delete" && <ConfirmModal title={t("deleteTitle", { title: s.title })} confirm={t(can(s, "DELETE") ? "delete" : "archive")} danger pending={remove.pending} onClose={close} onConfirm={() => remove.save(undefined, () => (close(), nav({ scenarioId: null })))} />}
    </div>
  );
}

// ── 24-hour chart ──────────────────────────────────────────

const minutes = (v: string) => +v.slice(0, 2) * 60 + +v.slice(3, 5);
/** A band past midnight becomes two pieces */
const pieces = (start: string, end: string) => {
  const [a, b] = [minutes(start), minutes(end)];
  return b > a ? [[a, b]] : b === 0 ? [[a, 1440]] : [[a, 1440], [0, b]];
};
function Timeline({ id, version }: { id: number; version: number }) {
  const t = useTranslations("RosterPlatform.manpower.scenario");
  const q = useManpower(["timeline", id, version], () => api.getScenarioTimeline(id), { keep: true });
  return (
    <Card title={t("timeline")}>
      <Loaded q={q} rows={3}>
        {(d) => {
          const max = Math.max(1, ...d.groundAircraft.map((g) => g.count));
          return (
            <div className="relative overflow-x-auto">
              <div className="min-w-[36rem] space-y-1.5 text-xs">
                <div className="flex items-end gap-2">
                  <span className="w-16 shrink-0 text-muted-foreground">{t("onGround")}</span>
                  <ul className="flex h-14 flex-1 items-end border-b border-border">{d.groundAircraft.map((g) => <li key={g.hour} className="flex h-full flex-1 flex-col justify-end px-px" title={t("groundHint", { hour: `${String(g.hour).padStart(2, "0")}:00`, count: g.count, fresh: g.newFlights })}><span className="sr-only">{t("groundHint", { hour: `${String(g.hour).padStart(2, "0")}:00`, count: g.count, fresh: g.newFlights })}</span><span className="bg-primary" style={{ height: `${(g.newFlights / max) * 100}%` }} aria-hidden="true" /><span className="bg-primary/35" style={{ height: `${((g.count - g.newFlights) / max) * 100}%` }} aria-hidden="true" /></li>)}</ul>
                </div>
                {d.options.map((o) => (
                  <div key={o.optionId} className="flex items-center gap-2">
                    <span className="w-16 shrink-0 font-medium">{t("option", { label: o.label })}</span>
                    <div className="relative h-5 flex-1 rounded bg-muted">
                      {o.bands.flatMap((b, i) => pieces(b.start, b.end).map(([from, to]) => <span key={`${i}-${from}`} title={`${b.shiftCode ?? t("ot")} ${b.start}–${b.end}`} className={cn("absolute inset-y-0 overflow-hidden rounded px-1 text-[10px] leading-5 text-white", b.kind === "SHIFT" ? "bg-primary" : "bg-amber-600")} style={{ left: `${from / 14.4}%`, width: `${(to - from) / 14.4}%`, ...(o.bands.length > 1 ? { opacity: 0.85 } : {}) }}>{b.kind === "SHIFT" ? b.shiftCode : t("ot")}</span>))}
                    </div>
                  </div>
                ))}
                <div className="flex gap-2 text-muted-foreground" aria-hidden="true"><span className="w-16 shrink-0" /><div className="flex flex-1">{[0, 3, 6, 9, 12, 15, 18, 21].map((h) => <span key={h} className="flex-1">{String(h).padStart(2, "0")}</span>)}</div></div>
                <ul className="flex flex-wrap gap-4 text-muted-foreground"><li className="flex items-center gap-1"><span className="h-3 w-3 bg-primary/35" aria-hidden="true" />{t("now")}</li><li className="flex items-center gap-1"><span className="h-3 w-3 bg-primary" aria-hidden="true" />{t("fresh")}</li><li className="flex items-center gap-1"><span className="h-3 w-3 bg-amber-600" aria-hidden="true" />{t("otLong")}</li></ul>
              </div>
            </div>
          );
        }}
      </Loaded>
    </Card>
  );
}

// ── Options ────────────────────────────────────────────────

function OptionCard({ s, o, running, selected, canEdit, onChoose, onEdit, onDelete }: { s: T.Scenario; o: T.ScenarioOption; running: boolean; selected: boolean; canEdit: boolean; onChoose?: () => void; onEdit: () => void; onDelete: () => void }) {
  const t = useTranslations("RosterPlatform.manpower.scenario");
  const insight = useMpLabel("insight");
  const r = o.result;
  const rows: [string, ReactNode][] = r
    ? [[t("result.people"), `${r.required.cs} / ${r.required.mech}`], [t("result.change"), signed(r.deltaFromCurrent.total)], [t("result.outside"), r.flightsOutsideShiftPerWeek], [t("result.ot"), r.otHoursPerMonth], [t("result.fatigue"), <span key="f" className={r.fatigueOutcome === "BLOCK" ? "text-red-700" : r.fatigueOutcome === "WARN" ? "text-amber-700" : "text-emerald-700"}>{t(`fatigue.${r.fatigueOutcome}`, { count: r.fatigueNearMissPerMonth })}</span>], [t("result.coverage"), `${r.coveragePct}%`], [t("result.start"), ym(r.earliestStart)]]
    : [];
  return (
    <section className={cn("flex flex-col gap-2 rounded-lg border p-3 text-sm", selected ? "border-primary ring-1 ring-primary" : "border-border")}>
      <div><b>{o.label}. {o.title}</b> {s.recommendedOptionId === o.optionId && <Tag tone="green">{t("recommended")}</Tag>}</div>
      <p className="text-xs text-muted-foreground">{o.kind === "COMBINED" ? o.phases?.map((p) => t("phase", { label: s.options.find((x) => x.optionId === p.optionId)?.label ?? "", month: ym(p.fromMonth) })).join(", ") : o.shifts.map((x) => `${x.code} ${x.segments.map((g) => `${g.start}–${g.end}`).join(" + ")}`).join(" · ")}{r?.splitShiftGapMin !== undefined && ` · ${t("gapBetween", { time: formatDuration(r.splitShiftGapMin) })}`}</p>
      {r ? <dl className="space-y-0.5">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-2"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium tabular-nums">{v}</dd></div>)}</dl> : <p className="rounded bg-muted px-2 py-3 text-center text-xs text-muted-foreground">{t(running ? "evaluating" : "notEvaluated")}</p>}
      {r?.insightCodes.map((i) => <p key={i.code} className="text-xs text-amber-800">{insight(i.code, i.params)}</p>)}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {onChoose && <Button type="button" size="sm" variant={selected ? undefined : "outline"} aria-pressed={selected} onClick={onChoose}>{t(selected ? "selected" : "choose")}</Button>}
        {canEdit && <><button type="button" className="text-xs font-medium text-primary hover:underline" onClick={onEdit}>{t("edit")}</button><button type="button" className="text-xs font-medium text-red-700 hover:underline" onClick={onDelete}>{t("delete")}</button></>}
      </div>
    </section>
  );
}

function OptionModal({ s, value, onClose }: { s: T.Scenario; value: T.ScenarioOption | null; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.manpower.scenario");
  const others = s.options.filter((o) => o.optionId !== value?.optionId && o.kind !== "COMBINED");
  const [f, setF] = useState<T.OptionWrite>(value ? { title: value.title, kind: value.kind, shifts: value.shifts, extraHeadcount: value.extraHeadcount, phases: value.phases } : { title: "", kind: "SHIFT_PATTERN", shifts: [{ code: "D", type: "DAY", segments: [{ start: "08:00", end: "20:00" }] }], extraHeadcount: { cs: 0, mech: 0 } });
  const set = (p: Partial<T.OptionWrite>) => setF((x) => ({ ...x, ...p }));
  const save = useMpSave(() => api.saveOption(s.scenarioId, value?.optionId ?? null, f.kind === "COMBINED" ? { ...f, shifts: [] } : { ...f, phases: undefined }));
  const combined = f.kind === "COMBINED";
  const phases = f.phases ?? [];
  const ok = f.title.trim() && Number.isInteger(f.extraHeadcount.cs) && Number.isInteger(f.extraHeadcount.mech) && (combined ? phases.length >= 2 && phases.every((p) => p.optionId && p.fromMonth) : f.shifts.length > 0 && f.shifts.every((x) => x.code.trim() && x.segments.every((g) => g.start && g.end && g.start !== g.end)));
  const shift = (i: number, p: Partial<T.OptionShift>) => set({ shifts: f.shifts.map((x, n) => (n === i ? { ...x, ...p } : x)) });
  const segment = (i: number, k: number, p: Partial<{ start: string; end: string }>) => shift(i, { segments: f.shifts[i].segments.map((g, n) => (n === k ? { ...g, ...p } : g)) });
  const type = (i: number, v: T.OptionShift["type"]) => shift(i, { type: v, code: { DAY: "D", NIGHT: "N", SPLIT: "S" }[v], segments: v === "SPLIT" ? [{ start: "13:00", end: "16:00" }, { start: "19:00", end: "01:00" }] : [v === "DAY" ? { start: "08:00", end: "20:00" } : { start: "20:00", end: "08:00" }] });
  return (
    <Modal wide title={t(value ? "editOption" : "addOption")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!ok || save.pending} onClick={() => save.save(undefined, onClose)}>{t("save")}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("title")} required><input value={f.title} onChange={(e) => set({ title: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("kindLabel")}><select value={f.kind} onChange={(e) => set({ kind: e.target.value as T.OptionKind, ...(e.target.value === "COMBINED" && !phases.length ? { phases: others.slice(0, 2).map((o, i) => ({ optionId: o.optionId, fromMonth: i ? "" : s.periodFrom })) } : {}), ...(e.target.value === "SPLIT_SHIFT" && !f.shifts.some((x) => x.type === "SPLIT") ? { shifts: [...f.shifts, { code: "S", type: "SPLIT", segments: [{ start: "13:00", end: "16:00" }, { start: "19:00", end: "01:00" }] }] } : {}) })} className={fieldClass}>{OPTION_KINDS.filter((k) => k !== "COMBINED" || others.length >= 2).map((k) => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}</select></Field>
        <Field label={t("extraCs")}><NumberInput min={-50} value={f.extraHeadcount.cs} onChange={(cs) => set({ extraHeadcount: { ...f.extraHeadcount, cs } })} /></Field>
        <Field label={t("extraMech")}><NumberInput min={-50} value={f.extraHeadcount.mech} onChange={(mech) => set({ extraHeadcount: { ...f.extraHeadcount, mech } })} /></Field>
      </div>
      {combined ? phases.map((p, i) => (
        <div key={i} className="grid gap-3 sm:grid-cols-2">
          <Field label={t("phaseOption", { n: i + 1 })} required><select value={p.optionId} onChange={(e) => set({ phases: phases.map((x, n) => (n === i ? { ...x, optionId: Number(e.target.value) } : x)) })} className={fieldClass}>{others.map((o) => <option key={o.optionId} value={o.optionId}>{o.label}. {o.title}</option>)}</select></Field>
          <Field label={t("phaseFrom")} required><input type="month" value={p.fromMonth} onChange={(e) => set({ phases: phases.map((x, n) => (n === i ? { ...x, fromMonth: e.target.value } : x)) })} className={fieldClass} /></Field>
        </div>
      )) : (
        <div className="space-y-2">
          <span className="text-sm font-medium">{t("shifts")}</span>
          {f.shifts.map((x, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 rounded-md border border-border p-2">
              <select aria-label={t("shiftType")} value={x.type} onChange={(e) => type(i, e.target.value as T.OptionShift["type"])} className={cn(fieldClass, "w-28")}>{(["DAY", "NIGHT", "SPLIT"] as const).map((v) => <option key={v} value={v}>{t(`shift.${v}`)}</option>)}</select>
              {x.segments.map((g, k) => <span key={k} className="flex items-center gap-1"><input type="time" aria-label={t("start")} value={g.start} onChange={(e) => segment(i, k, { start: e.target.value })} className={cn(fieldClass, "w-28")} />–<input type="time" aria-label={t("end")} value={g.end} onChange={(e) => segment(i, k, { end: e.target.value })} className={cn(fieldClass, "w-28")} /></span>)}
              {f.shifts.length > 1 && <button type="button" className="ml-auto text-xs font-medium text-red-700 hover:underline" onClick={() => set({ shifts: f.shifts.filter((_, n) => n !== i) })}>{t("delete")}</button>}
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={() => set({ shifts: [...f.shifts, { code: "N", type: "NIGHT", segments: [{ start: "20:00", end: "08:00" }] }] })}>{t("addShift")}</Button>
        </div>
      )}
      {value?.result && <p className="text-xs text-muted-foreground">{t("clears")}</p>}
    </Modal>
  );
}

// ── Decision ───────────────────────────────────────────────

function Decide({ s, optionId, onClose }: { s: T.Scenario; optionId: number; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.manpower.scenario");
  const { me } = useRosterContext();
  const [reason, setReason] = useState(EMPTY_REASON);
  const [conditions, setConditions] = useState<T.ReviewCondition[]>([{ metric: "OT_HOURS_PER_MONTH", stationCode: s.stationCodes[0], operator: "GT", threshold: 35 }]);
  const [date, setDate] = useState("");
  const follows = optionId === s.recommendedOptionId;
  const valid = useReasonValid("MANPOWER_DECISION", reason, !follows);
  const set = (i: number, p: Partial<T.ReviewCondition>) => setConditions((x) => x.map((c, n) => (n === i ? { ...c, ...p } : c)));
  const send = useMpSave(() => api.decideScenario(s.scenarioId, { optionId, reason: follows ? undefined : cleanReason(reason), reviewConditions: conditions, reviewDate: date || null, rowVersion: s.rowVersion }), t("sent"));
  const label = (id: number | null) => s.options.find((o) => o.optionId === id)?.label ?? "";
  const ok = (follows || valid) && (conditions.length > 0 || !!date) && conditions.every((c) => c.threshold >= 0 && (c.consecutiveMonths === undefined || c.consecutiveMonths >= 1));
  return (
    <Card title={t("decision", { label: label(optionId) })}>
      {!follows && <><Notice tone="warn">{t("notRecommended", { label: label(s.recommendedOptionId) })}</Notice><ReasonPicker context="MANPOWER_DECISION" value={reason} onChange={setReason} /></>}
      <div className="space-y-2">
        <span className="text-sm font-medium">{t("reviewWhen")}</span>
        {conditions.map((c, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
            <select aria-label={t("metricLabel")} value={c.metric} onChange={(e) => set(i, { metric: e.target.value as T.ReviewCondition["metric"] })} className={cn(fieldClass, "w-full sm:w-64")}>{REVIEW_METRICS.map((m) => <option key={m} value={m}>{t(`metric.${m}`)}</option>)}</select>
            <select aria-label={t("operator")} value={c.operator} onChange={(e) => set(i, { operator: e.target.value as "GT" })} className={cn(fieldClass, "w-20")}><option value="GT">&gt;</option><option value="GTE">≥</option><option value="LT">&lt;</option></select>
            <NumberInput label={t("threshold")} className="w-20" value={c.threshold} onChange={(threshold) => set(i, { threshold })} />
            <span>{t("for")}</span><NumberInput label={t("consecutive")} className="w-16" min={1} value={c.consecutiveMonths ?? NaN} onChange={(n) => set(i, { consecutiveMonths: Number.isNaN(n) ? undefined : n })} /><span>{t("inRow")}</span>
            <button type="button" className="text-xs font-medium text-red-700 hover:underline" onClick={() => setConditions((x) => x.filter((_, n) => n !== i))}>{t("delete")}</button>
          </div>
        ))}
        <Button type="button" size="sm" variant="outline" onClick={() => setConditions((x) => [...x, { metric: "FLIGHTS_OUTSIDE_SHIFT_PER_WEEK", stationCode: s.stationCodes[0], operator: "GT", threshold: 4 }])}>{t("addCondition")}</Button>
      </div>
      <div className="sm:w-60"><Field label={t("orOn")}><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} /></Field></div>
      <p className="text-xs text-muted-foreground">{t("sentBy", { name: me?.user.nameEn ?? "" })}</p>
      <div className="flex flex-wrap gap-2"><Button type="button" size="md" disabled={!ok || send.pending} onClick={() => send.save(undefined, onClose)}>{t("send")}</Button><CancelButton onClick={onClose} /></div>
    </Card>
  );
}
function Decision({ s }: { s: T.Scenario }) {
  const t = useTranslations("RosterPlatform.manpower.scenario");
  const reason = useReasonText("MANPOWER_DECISION");
  const d = s.decision!;
  return (
    <Card title={t("decision", { label: s.options.find((o) => o.optionId === d.optionId)?.label ?? "" })}>
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
        <dt className="text-muted-foreground">{t("proposedBy")}</dt><dd>{d.proposerName}</dd>
        <dt className="text-muted-foreground">{t("approver")}</dt><dd>{d.approverName ?? t("lmManager")}</dd>
        {d.reason && <><dt className="text-muted-foreground">{t("reason")}</dt><dd>{reason(d.reason)}</dd></>}
        <dt className="text-muted-foreground">{t("reviewWhen")}</dt>
        <dd>{d.reviewConditions.map((c, i) => <span key={i} className="block">{t(`metric.${c.metric}`)} {c.operator === "GT" ? ">" : c.operator === "GTE" ? "≥" : "<"} {c.threshold} {c.consecutiveMonths && t("months", { count: c.consecutiveMonths })}</span>)}{d.reviewDate && <span className="block">{t("onDate", { date: fullDay(d.reviewDate) })}</span>}</dd>
      </dl>
    </Card>
  );
}

// ── New scenario ───────────────────────────────────────────

function ScenarioModal({ value, plan, template, onClose, onDone }: { value?: T.Scenario; plan: T.ManpowerPlan; template: string | null; onClose: () => void; onDone: (id: number) => void }) {
  const t = useTranslations("RosterPlatform.manpower.scenario");
  const { stations } = useRosterContext();
  const one = useOneStation();
  const kind0 = TRIGGER_KINDS.find((k) => k === template) ?? "DEMAND_CHANGE";
  const d = value?.trigger.demandDelta;
  const [f, setF] = useState({ title: value?.title ?? "", station: value?.stationCodes[0] ?? one, from: value?.periodFrom ?? plan.horizonFrom, to: value?.periodTo ?? "", kind: value?.trigger.kind ?? kind0, flights: d?.flightsPerWeek ?? NaN, winFrom: d?.timeWindow?.from ?? "", winTo: d?.timeWindow?.to ?? "", source: value?.trigger.sourceText ?? "", seed: true });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const save = useMpSave(async () => {
    const flights = Number.isNaN(f.flights) ? undefined : f.flights;
    const timeWindow = f.winFrom && f.winTo ? { from: f.winFrom, to: f.winTo } : undefined;
    const s = await api.saveScenario(value?.scenarioId ?? null, { title: f.title.trim(), stationCodes: value && value.stationCodes[0] === f.station ? value.stationCodes : [f.station], periodFrom: f.from, periodTo: f.to || null, trigger: { kind: f.kind, demandDelta: flights !== undefined || timeWindow ? { flightsPerWeek: flights, timeWindow } : undefined, sourceText: f.source.trim() || undefined }, seedOptions: value ? undefined : f.seed, rowVersion: value?.rowVersion });
    if (s.options.length) await api.evaluateScenario(s.scenarioId);
    return s;
  });
  const ok = f.title.trim() && f.station && isMonth(f.from) && (!f.to || (isMonth(f.to) && f.to >= f.from));
  return (
    <Modal title={t(value ? "editTitle" : "add")} description={t("hint")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!ok || save.pending} onClick={() => save.save(undefined, (s) => (onClose(), onDone(s.scenarioId)))}>{t("save")}</Button></>}>
      <Field label={t("title")} required><input value={f.title} onChange={(e) => set({ title: e.target.value })} className={fieldClass} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("station")} required><select value={f.station} onChange={(e) => set({ station: e.target.value })} className={fieldClass}>{stations.filter((s) => s.status === "ACTIVE").map((s) => <option key={s.code}>{s.code}</option>)}</select></Field>
        <Field label={t("kindLabel")}><select value={f.kind} onChange={(e) => set({ kind: e.target.value as T.ScenarioTrigger["kind"] })} className={fieldClass}>{TRIGGER_KINDS.map((k) => <option key={k} value={k}>{t(`trigger.${k}`)}</option>)}</select></Field>
        <Field label={t("fromMonth")} required><input type="month" value={f.from} onChange={(e) => set({ from: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("toMonth")}><input type="month" value={f.to} min={f.from} onChange={(e) => set({ to: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("flightsLabel")}><NumberInput min={-500} value={f.flights} onChange={(flights) => set({ flights })} /></Field>
        <Field label={t("source")}><input value={f.source} onChange={(e) => set({ source: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("winFrom")}><input type="time" value={f.winFrom} onChange={(e) => set({ winFrom: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("winTo")}><input type="time" value={f.winTo} onChange={(e) => set({ winTo: e.target.value })} className={fieldClass} /></Field>
      </div>
      {!value && <Check checked={f.seed} onChange={(seed) => set({ seed })}>{t("seed")}</Check>}
    </Modal>
  );
}
