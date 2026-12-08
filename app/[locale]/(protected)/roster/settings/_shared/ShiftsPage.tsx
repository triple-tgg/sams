"use client";

/** Shifts & patterns (prototype 24): the station's shifts, rotation patterns, team calendar and personal exceptions. */
import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DataFreshnessBadge, useRosterContext } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/settings/api";
import { useSettings } from "@/lib/api/roster-platform/settings/hooks";
import type { ExceptionKind, ExceptionReason, ExceptionWrite, PatternStats, PatternWrite, RotationPattern, ShiftException, ShiftKind, ShiftSetupCode, ShiftWrite } from "@/lib/api/roster-platform/settings/types";
import type { Reason } from "@/lib/api/roster-platform/common/types";
import { useDebounce } from "@/hooks/useDebounce";
import { SHIFT_STYLE, addDays, addMonths, dayMonth, hours, monthLabel, monthStart, shiftTimes } from "@/lib/roster/schedule/grid";
import { formatDuration, stationToday } from "@/lib/roster/time";
import { EMPTY_REASON, EmptyState, QueryState, ReasonPicker, cleanReason, fieldClass, useReasonValid } from "../../flights/_shared/AssignBits";
import { usePeople } from "../../requests/_shared/common";
import { CancelButton, Card, Field, Modal, Notice, useDryRun } from "../../schedule/_shared/common";
import { ApproveReject, CheckList, Chips, ConfirmModal, DataTable, EditButton, NumberInput, Tag, fullDay, useCodeLabel, useErrorText, useSave, useSettingsPerm } from "./common";

const NEXT_MONTH = (tz: string) => addMonths(monthStart(stationToday(tz)), 1);

export function ShiftsPage() {
  const { stationCode } = useRosterContext();
  return stationCode ? <Station key={stationCode} stationCode={stationCode} /> : null;
}

function Station({ stationCode }: { stationCode: string }) {
  const shifts = useSettings(["shifts", stationCode], () => api.searchShiftCodes(stationCode));
  if (!shifts.data) return <QueryState isError={shifts.isError} onRetry={() => void shifts.refetch()} />;
  return (
    <div className="space-y-4">
      <ShiftsCard stationCode={stationCode} items={shifts.data.items} syncedAt={shifts.data.syncedAt} />
      <PatternsCard stationCode={stationCode} shifts={shifts.data.items} />
      <CalendarCard stationCode={stationCode} shifts={shifts.data.items} />
      <ExceptionsCard stationCode={stationCode} shifts={shifts.data.items} />
    </div>
  );
}

function Chip({ code, shifts }: { code: string | null; shifts: ShiftSetupCode[] }) {
  const t = useTranslations("RosterPlatform.schedule");
  return <span className={cn("inline-flex min-w-9 items-center justify-center rounded border px-1.5 py-0.5 text-xs font-semibold", SHIFT_STYLE[shifts.find((s) => s.code === code)?.type ?? "OFF"])}>{code ?? t("off")}</span>;
}

// ── Shifts ─────────────────────────────────────────────────

const minutes = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);
/** A segment on a 24 h line; one that passes midnight gives two bars */
const bars = (s: { start: string; end: string }) => {
  const [a, b] = [minutes(s.start), minutes(s.end)];
  return b > a ? [[a, b]] : [[a, 1440], ...(b ? [[0, b]] : [])];
};

function ShiftsCard({ stationCode, items, syncedAt }: { stationCode: string; items: ShiftSetupCode[]; syncedAt: string }) {
  const t = useTranslations("RosterPlatform.settings.shifts");
  const { timezone, timeDisplay } = useRosterContext();
  const perm = useSettingsPerm();
  const [editing, setEditing] = useState<{ shift: ShiftSetupCode | null; start?: ShiftWrite } | null>(null);
  const [copying, setCopying] = useState(false);
  const approve = useSave((id: number) => api.approveShiftCode(id));
  const reject = useSave((v: { id: number; reason: Reason }) => api.rejectShiftCode(v.id, v.reason));
  const canCreate = perm.create("SHIFT_SETUP_EDIT");
  return (
    <Card
      title={t("title", { station: stationCode })}
      action={
        <span className="flex flex-wrap items-center gap-2">
          <DataFreshnessBadge syncedAt={syncedAt} sourceLabel="Human OS" timezone={timezone} timeDisplay={timeDisplay} />
          {canCreate && <Button type="button" size="sm" variant="outline" onClick={() => setCopying(true)}>{t("copy")}</Button>}
          {canCreate && <Button type="button" size="sm" onClick={() => setEditing({ shift: null })}>{t("add")}</Button>}
        </span>
      }
    >
      <div className="space-y-1 overflow-x-auto" aria-hidden="true">
        <div className="min-w-[560px] space-y-1">
          <div className="ml-12 flex justify-between text-[10px] text-muted-foreground">{[0, 4, 8, 12, 16, 20, 24].map((h) => <span key={h}>{String(h).padStart(2, "0")}</span>)}</div>
          {items.map((s) => (
            <div key={s.shiftCodeId} className="flex items-center">
              <span className="w-12 text-xs font-semibold">{s.code}</span>
              <div className="relative h-6 flex-1 rounded bg-muted/50">
                {s.segments.flatMap(bars).map(([a, b], i) => <span key={i} className={cn("absolute inset-y-0.5 rounded border", SHIFT_STYLE[s.type])} style={{ left: `${a / 14.4}%`, width: `${(b - a) / 14.4}%` }} />)}
              </div>
            </div>
          ))}
        </div>
      </div>
      <DataTable head={[t("code"), t("name"), t("time"), t("hours"), t("type"), t("overlap"), t("counts"), t("from"), ""]}>
        {items.map((s) => (
          <tr key={s.shiftCodeId}>
            <td><Chip code={s.code} shifts={items} /></td>
            <td>
              {s.name}
              <span className="mt-1 flex flex-wrap gap-1">
                {s.source === "HUMAN_OS" && <Tag>Human OS</Tag>}
                {s.status === "PENDING_HR" && <Tag tone="amber">{t("pendingHr")}</Tag>}
                {s.status === "REJECTED" && <Tag tone="red">{t("rejected")}</Tag>}
              </span>
              {s.pendingNote && <span className="block text-xs text-amber-800">{t("splitNote")}</span>}
            </td>
            <td className="whitespace-nowrap">{shiftTimes(s.segments)}</td>
            <td className="whitespace-nowrap">{t("hoursValue", { duty: hours(s.dutyMinutes), net: hours(s.netMinutes) })}</td>
            <td>{t(`kind.${s.type}`)}</td>
            <td>{s.handoverOverlapMin ? formatDuration(s.handoverOverlapMin) : "—"}</td>
            <td>{s.countsAsPosition ? t("yes") : t("no")}</td>
            <td className="whitespace-nowrap">{fullDay(s.effectiveFrom)}</td>
            <td className="whitespace-nowrap text-right">
              <span className="inline-flex gap-1">
                {s.status === "PENDING_HR" && perm.edit("SHIFT_CODE_APPROVE") && <ApproveReject pending={approve.pending || reject.pending} onApprove={() => approve.save(s.shiftCodeId)} onReject={(reason, close) => reject.save({ id: s.shiftCodeId, reason }, close)} />}
                {perm.edit("SHIFT_SETUP_EDIT") && <EditButton onClick={() => setEditing({ shift: s })} />}
              </span>
            </td>
          </tr>
        ))}
      </DataTable>
      {editing && <ShiftDialog stationCode={stationCode} shift={editing.shift} start={editing.start} onClose={() => setEditing(null)} />}
      {copying && <CopyDialog stationCode={stationCode} onClose={() => setCopying(false)} onShift={(start) => { setCopying(false); setEditing({ shift: null, start }); }} />}
    </Card>
  );
}

function ShiftDialog({ stationCode, shift, start, onClose }: { stationCode: string; shift: ShiftSetupCode | null; start?: ShiftWrite; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.shifts");
  const check = useCodeLabel("shifts.check");
  const errorText = useErrorText();
  const { timezone } = useRosterContext();
  const [f, setF] = useState<ShiftWrite>(() => {
    const s = shift ?? start;
    return { stationCode, code: s?.code ?? "", name: s?.name ?? "", type: s?.type ?? "DAY", segments: s?.segments ?? [{ start: "07:00", end: "19:00" }], breakMinutes: s?.breakMinutes ?? 60, handoverOverlapMin: s?.handoverOverlapMin ?? 0, countsAsPosition: s?.countsAsPosition ?? true, effectiveFrom: s?.effectiveFrom ?? NEXT_MONTH(timezone) };
  });
  const set = (p: Partial<ShiftWrite>) => setF((x) => ({ ...x, ...p }));
  const locked = shift?.source === "HUMAN_OS";
  const seg = (i: number, p: Partial<ShiftWrite["segments"][number]>) => set({ segments: f.segments.map((s, n) => (n === i ? { ...s, ...p } : s)) });
  const body = { ...f, rowVersion: shift?.rowVersion };
  const debounced = useDebounce(body, 500);
  const filled = !!f.code.trim() && !!f.name.trim() && !!f.effectiveFrom && f.segments.every((s) => s.start && s.end) && Number.isFinite(f.breakMinutes) && Number.isFinite(f.handoverOverlapMin);
  const dry = useDryRun(["shift", shift?.shiftCodeId, debounced], () => api.checkShiftCode(shift?.shiftCodeId ?? null, debounced), filled);
  const save = useSave(() => api.saveShiftCode(shift?.shiftCodeId ?? null, body), locked ? undefined : t("sentToHr"));
  const stopped = !dry.data || dry.data.items.some((i) => !i.ok && i.severity === "BLOCK");
  return (
    <Modal title={shift ? t("editTitle", { code: shift.code }) : t("add")} description={locked ? t("lockedHint") : undefined} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!filled || stopped || dry.isFetching || save.pending} onClick={() => save.save(undefined, onClose)}>{locked ? t("save") : t("sendToHr")}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("code")} required><input value={f.code} disabled={!!shift} maxLength={4} onChange={(e) => set({ code: e.target.value.toUpperCase() })} className={fieldClass} /></Field>
        <Field label={t("name")} required><input value={f.name} onChange={(e) => set({ name: e.target.value })} className={fieldClass} /></Field>
        {f.segments.map((s, i) => (
          <div key={i} className="contents">
            <Field label={t(i ? "start2" : "start")} required><input type="time" disabled={locked} value={s.start} onChange={(e) => seg(i, { start: e.target.value })} className={fieldClass} /></Field>
            <Field label={t(i ? "end2" : "end")} required><input type="time" disabled={locked} value={s.end} onChange={(e) => seg(i, { end: e.target.value })} className={fieldClass} /></Field>
          </div>
        ))}
        <Field label={t("type")}>
          <select value={f.type} disabled={locked} onChange={(e) => { const type = e.target.value as ShiftKind; set({ type, segments: type === "SPLIT" ? [{ start: "07:30", end: "10:30" }, { start: "15:30", end: "21:00" }] : f.segments.slice(0, 1) }); }} className={fieldClass}>
            {(["DAY", "NIGHT", "SPLIT"] as const).map((k) => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}
          </select>
        </Field>
        <Field label={t("break")}><NumberInput value={f.breakMinutes} disabled={locked} onChange={(breakMinutes) => set({ breakMinutes })} /></Field>
        <Field label={t("overlapMin")}><NumberInput value={f.handoverOverlapMin} onChange={(handoverOverlapMin) => set({ handoverOverlapMin })} /></Field>
        <Field label={t("from")} required><input type="date" disabled={locked} value={f.effectiveFrom} onChange={(e) => set({ effectiveFrom: e.target.value })} className={fieldClass} /></Field>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.countsAsPosition} onChange={(e) => set({ countsAsPosition: e.target.checked })} />{t("countsLabel")}</label>
      {dry.isError && <p role="alert" className="text-sm text-red-700">{errorText(dry.error)}</p>}
      {dry.data && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t("checkTitle")}</h3>
          <CheckList items={dry.data.items} text={(i) => check(i.code, i.params)} />
          {dry.data.manpowerImpact && <Notice>{t("impact", { from: dry.data.manpowerImpact.shiftsPerPersonYear.from, to: dry.data.manpowerImpact.shiftsPerPersonYear.to, csFrom: dry.data.manpowerImpact.csRequired.from, csTo: dry.data.manpowerImpact.csRequired.to })}</Notice>}
        </section>
      )}
    </Modal>
  );
}

function CopyDialog({ stationCode, onClose, onShift }: { stationCode: string; onClose: () => void; onShift: (s: ShiftWrite) => void }) {
  const t = useTranslations("RosterPlatform.settings.shifts");
  const { stations } = useRosterContext();
  const [from, setFrom] = useState("");
  const draft = useDryRun(["shift-copy", stationCode, from], () => api.copyShiftSetup(stationCode, from), !!from);
  const add = useSave((p: PatternWrite) => api.savePattern(null, p));
  return (
    <Modal title={t("copy")} description={t("copyHint")} onClose={onClose} footer={<CancelButton onClick={onClose} />}>
      <Field label={t("copyFrom")} required>
        <select value={from} onChange={(e) => setFrom(e.target.value)} className={fieldClass}><option value="">{t("choose")}</option>{stations.filter((s) => s.code !== stationCode && s.status === "ACTIVE").map((s) => <option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}</select>
      </Field>
      {draft.data && (
        <ul className="space-y-2 text-sm">
          {draft.data.shiftCodes.map((s) => <li key={s.code} className="flex items-center justify-between gap-2"><span>{t("copyShift", { code: s.code, time: shiftTimes(s.segments) })}</span><EditButton onClick={() => onShift(s)}>{t("use")}</EditButton></li>)}
          {draft.data.patterns.map((p) => <li key={p.name} className="flex items-center justify-between gap-2"><span>{t("copyPattern", { name: p.name, days: p.cycleDays })}</span><EditButton onClick={() => add.save(p, onClose)}>{t("use")}</EditButton></li>)}
        </ul>
      )}
    </Modal>
  );
}

// ── Patterns ───────────────────────────────────────────────

function Stats({ s }: { s: PatternStats }) {
  const t = useTranslations("RosterPlatform.settings.shifts");
  return <p className="text-xs text-muted-foreground">{t("stats", { week: s.shiftsPerWeek, hours: hours(s.netMinPerWeek), year: s.shiftsPerYear })}{s.minRestMin !== null && ` · ${t("rest", { time: formatDuration(s.minRestMin) })}`}</p>;
}
const monthNames = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: monthLabel(`2027-${String(i + 1).padStart(2, "0")}-01`).slice(0, 3) }));

function PatternsCard({ stationCode, shifts }: { stationCode: string; shifts: ShiftSetupCode[] }) {
  const t = useTranslations("RosterPlatform.settings.shifts");
  const perm = useSettingsPerm();
  const q = useSettings(["patterns", stationCode], () => api.searchPatterns(stationCode));
  const [editing, setEditing] = useState<RotationPattern | "NEW" | null>(null);
  const [removing, setRemoving] = useState<RotationPattern | null>(null);
  const remove = useSave((id: number) => api.deletePattern(id), t("deleted"));
  return (
    <Card title={t("patterns")} action={perm.create("SHIFT_SETUP_EDIT") && <Button type="button" size="sm" onClick={() => setEditing("NEW")}>{t("addPattern")}</Button>}>
      {!q.data ? (
        <QueryState isError={q.isError} onRetry={() => void q.refetch()} rows={2} />
      ) : !q.data.length ? (
        <EmptyState>{t("noPatterns")}</EmptyState>
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {q.data.map((p) => (
            <div key={p.patternId} className="space-y-2 rounded-md border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b className="text-sm">{p.name} <span className="font-normal text-muted-foreground">· {t("cycle", { days: p.cycleDays })}</span></b>
                <span className="flex gap-1">
                  {perm.edit("SHIFT_SETUP_EDIT") && <EditButton onClick={() => setEditing(p)} />}
                  {!p.usedByTeamIds.length && perm.remove("SHIFT_SETUP_EDIT") && <Button type="button" size="sm" variant="outline" color="destructive" aria-label={t("delete", { name: p.name })} onClick={() => setRemoving(p)}><Trash2 className="h-4 w-4" /></Button>}
                </span>
              </div>
              <div className="flex flex-wrap gap-1">{p.days.map((d) => <Chip key={d.dayNo} code={d.shiftCode} shifts={shifts} />)}</div>
              <Stats s={p.stats} />
              <p className="text-xs text-muted-foreground">{p.usedByTeamIds.length ? t("usedBy", { count: p.usedByTeamIds.length }) : t("notUsed")} · {p.activeMonths.length === 12 ? t("allYear") : p.activeMonths.map((m) => monthNames[m - 1].label).join(", ")}</p>
            </div>
          ))}
        </div>
      )}
      {editing && <PatternDialog stationCode={stationCode} pattern={editing === "NEW" ? null : editing} shifts={shifts} onClose={() => setEditing(null)} />}
      {removing && <ConfirmModal title={t("delete", { name: removing.name })} confirm={t("deleteButton")} danger pending={remove.pending} onClose={() => setRemoving(null)} onConfirm={() => remove.save(removing.patternId, () => setRemoving(null))} />}
    </Card>
  );
}

function PatternDialog({ stationCode, pattern, shifts, onClose }: { stationCode: string; pattern: RotationPattern | null; shifts: ShiftSetupCode[]; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.shifts");
  const check = useCodeLabel("shifts.check");
  const errorText = useErrorText();
  const [name, setName] = useState(pattern?.name ?? "");
  const [days, setDays] = useState<(string | null)[]>(pattern?.days.map((d) => d.shiftCode) ?? ["D", "D", "N", "N", null, null, null, null]);
  const [months, setMonths] = useState(pattern?.activeMonths ?? monthNames.map((m) => m.value));
  const body: PatternWrite = { stationCode, name: name.trim(), cycleDays: days.length, days: days.map((shiftCode, i) => ({ dayNo: i + 1, shiftCode })), activeMonths: [...months].sort((a, b) => a - b), rowVersion: pattern?.rowVersion };
  const dry = useDryRun(["pattern", pattern?.patternId, stationCode, days], () => api.checkPattern(pattern?.patternId ?? null, body), days.length > 0);
  const save = useSave(() => api.savePattern(pattern?.patternId ?? null, body));
  const stopped = !dry.data || dry.data.check.items.some((i) => !i.ok && i.severity === "BLOCK");
  return (
    <Modal wide title={pattern ? t("editPattern") : t("addPattern")} description={pattern?.usedByTeamIds.length ? t("usedBy", { count: pattern.usedByTeamIds.length }) : undefined} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!name.trim() || !months.length || stopped || dry.isFetching || save.pending} onClick={() => save.save(undefined, onClose)}>{t("save")}</Button></>}>
      <Field label={t("name")} required><input value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} /></Field>
      <div className="flex flex-wrap items-end gap-2">
        {days.map((d, i) => (
          <label key={i} className="space-y-1 text-xs"><span className="block text-muted-foreground">{t("day", { n: i + 1 })}</span>
            <select value={d ?? ""} onChange={(e) => setDays(days.map((x, n) => (n === i ? e.target.value || null : x)))} className="h-9 rounded-md border border-border bg-card px-1 text-sm"><option value="">{t("off")}</option>{shifts.filter((s) => s.status === "ACTIVE" || s.code === d).map((s) => <option key={s.code} value={s.code}>{s.code}</option>)}</select>
          </label>
        ))}
        <Button type="button" size="sm" variant="outline" disabled={days.length >= 28} onClick={() => setDays([...days, null])}><Plus className="mr-1 h-4 w-4" />{t("addDay")}</Button>
        <Button type="button" size="sm" variant="outline" disabled={days.length <= 2} onClick={() => setDays(days.slice(0, -1))}>{t("removeDay")}</Button>
      </div>
      <div className="space-y-1 text-sm"><span className="font-medium">{t("months")}</span><Chips label={t("months")} options={monthNames} value={months} onChange={setMonths} /></div>
      {dry.isError && <p role="alert" className="text-sm text-red-700">{errorText(dry.error)}</p>}
      {dry.data && <><Stats s={dry.data.stats} /><CheckList items={dry.data.check.items} text={(i) => check(i.code, i.params)} /></>}
    </Modal>
  );
}

// ── Calendar ───────────────────────────────────────────────

function CalendarCard({ stationCode, shifts }: { stationCode: string; shifts: ShiftSetupCode[] }) {
  const t = useTranslations("RosterPlatform.settings.shifts");
  const { timezone } = useRosterContext();
  const [from, setFrom] = useState(() => stationToday(timezone));
  const q = useSettings(["calendar", stationCode, from], () => api.getRotationCalendar(stationCode, from, addDays(from, 13)), { keep: true });
  return (
    <Card
      title={t("calendar")}
      action={
        <span className="flex items-center gap-1">
          <Button type="button" size="sm" variant="outline" aria-label={t("prev")} onClick={() => setFrom(addDays(from, -14))}><ChevronLeft className="h-4 w-4" /></Button>
          <span className="px-1 text-sm">{dayMonth(from)} – {fullDay(addDays(from, 13))}</span>
          <Button type="button" size="sm" variant="outline" aria-label={t("next")} onClick={() => setFrom(addDays(from, 14))}><ChevronRight className="h-4 w-4" /></Button>
          <Link href={`/roster/settings/teams?station=${stationCode}`} className="ml-2 text-sm font-medium text-primary underline">{t("toTeams")}</Link>
        </span>
      }
    >
      {!q.data ? (
        <QueryState isError={q.isError} onRetry={() => void q.refetch()} rows={4} />
      ) : (
        <DataTable head={[t("team"), ...q.data.days.map((d) => +d.slice(8))]}>
          {q.data.teams.map((team) => (
            <tr key={team.teamId}>
              <td className="whitespace-nowrap font-medium">{t("teamDay", { name: team.name, day: team.patternStartDay })}</td>
              {team.cells.map((c, i) => <td key={i} className="!px-1">{c && <Chip code={c} shifts={shifts} />}</td>)}
            </tr>
          ))}
          <tr>
            <td className="whitespace-nowrap text-muted-foreground">{t("teamsOnShift")}</td>
            {q.data.teamsPerShift.map((d) => <td key={d.date} className={cn("!px-1 text-center text-xs font-semibold", d.gap ? "text-red-700" : "text-emerald-700")}>{d.counts.D ?? 0}/{d.counts.N ?? 0}</td>)}
          </tr>
        </DataTable>
      )}
    </Card>
  );
}

// ── Exceptions ─────────────────────────────────────────────

const EX_TONE = { PENDING: "amber", APPROVED: "green", REJECTED: "red", AUTO: "blue", EXPIRED: "grey" } as const;

function ExceptionsCard({ stationCode, shifts }: { stationCode: string; shifts: ShiftSetupCode[] }) {
  const t = useTranslations("RosterPlatform.settings.exceptions");
  const perm = useSettingsPerm();
  const q = useSettings(["exceptions", stationCode], () => api.searchExceptions(stationCode));
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<ShiftException | null>(null);
  const approve = useSave((id: number) => api.approveException(id));
  const reject = useSave((v: { id: number; reason: Reason }) => api.rejectException(v.id, v.reason));
  const s = q.data?.summary;
  return (
    <Card title={t("title")} action={perm.create("SHIFT_SETUP_EDIT") && <Button type="button" size="sm" onClick={() => setAdding(true)}>{t("add")}</Button>}>
      <p className="text-sm text-muted-foreground">{t("hint")}</p>
      {s?.exceedsThreshold && <Notice tone="warn">{t("threshold", { count: s.noNightCount, total: s.noNightCount + s.rotatingNightCount, pct: s.noNightPct, max: s.thresholdPct })}</Notice>}
      {!q.data ? (
        <QueryState isError={q.isError} onRetry={() => void q.refetch()} rows={3} />
      ) : !q.data.items.length ? (
        <EmptyState>{t("none")}</EmptyState>
      ) : (
        <DataTable head={[t("person"), t("rule"), t("dates"), t("reason"), t("approver"), t("status"), ""]}>
          {q.data.items.map((e) => (
            <tr key={e.id}>
              <td><b className="font-medium">{e.staff.shortName}</b><span className="block text-xs text-muted-foreground">{e.staff.employeeNo}</span></td>
              <td>{t(`kind.${e.rule.kind}`)} {e.rule.shiftCodes?.join(", ") ?? e.rule.label ?? ""}</td>
              <td className="whitespace-nowrap">{e.to ? `${fullDay(e.from)} – ${fullDay(e.to)}` : t("noEnd", { date: fullDay(e.from) })}{e.nextReviewDate && <span className="block text-xs text-amber-800">{t("review", { date: fullDay(e.nextReviewDate) })}</span>}</td>
              <td>{e.reasonCode ? t(`reasonCode.${e.reasonCode}`) : "—"}</td>
              <td>{t(`approverRole.${e.approverRole}`)}</td>
              <td><Tag tone={EX_TONE[e.status]}>{t(`statusName.${e.status}`)}</Tag></td>
              <td className="whitespace-nowrap text-right">
                <span className="inline-flex gap-1">
                  {e.canApprove && perm.menu.canEdit && <ApproveReject pending={approve.pending || reject.pending} onApprove={() => approve.save(e.id)} onReject={(reason, close) => reject.save({ id: e.id, reason }, close)} />}
                  {e.status !== "AUTO" && perm.edit("SHIFT_SETUP_EDIT") && <EditButton onClick={() => setEditing(e)} />}
                </span>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      {adding && <ExceptionDialog stationCode={stationCode} shifts={shifts} onClose={() => setAdding(false)} />}
      {editing && <ReviewDialog item={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function ReviewDialog({ item, onClose }: { item: ShiftException; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.exceptions");
  const ts = useTranslations("RosterPlatform.settings");
  const [to, setTo] = useState(item.to ?? "");
  const [review, setReview] = useState(item.nextReviewDate ?? "");
  const save = useSave(() => api.updateException(item.id, { to: to || null, nextReviewDate: review || null, rowVersion: item.rowVersion }));
  return (
    <Modal title={t("editTitle", { name: item.staff.shortName })} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={(!to && !review) || (!!to && to < item.from) || save.pending} onClick={() => save.save(undefined, onClose)}>{ts("save")}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("to")}><input type="date" min={item.from} value={to} onChange={(e) => setTo(e.target.value)} className={fieldClass} /></Field>
        <Field label={t("nextReview")} required={!to}><input type="date" value={review} onChange={(e) => setReview(e.target.value)} className={fieldClass} /></Field>
      </div>
    </Modal>
  );
}

function ExceptionDialog({ stationCode, shifts, onClose }: { stationCode: string; shifts: ShiftSetupCode[]; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.exceptions");
  const ts = useTranslations("RosterPlatform.settings");
  const { timezone } = useRosterContext();
  const today = stationToday(timezone);
  const { people } = usePeople(stationCode, today);
  const patterns = useSettings(["patterns", stationCode], () => api.searchPatterns(stationCode));
  const [staffId, setStaffId] = useState(0);
  const [kind, setKind] = useState<ExceptionKind>("NO_NIGHT");
  const [codes, setCodes] = useState<string[]>(["D"]);
  const [mentor, setMentor] = useState(0);
  const [patternId, setPatternId] = useState(0);
  const [from, setFrom] = useState(NEXT_MONTH(timezone));
  const [to, setTo] = useState("");
  const [review, setReview] = useState("");
  const [reasonCode, setReasonCode] = useState<ExceptionReason>("HEALTH");
  const [why, setWhy] = useState<Reason>(EMPTY_REASON);
  const rule = { kind, ...(kind === "ONLY_SHIFTS" || kind === "WEEKDAYS_ONLY" ? { shiftCodes: codes } : kind === "FOLLOW_MENTOR" ? { mentorStaffId: mentor, label: people.find((p) => p.staffId === mentor)?.shortName } : kind === "USE_PATTERN" ? { patternId, label: patterns.data?.find((p) => p.patternId === patternId)?.name } : {}) };
  const body: ExceptionWrite = { stationCode, staffId, rule, from, to: to || null, nextReviewDate: review || null, reviewEveryMonths: to ? null : 6, reasonCode };
  const dry = useDryRun(["exception", stationCode, kind, staffId], () => api.checkException(body), !!staffId);
  const over = !!dry.data?.summary.exceedsThreshold && ["NO_NIGHT", "ONLY_SHIFTS", "WEEKDAYS_ONLY"].includes(kind);
  const valid = useReasonValid("SETTING", why, over);
  const ruleOk = kind === "ONLY_SHIFTS" || kind === "WEEKDAYS_ONLY" ? codes.length > 0 : kind === "FOLLOW_MENTOR" ? !!mentor && mentor !== staffId : kind === "USE_PATTERN" ? !!patternId : true;
  const save = useSave(() => api.createException({ ...body, overrideReasons: dry.data?.summary.exceedsThreshold ? [{ ruleCode: "NO_NIGHT_SHARE", reasonCode: over ? why.code : "POLICY", text: cleanReason(why).text }] : [] }), t("sent"));
  const person = (v: number, set: (n: number) => void) => <select value={v || ""} onChange={(e) => set(Number(e.target.value))} className={fieldClass}><option value="">{t("choose")}</option>{people.map((p) => <option key={p.staffId} value={p.staffId}>{p.label}</option>)}</select>;
  return (
    <Modal title={t("add")} description={t("privacy")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!staffId || !ruleOk || !from || (!to && !review) || (!!to && to < from) || !dry.data || (over && !valid) || save.pending} onClick={() => save.save(undefined, onClose)}>{ts("send")}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("person")} required>{person(staffId, setStaffId)}</Field>
        <Field label={t("rule")} required><select value={kind} onChange={(e) => setKind(e.target.value as ExceptionKind)} className={fieldClass}>{(["NO_NIGHT", "ONLY_SHIFTS", "WEEKDAYS_ONLY", "FOLLOW_MENTOR", "USE_PATTERN"] as const).map((k) => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}</select></Field>
        {(kind === "ONLY_SHIFTS" || kind === "WEEKDAYS_ONLY") && <div className="space-y-1 text-sm"><span className="font-medium">{t("shifts")}</span><Chips label={t("shifts")} options={shifts.map((s) => ({ value: s.code, label: s.code }))} value={codes} onChange={setCodes} /></div>}
        {kind === "FOLLOW_MENTOR" && <Field label={t("mentor")} required>{person(mentor, setMentor)}</Field>}
        {kind === "USE_PATTERN" && <Field label={t("pattern")} required><select value={patternId || ""} onChange={(e) => setPatternId(Number(e.target.value))} className={fieldClass}><option value="">{t("choose")}</option>{patterns.data?.map((p) => <option key={p.patternId} value={p.patternId}>{p.name}</option>)}</select></Field>}
        <Field label={t("reason")} required><select value={reasonCode} onChange={(e) => setReasonCode(e.target.value as ExceptionReason)} className={fieldClass}>{(["HEALTH", "POSITION", "PERSONAL", "OJT"] as const).map((r) => <option key={r} value={r}>{t(`reasonCode.${r}`)}</option>)}</select></Field>
        <Field label={t("from")} required><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={fieldClass} /></Field>
        <Field label={t("to")}><input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} className={fieldClass} /></Field>
        {!to && <Field label={t("nextReview")} required><input type="date" min={from} value={review} onChange={(e) => setReview(e.target.value)} className={fieldClass} /></Field>}
      </div>
      {over && dry.data && <><Notice tone="warn">{t("threshold", { count: dry.data.summary.noNightCount, total: dry.data.summary.noNightCount + dry.data.summary.rotatingNightCount, pct: dry.data.summary.noNightPct, max: dry.data.summary.thresholdPct })}</Notice><ReasonPicker context="SETTING" value={why} onChange={setWhy} /></>}
    </Modal>
  );
}
