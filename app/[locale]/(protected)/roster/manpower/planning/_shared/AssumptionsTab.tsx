"use client";

/** Assumptions (prototypes 23-1 to 23-6): the numbers behind the plan. Each has an owner, who confirms other people's changes. */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { RosterApiError } from "@/lib/api/roster-platform/common/client";
import * as api from "@/lib/api/roster-platform/manpower/api";
import { useManpower } from "@/lib/api/roster-platform/manpower/hooks";
import { ASSUMPTION_GROUPS } from "@/lib/api/roster-platform/manpower/types";
import type * as T from "@/lib/api/roster-platform/manpower/types";
import { useDebounce } from "@/hooks/useDebounce";
import { Checking, EmptyState, fieldClass } from "../../../flights/_shared/AssignBits";
import { useFlightNav } from "../../../flights/_shared/useFlightFilter";
import { Num, ReportTable } from "../../../reports/_shared/common";
import { Card, Field, Notice, useDryRun } from "../../../schedule/_shared/common";
import { NumberInput, Tag, useDateTime, useUnsaved } from "../../../settings/_shared/common";
import { Loaded, useHref } from "../../../staff/_shared/common";
import { CommentModal, signed, useMpLabel, useMpMenu, useMpSave, useParam, ym } from "./common";

export function AssumptionsTab({ plan }: { plan: T.ManpowerPlan }) {
  const t = useTranslations("RosterPlatform.manpower.assumption");
  const menu = useMpMenu();
  const year = plan.planYear;
  const q = useManpower(["assumptions", year], () => api.getAssumptions(year));
  const prev = useManpower(["assumptions", year - 1], () => api.getAssumptions(year - 1), { enabled: q.error instanceof RosterApiError && q.error.status === 404 });
  const create = useMpSave((from: number) => api.createAssumptionSet(year, from));
  if (q.error instanceof RosterApiError && q.error.status === 404) {
    return <EmptyState action={menu.canCreate && prev.data?.canCreateNextYear && <Button type="button" size="md" disabled={create.pending} onClick={() => create.save(prev.data.set.assumptionSetId)}>{t("createSet", { year })}</Button>}>{t("noSet", { year })}</EmptyState>;
  }
  return <Loaded q={q}>{(d) => <Body d={d} year={year} />}</Loaded>;
}

function Body({ d, year }: { d: T.AssumptionOverview; year: number }) {
  const t = useTranslations("RosterPlatform.manpower.assumption");
  const badge = useMpLabel("assumption.badge");
  const owner = useMpLabel("owner");
  const nav = useFlightNav();
  const raw = useParam("group");
  const group = ASSUMPTION_GROUPS.find((g) => g === raw) ?? "SHIFT_PATTERN";
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{t("appliesTo", { year, version: d.set.usedByPlan?.version ?? 1 })}</p>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <nav aria-label={t("groups")}>
          <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
            {d.groups.map((g, i) => (
              <li key={g.group}>
                <button type="button" aria-current={g.group === group ? "true" : undefined} onClick={() => nav({ group: g.group })} className={cn("h-full w-full rounded-md border px-3 py-2 text-left text-sm", g.group === group ? "border-primary bg-primary/5" : "border-border hover:bg-muted")}>
                  <b className="block font-medium">{i + 1}. {t(`group.${g.group}`)} <span className="font-normal text-muted-foreground">{g.itemCount}</span></b>
                  <span className="block text-xs text-muted-foreground">{g.ownerRoles.map((o) => owner(o)).join(" · ")}</span>
                  {g.badges.map((b) => <span key={b.code} className="block text-xs font-medium text-amber-800">{badge(b.code, b.params)}</span>)}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <Group key={group} group={group} year={year} setId={d.set.assumptionSetId} />
      </div>
    </div>
  );
}

// ── One group ──────────────────────────────────────────────

type Edits = Map<number, T.AssumptionRaw>;
interface FormProps {
  d: T.AssumptionGroupDetail;
  edits: Edits;
  set: (v: T.AssumptionValue, value: T.AssumptionRaw) => void;
  canEdit: boolean;
}
const asText = (v: T.AssumptionRaw) => JSON.stringify(v);

function Group({ group, year, setId }: { group: T.AssumptionGroup; year: number; setId: number }) {
  const t = useTranslations("RosterPlatform.manpower.assumption");
  const usage = useMpLabel("assumption.usage");
  const owner = useMpLabel("owner");
  const at = useDateTime();
  const menu = useMpMenu();
  const q = useManpower(["assumption-group", group, year], () => api.getAssumptionGroup(group, year));
  const review = useMpSave(() => api.reviewAssumptionGroup(group, setId));
  const [edits, setEdits] = useState<Edits>(new Map());
  useUnsaved(edits.size > 0);
  const set = (v: T.AssumptionValue, value: T.AssumptionRaw) =>
    setEdits((old) => {
      const next = new Map(old);
      if (asText(value) === asText(v.value)) next.delete(v.valueId);
      else next.set(v.valueId, value);
      return next;
    });
  const drop = (ids: number[]) => setEdits((old) => new Map([...old].filter(([id]) => !ids.includes(id))));
  return (
    <Loaded q={q}>
      {(d) => {
        const p: FormProps = { d, edits, set, canEdit: menu.canEdit };
        const changed = d.values.filter((v) => edits.has(v.valueId));
        const owners = [...new Set(changed.map((v) => v.ownerRole))];
        return (
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><h2 className="font-semibold">{t(`group.${group}`)}</h2><p className="text-sm text-muted-foreground">{t(`what.${group}`)}</p><p className="text-xs text-muted-foreground">{t("owner", { owner: d.ownerRoles.map((o) => owner(o)).join(", ") })} · {t("reviewed", { at: at(d.lastReviewedAt, "DD MMM YYYY") })}</p></div>
              {menu.canEdit && d.canReview && <Button type="button" size="sm" variant="outline" disabled={review.pending} onClick={() => review.save(undefined)}>{t("stillValid")}</Button>}
            </div>
            {group === "SHIFT_PATTERN" ? <ShiftForm {...p} /> : group === "DEMAND_DRIVER" ? <DemandForm {...p} /> : group === "ALLOWANCE" ? <AllowanceForm {...p} /> : <ListForm {...p} />}
            {owners.map((o) => {
              const items = changed.filter((v) => v.ownerRole === o);
              return <ChangeBar key={o} setId={setId} owner={o} items={items.map((v) => ({ v, newValue: edits.get(v.valueId)! }))} onDone={() => drop(items.map((v) => v.valueId))} />;
            })}
            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
              <Card title={t("history")}><History list={d.history} /></Card>
              <Card title={t("used")}><ul className="list-disc pl-5 text-sm">{d.usage.map((u) => <li key={u}>{usage(u)}</li>)}</ul><Legend /></Card>
            </div>
          </div>
        );
      }}
    </Loaded>
  );
}

function Legend() {
  const t = useTranslations("RosterPlatform.manpower.assumption.legend");
  return <ul className="space-y-1 text-xs text-muted-foreground">{([["border border-dashed border-slate-400", "edit"], ["bg-amber-100", "waiting"], ["bg-orange-200", "differs"]] as const).map(([cls, k]) => <li key={k} className="flex items-center gap-2"><span className={cn("h-3.5 w-6 rounded", cls)} aria-hidden="true" />{t(k)}</li>)}</ul>;
}

/** One value: an input, a value waiting for its owner, or read-only text */
function ValueField({ v, edits, set, canEdit, label, unit }: Omit<FormProps, "d"> & { v: T.AssumptionValue; label: string; unit?: boolean }) {
  const t = useTranslations("RosterPlatform.manpower.assumption");
  const option = useMpLabel("assumption.option");
  const u = useMpLabel("assumption.unit");
  const show = (x: T.AssumptionRaw) => (x === null ? "—" : typeof x === "object" ? t("edited") : typeof x === "string" ? option(x) : String(x));
  const suffix = unit && v.unit ? <span className="text-xs text-muted-foreground">{u(v.unit)}</span> : null;
  if (v.pending) return <span className="inline-flex flex-wrap items-center gap-1 rounded bg-amber-100 px-2 py-1" title={t("waiting")}><b>{show(v.pending.newValue)}</b> <s className="text-xs">{show(v.value)}</s>{suffix}<span className="sr-only">{t("waiting")}</span></span>;
  const value = edits.has(v.valueId) ? edits.get(v.valueId)! : v.value;
  if (!canEdit || !v.editable) return <span className="inline-flex items-center gap-1">{v.status === "AWAITING_OWNER_INPUT" ? <Tag tone="amber">{t("awaiting")}</Tag> : show(value)} {suffix}</span>;
  const cls = cn("border-dashed", edits.has(v.valueId) && "bg-amber-50");
  return (
    <span className="inline-flex items-center gap-1.5">
      {v.options ? <select aria-label={label} value={String(value)} onChange={(e) => set(v, e.target.value)} className={cn(fieldClass, "w-auto", cls)}>{v.options.map((o) => <option key={o} value={o}>{option(o)}</option>)}</select> : <NumberInput label={label} value={value === null ? NaN : Number(value)} onChange={(n) => set(v, Number.isNaN(n) ? null : n)} className={cn("w-20", cls)} />}
      {suffix}
      {v.status === "AWAITING_OWNER_INPUT" && !edits.has(v.valueId) && <Tag tone="amber">{t("awaiting")}</Tag>}
    </span>
  );
}
function Actual({ v }: { v?: T.AssumptionValue }) {
  return <span className={cn("tabular-nums", v?.deviationExceeded ? "rounded bg-orange-200 px-1.5 font-semibold" : "text-muted-foreground")}>{v?.actual ? v.actual.value : "—"}</span>;
}
const Table = ({ title, head, children }: { title: string; head: ReactNode[]; children: ReactNode }) => (
  <section className="space-y-2"><h3 className="text-sm font-semibold">{title}</h3><div className="relative overflow-x-auto rounded-md border border-border"><table className="w-full text-sm [&_td]:px-3 [&_td]:py-2 [&_tbody_tr]:border-t [&_tbody_tr]:border-border"><thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr>{head.map((h, i) => <th key={i} scope="col" className="whitespace-nowrap px-3 py-2 font-medium">{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div></section>
);

// 23-1
function ShiftForm(p: FormProps) {
  const t = useTranslations("RosterPlatform.manpower.assumption");
  const href = useHref();
  const shifts = p.d.values.filter((v) => v.key === "SHIFT_PATTERN.SHIFTS");
  const rest = p.d.values.filter((v) => !v.scope.stationCode);
  return (
    <div className="space-y-4">
      <Table title={t("shiftTable")} head={[t("station"), t("shifts"), t("times"), t("rotation")]}>
        {shifts.map((v) => {
          const o = v.value as Record<string, string | number>;
          const rotation = p.d.values.find((x) => x.key === "SHIFT_PATTERN.ROTATION" && x.scope.stationCode === v.scope.stationCode);
          return <tr key={v.valueId}><td className="font-medium">{v.scope.stationCode} {v.note?.code === "SINGLE_SHIFT" && <Tag tone="amber">{t("singleShift")}</Tag>}</td><td>{o.codes}</td><td>{o.times} <span className="text-xs text-muted-foreground">{t("hoursPerShift", { n: o.hours })}</span></td><td>{rotation && <ValueField {...p} v={rotation} label={t("rotationOf", { station: v.scope.stationCode ?? "" })} />}</td></tr>;
        })}
      </Table>
      <p className="text-xs text-muted-foreground">{t("shiftsFrom")} <Link href={href("/roster/settings/shifts")} className="font-medium text-primary hover:underline">{t("toShifts")}</Link></p>
      <ListForm {...p} d={{ ...p.d, values: rest }} />
    </div>
  );
}

// 23-2
const SEASON: Record<string, string> = { HIGH: "bg-red-100 text-red-900", NORMAL: "bg-slate-100 text-slate-700", LOW: "bg-sky-100 text-sky-900" };
const NEXT: Record<string, string> = { HIGH: "NORMAL", NORMAL: "LOW", LOW: "HIGH" };
function DemandForm(p: FormProps) {
  const t = useTranslations("RosterPlatform.manpower.assumption");
  const option = useMpLabel("assumption.option");
  const seasons = p.d.values.filter((v) => v.key === "DEMAND.SEASONALITY");
  const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
  return (
    <div className="space-y-4">
      <ListForm {...p} d={{ ...p.d, values: p.d.values.filter((v) => v.key !== "DEMAND.SEASONALITY") }} />
      <Table title={t("season")} head={[t("station"), ...months.map((m) => ym(`2027-${m}`).slice(0, 3))]}>
        {seasons.map((v) => {
          const map = (p.edits.get(v.valueId) ?? v.pending?.newValue ?? v.value) as Record<string, string>;
          const editable = p.canEdit && v.editable && !v.pending;
          return <tr key={v.valueId}><td className="font-medium">{v.scope.stationCode}</td>{months.map((m) => { const text = option(map[m]); const cls = cn("inline-block w-full min-w-14 rounded px-1 py-1 text-center text-xs", SEASON[map[m]]); return <td key={m} className="!px-0.5 !py-1">{editable ? <button type="button" aria-label={t("seasonOf", { station: v.scope.stationCode ?? "", month: ym(`2027-${m}`).slice(0, 3), value: text })} className={cn(cls, "border border-dashed border-slate-300")} onClick={() => p.set(v, { ...map, [m]: NEXT[map[m]] })}>{text}</button> : <span className={cls}>{text}</span>}</td>; })}</tr>;
        })}
      </Table>
      {p.canEdit && <p className="text-xs text-muted-foreground">{t("seasonHint")}</p>}
    </div>
  );
}

// 23-3
function AllowanceForm(p: FormProps) {
  const t = useTranslations("RosterPlatform.manpower.assumption");
  const key = useMpLabel("assumption.key");
  const owner = useMpLabel("owner");
  const absence = useMpLabel("assumption.absence");
  const keys = [...new Set(p.d.values.map((v) => v.key))];
  const of = (k: string, pos: T.Position) => p.d.values.find((v) => v.key === k && v.scope.position === pos);
  const sums = (["CS", "MECH"] as const).map((pos) => p.d.values.filter((v) => v.scope.position === pos).reduce((n, v) => n + (Number(v.value) || 0), 0));
  const base = p.d.extras.baseShiftsPerYear ?? 0;
  return (
    <div className="space-y-4">
      <p className="text-sm">{t("base", { count: base })}</p>
      <Table title={t("allowanceTable")} head={[t("item"), t("days", { pos: "CS" }), "%", t("actual"), t("days", { pos: "Mech" }), "%", t("actual"), t("ownerHead")]}>
        {keys.map((k) => {
          const [cs, mech] = [of(k, "CS"), of(k, "MECH")];
          return <tr key={k}><td className="font-medium">{key(k)}</td>{[cs, mech].map((v, i) => v ? [<td key={`v${i}`}><ValueField {...p} v={v} label={`${key(k)} ${v.scope.position}`} /></td>, <td key={`p${i}`} className="tabular-nums text-muted-foreground">{v.derived?.percentOfBase ?? "—"}</td>, <td key={`a${i}`}><Actual v={v} /></td>] : <td key={i} colSpan={3} />)}<td>{owner((cs ?? mech)!.ownerRole)}</td></tr>;
        })}
        <tr className="bg-muted/40 font-semibold"><td>{t("total")}</td>{sums.map((n, i) => <td key={i} colSpan={3} className="tabular-nums">{t("totalDays", { count: n, pct: base ? Math.round((n / base) * 1000) / 10 : 0 })}</td>)}<td /></tr>
      </Table>
      {p.d.extras.longAbsences && <Card title={t("absences")}><p className="text-sm text-muted-foreground">{t("absencesHint")}</p><ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">{p.d.extras.longAbsences.map((a) => <li key={a.type}>{absence(a.type)}: <b>{a.countInYear}</b></li>)}</ul></Card>}
    </div>
  );
}

// 23-4 to 23-6, and the plain lists of the other groups
function ListForm(p: FormProps) {
  const t = useTranslations("RosterPlatform.manpower.assumption");
  const key = useMpLabel("assumption.key");
  const text = useMpLabel("assumption.text");
  const owner = useMpLabel("owner");
  const { courseRounds, totalLeadTimeNewCs: lead } = p.d.extras;
  const hasActual = p.d.values.some((v) => v.actual);
  const hasNotify = p.d.values.some((v) => v.recipients);
  return (
    <div className="space-y-4">
      {lead && <Notice tone={lead.actualMonths > lead.setMonths ? "warn" : "info"}>{t("leadNotice", { set: lead.setMonths, actual: lead.actualMonths })}</Notice>}
      <Table title={t("values")} head={[t("item"), t("value"), ...(hasActual ? [t("actual")] : []), ...(hasNotify ? [t("notify")] : []), t("ownerHead")]}>
        {p.d.values.map((v) => (
          <tr key={v.valueId}>
            <td className="font-medium">{key(v.key)} {v.scope.stationCode && <span className="font-normal text-muted-foreground">{v.scope.stationCode}</span>} {v.note?.code === "PARALLEL" && <Tag>{t("parallel")}</Tag>}</td>
            <td>{v.valueType === "OBJECT" ? text(v.key, v.value as T.Params) : <ValueField {...p} v={v} label={key(v.key)} unit />}</td>
            {hasActual && <td><Actual v={v} /></td>}
            {hasNotify && <td><span className="flex flex-wrap gap-1">{v.recipients?.map((r) => <Tag key={r}>{owner(r)}</Tag>)}</span></td>}
            <td>{owner(v.ownerRole)}</td>
          </tr>
        ))}
      </Table>
      {p.d.group === "COUNTING_RULE" && <Notice>{t("countingHint")}</Notice>}
      {courseRounds && <ReportTable title={t("courses")} hint={t("coursesHint")} head={[[t("course")], [t("rounds")], [t("seats"), true]]}>{courseRounds.map((c) => <tr key={c.course}><td>{c.course}</td><td>{c.rounds.map(ym).join(", ")}</td><Num>{c.seats}</Num></tr>)}</ReportTable>}
    </div>
  );
}

// ── Changes ────────────────────────────────────────────────

function useChangeText() {
  const t = useTranslations("RosterPlatform.manpower.assumption");
  const key = useMpLabel("assumption.key");
  const option = useMpLabel("assumption.option");
  const one = (x: T.AssumptionRaw) => (x === null ? "—" : typeof x === "object" ? "" : typeof x === "string" ? option(x) : String(x));
  return (k: string, scope: T.AssumptionValue["scope"], a: T.AssumptionRaw, b: T.AssumptionRaw) => [key(k), scope.stationCode, scope.position, typeof b === "object" && b !== null ? t("edited") : `${one(a)} → ${one(b)}`].filter(Boolean).join(" · ");
}

/** Changes of one owner: what they do to the plan, then save or send */
function ChangeBar({ setId, owner: role, items, onDone }: { setId: number; owner: T.Owner; items: { v: T.AssumptionValue; newValue: T.AssumptionRaw }[]; onDone: () => void }) {
  const t = useTranslations("RosterPlatform.manpower.assumption");
  const owner = useMpLabel("owner");
  const pos = useTranslations("RosterPlatform.manpower.position");
  const text = useChangeText();
  const [reason, setReason] = useState("");
  const body = items.map(({ v, newValue }) => ({ valueId: v.valueId, newValue }));
  const valid = body.every((b) => b.newValue !== null);
  const key = useDebounce(asText(body as never), 500);
  const settled = key === asText(body as never);
  const dry = useDryRun(["mp-assumption", setId, key], () => api.changeAssumptions(setId, JSON.parse(key), "", true), valid && settled);
  const send = useMpSave(() => api.changeAssumptions(setId, body, reason.trim(), false));
  const d = settled ? dry.data : undefined;
  return (
    <section className="sticky bottom-2 z-20 space-y-3 rounded-lg border-2 border-primary bg-card p-4 shadow-lg" aria-label={t("unsaved")}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">{t("unsavedOf", { owner: owner(role) })}</h3></div>
      <ul className="text-sm">{items.map(({ v, newValue }) => <li key={v.valueId}>{text(v.key, v.scope, v.value, newValue)}</li>)}</ul>
      {valid && (dry.isFetching || !settled) && <Checking />}
      {dry.isError && settled && <p role="alert" className="text-sm text-red-700">{t("cannotCheck")}</p>}
      {d && (
        <div className="max-h-40 space-y-1 overflow-y-auto text-sm">
          {d.derived.map((x) => <p key={`${x.key}${x.position}`}>{t("derived", { pos: pos(x.position), before: x.before, after: x.after, beforePct: x.beforePct, afterPct: x.afterPct })}</p>)}
          {d.impact.length ? d.impact.map((x) => <p key={`${x.stationCode}${x.position}`}>{t("impact", { station: x.stationCode, pos: pos(x.position), before: x.requiredBefore, after: x.requiredAfter, delta: signed(x.delta) })}</p>) : <p className="text-muted-foreground">{t("noImpact")}</p>}
          <p className="text-xs text-muted-foreground">{[d.requiresOwnerConfirmation && t("needsOwner", { owner: owner(d.ownerRole) }), d.willCreatePlanVersion && t("newVersion", { version: d.willCreatePlanVersion })].filter(Boolean).join(" ")}</p>
        </div>
      )}
      {d && <Field label={t("reason")} required={d.requiresOwnerConfirmation}><input value={reason} onChange={(e) => setReason(e.target.value)} className={fieldClass} /></Field>}
      <div className="flex flex-wrap gap-2"><Button type="button" size="md" disabled={!d || (d.requiresOwnerConfirmation && !reason.trim()) || send.pending} onClick={() => send.save(undefined, onDone)}>{d?.requiresOwnerConfirmation ? t("sendTo", { owner: owner(role) }) : t("save")}</Button><Button type="button" size="md" variant="outline" onClick={onDone}>{t("discard")}</Button></div>
    </section>
  );
}

const CHANGE_TONE = { PENDING_OWNER_CONFIRMATION: "amber", CONFIRMED: "green", REJECTED: "red", CANCELLED: "grey" } as const;
function History({ list }: { list: T.AssumptionChange[] }) {
  const t = useTranslations("RosterPlatform.manpower.assumption");
  const menu = useMpMenu();
  const at = useDateTime();
  const text = useChangeText();
  const [rejecting, setRejecting] = useState<T.AssumptionChange | null>(null);
  const decide = useMpSave((v: { c: T.AssumptionChange; action: "confirm" | "reject"; comment?: string }) => api.decideAssumptionChange(v.c.changeId, v.action, { comment: v.comment, rowVersion: v.c.rowVersion }));
  if (!list.length) return <p className="text-sm text-muted-foreground">{t("noHistory")}</p>;
  return (
    <ul className="divide-y divide-border text-sm">
      {list.map((c) => (
        <li key={c.changeId} className="space-y-1 py-2">
          {c.items.map((i) => <p key={i.valueId} className="font-medium">{text(i.key, i.scope, i.oldValue, i.newValue)}</p>)}
          {c.items[0]?.reason && <p>{c.items[0].reason}</p>}
          <p className="text-xs text-muted-foreground">{c.proposedByName} · {at(c.proposedAt)} <Tag tone={CHANGE_TONE[c.status]}>{t(`changeStatus.${c.status}`)}</Tag>{c.decidedByName && ` · ${c.decidedByName}`}{c.rejectReason && ` · ${c.rejectReason}`}</p>
          {menu.canEdit && c.canConfirm && <span className="flex gap-2"><Button type="button" size="sm" disabled={decide.pending} onClick={() => decide.save({ c, action: "confirm" })}>{t("confirm")}</Button><Button type="button" size="sm" variant="outline" color="destructive" onClick={() => setRejecting(c)}>{t("reject")}</Button></span>}
        </li>
      ))}
      {rejecting && <CommentModal title={t("rejectTitle")} confirm={t("reject")} pending={decide.pending} onClose={() => setRejecting(null)} onConfirm={(comment) => decide.save({ c: rejecting, action: "reject", comment }, () => setRejecting(null))} />}
    </ul>
  );
}
