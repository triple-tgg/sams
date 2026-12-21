"use client";

/** Rules & weights (prototype 30): hard rules with their sources and owner, and soft weights per station. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { canDo } from "@/lib/roster/access";
import { useRosterContext } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/settings/api";
import { useSettings } from "@/lib/api/roster-platform/settings/hooks";
import type { EffectiveRules, ParamSpec, Params, Rule, RuleAction, RuleItem, RuleOwner, RuleTemplate, SoftWeights } from "@/lib/api/roster-platform/settings/types";
import { useDebounce } from "@/hooks/useDebounce";
import { addMonths, monthStart } from "@/lib/roster/schedule/grid";
import { formatDuration, stationToday } from "@/lib/roster/time";
import { QueryState, fieldClass } from "../../flights/_shared/AssignBits";
import { CancelButton, Card, Field, Modal, Notice, Segmented, useDryRun } from "../../schedule/_shared/common";
import { ApproveReject, ConfirmModal, DataTable, EditButton, NumberInput, Tag, fullDay, useCodeLabel, useErrorText, useSave, useSettingsPerm, useUnsaved, type Tone } from "./common";

export const ACTION_TONE: Record<RuleAction, Tone> = { BLOCK: "red", APPROVAL_REQUIRED: "amber", WARN: "blue", CALCULATE: "grey" };

/** "≤ 72h · in 7 days" from the rule's numbers */
export function useParamText(templates: RuleTemplate[]) {
  const t = useTranslations("RosterPlatform.settings.rules");
  return (template: string, params: Params, empty = t("required")) => {
    const schema = templates.find((x) => x.code === template)?.paramsSchema ?? [];
    const one = (s: ParamSpec) => {
      const n = Number(params[s.name]);
      const text = s.unit === "MIN" ? formatDuration(n) : s.unit === "DAY" ? t("days", { count: n }) : s.unit === "NIGHT" ? t("nights", { count: n }) : String(params[s.name]);
      if (s.strictness === "NONE") return s.unit === "DAY" ? t("inDays", { count: n }) : text;
      return `${s.strictness === "LOWER_IS_STRICTER" ? "≤" : "≥"} ${text}`;
    };
    return schema.filter((s) => s.type !== "ENUM" && params[s.name] !== undefined).map(one).join(" · ") || empty;
  };
}

export function RulesPage() {
  const t = useTranslations("RosterPlatform.settings.rules");
  const { stationCode, timezone } = useRosterContext();
  const sets = useSettings(["rule-sets"], api.getRuleSets);
  const templates = useSettings(["rule-templates"], api.getRuleTemplates);
  const [picked, setPicked] = useState<string | null>(null);
  if (!sets.data || !templates.data) return <QueryState isError={sets.isError || templates.isError} onRetry={() => (void sets.refetch(), void templates.refetch())} />;
  const view = picked ?? String(sets.data[0]?.ruleSetId ?? "EFFECTIVE");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label={t("ruleSet")} value={view} onChange={setPicked} options={[...sets.data.map((s) => ({ value: String(s.ruleSetId), label: s.status === "DRAFT" ? t("draftSet", { name: s.name }) : s.name })), { value: "EFFECTIVE", label: t("effective", { station: stationCode ?? "" }) }]} />
      </div>
      {view === "EFFECTIVE" ? <EffectiveCard stationCode={stationCode ?? ""} date={stationToday(timezone)} templates={templates.data} /> : <HardCard key={view} ruleSetId={Number(view)} templates={templates.data} />}
      {stationCode && <WeightsCard stationCode={stationCode} />}
      <Card title={t("whoTitle")}>
        <ul className="space-y-1 text-sm">{(["QA", "HR", "PLANNING", "STATION"] as const).map((o) => <li key={o}><b>{t(`who.${o}.name`)}</b> · {t(`who.${o}.what`)}</li>)}</ul>
      </Card>
    </div>
  );
}

function EffectiveCard({ stationCode, date, templates }: { stationCode: string; date: string; templates: RuleTemplate[] }) {
  const t = useTranslations("RosterPlatform.settings.rules");
  const name = useCodeLabel("rules.name");
  const text = useParamText(templates);
  const q = useSettings(["effective", stationCode, date], () => api.getEffectiveRules(stationCode, date), { enabled: !!stationCode });
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} />;
  return (
    <Card title={t("effectiveTitle")} action={<Tag>{q.data.ruleSetVersion}</Tag>}>
      <DataTable head={[t("rule"), t("value"), t("sources"), t("chosenBy"), t("does"), t("owner")]}>
        {q.data.rules.map((r: EffectiveRules["rules"][number]) => (
          <tr key={r.applied.ruleId}>
            <td className="font-medium">{name(r.code)}</td>
            <td className="whitespace-nowrap">{text(r.template, r.applied.params)}</td>
            <td><Sources items={r.candidates.map((c) => ({ ref: c.source, params: c.params, on: c.isApplied }))} text={(p) => text(r.template, p, "")} /></td>
            <td>{t(`resolution.${r.resolution}`)}</td>
            <td><Tag tone={ACTION_TONE[r.applied.action]}>{t(`action.${r.applied.action}`)}</Tag></td>
            <td>{t(`who.${r.applied.ownerRole}.name`)}</td>
          </tr>
        ))}
      </DataTable>
    </Card>
  );
}

function Sources({ items, text }: { items: { ref: string; params: Params; on: boolean }[]; text: (p: Params) => string }) {
  return <span className="flex flex-wrap gap-1">{items.map((i) => <Tag key={i.ref} tone={i.on ? "blue" : "grey"}>{i.on && "✓ "}{i.ref} {text(i.params)}</Tag>)}</span>;
}

function HardCard({ ruleSetId, templates }: { ruleSetId: number; templates: RuleTemplate[] }) {
  const t = useTranslations("RosterPlatform.settings.rules");
  const name = useCodeLabel("rules.name");
  const hint = useTranslations("RosterPlatform.settings.rules.hint");
  const text = useParamText(templates);
  const perm = useSettingsPerm(null);
  const q = useSettings(["rules", ruleSetId], () => api.searchRules(ruleSetId));
  const [editing, setEditing] = useState<RuleItem | "NEW" | null>(null);
  const approve = useSave((r: Rule) => api.approveRule(r.ruleId, r.version));
  const reject = useSave((v: { r: Rule; reason: { code: string; text?: string } }) => api.rejectRule(v.r.ruleId, v.r.version, v.reason));
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} />;
  return (
    <Card title={t("hardTitle")} action={perm.create("RULE_PROPOSE") && <Button type="button" size="sm" onClick={() => setEditing("NEW")}>{t("add")}</Button>}>
      <p className="text-sm text-muted-foreground">{t("hardHint")}</p>
      {q.data.some((r) => r.pendingInterpretation) && <Notice tone="warn">{t("interpretation")}</Notice>}
      <DataTable head={[t("rule"), t("value"), t("sources"), t("does"), t("owner"), ""]}>
        {q.data.map((r) => {
          const d = r.pendingDraft;
          return (
            <tr key={r.ruleId}>
              <td className="min-w-48">
                <b className="font-medium">{name(r.code)}</b>
                {hint.has(r.code) && <span className="block text-xs text-muted-foreground">{hint(r.code)}</span>}
                <span className="mt-1 flex flex-wrap gap-1">
                  {r.status === "DRAFT" && <Tag tone="amber">{t("status.DRAFT")}</Tag>}
                  {r.status === "PENDING_APPROVAL" && <Tag tone="amber">{t("waiting", { owner: t(`who.${r.ownerRole}.name`) })}</Tag>}
                  {r.pendingInterpretation && <Tag tone="amber">{t("unconfirmed")}</Tag>}
                </span>
              </td>
              <td className="whitespace-nowrap font-semibold">
                {text(r.template, r.params)}
                {d && (
                  <span className="mt-1 block space-y-1">
                    <Tag tone="amber">→ {d.isEnabled ? text(d.template, d.params) : t("retired")}</Tag>
                    <span className="block text-xs font-normal text-muted-foreground">{d.status === "PENDING_APPROVAL" ? t("waiting", { owner: t(`who.${d.ownerRole}.name`) }) : t(`status.${d.status}`)} · {d.proposedBy?.shortName} · {fullDay(d.effectiveFrom)}</span>
                  </span>
                )}
              </td>
              <td><Sources items={r.references.map((x) => ({ ...x, on: x.ref === r.sourceRef }))} text={(p) => text(r.template, p, "")} /></td>
              <td>{r.isEnabled ? <Tag tone={ACTION_TONE[r.action]}>{t(`action.${r.action}`)}</Tag> : <Tag>{t("notUsed")}</Tag>}</td>
              <td>{t(`who.${r.ownerRole}.name`)}</td>
              <td className="whitespace-nowrap text-right">
                {d && r.canApprove && perm.menu.canEdit ? <ApproveReject pending={approve.pending || reject.pending} onApprove={() => approve.save(d)} onReject={(reason, close) => reject.save({ r: d, reason }, close)} /> : r.canPropose && perm.edit("RULE_PROPOSE") ? <EditButton onClick={() => setEditing(r)} /> : null}
              </td>
            </tr>
          );
        })}
      </DataTable>
      {editing === "NEW" ? <NewRule ruleSetId={ruleSetId} templates={templates} onClose={() => setEditing(null)} /> : editing && <RuleEditor rule={editing} template={templates.find((x) => x.code === editing.template)} text={text} onClose={() => setEditing(null)} />}
    </Card>
  );
}

// ── Editing ────────────────────────────────────────────────

function ParamForm({ schema, value, onChange }: { schema: ParamSpec[]; value: Params; onChange: (p: Params) => void }) {
  const label = useCodeLabel("rules.param");
  const option = useCodeLabel("rules.option");
  const set = (k: string, v: unknown) => onChange({ ...value, [k]: v });
  return (
    <>
      {schema.map((s) => (
        <Field key={s.name} label={label(s.name)} required={s.required}>
          {s.type === "ENUM" ? (
            <select value={String(value[s.name] ?? "")} onChange={(e) => set(s.name, e.target.value)} className={fieldClass}>{(s.options ?? []).map((o) => <option key={o} value={o}>{option(o)}</option>)}</select>
          ) : s.type === "BOOL" ? (
            <input type="checkbox" checked={!!value[s.name]} onChange={(e) => set(s.name, e.target.checked)} />
          ) : s.type === "TIME" ? (
            <input type="time" value={String(value[s.name] ?? "")} onChange={(e) => set(s.name, e.target.value)} className={fieldClass} />
          ) : s.unit === "MIN" && Number(value[s.name] ?? 0) >= 120 ? (
            <span className="flex items-center gap-2"><NumberInput value={Number(value[s.name]) / 60} min={0} onChange={(n) => set(s.name, Math.round(n * 60))} /><span className="text-xs text-muted-foreground">{option("HOURS")}</span></span>
          ) : (
            <span className="flex items-center gap-2"><NumberInput value={Number(value[s.name] ?? NaN)} onChange={(n) => set(s.name, n)} />{s.unit === "MIN" && <span className="text-xs text-muted-foreground">{option("MINUTES")}</span>}</span>
          )}
        </Field>
      ))}
    </>
  );
}
const paramsValid = (schema: ParamSpec[], p: Params) => schema.every((s) => !s.required || (s.type === "INT" || s.type === "DECIMAL" ? Number.isFinite(p[s.name]) && Number(p[s.name]) > 0 : p[s.name] !== undefined && p[s.name] !== ""));
const useNextMonth = () => addMonths(monthStart(stationToday(useRosterContext().timezone)), 1);

function RuleEditor({ rule, template, text, onClose }: { rule: RuleItem; template?: RuleTemplate; text: (template: string, p: Params) => string; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.rules");
  const name = useCodeLabel("rules.name");
  const errorText = useErrorText();
  const own = rule.pendingDraft ?? rule;
  const next = useNextMonth();
  const isDraft = !!rule.pendingDraft || rule.status === "DRAFT" || rule.status === "REJECTED";
  const [params, setParams] = useState<Params>(own.params);
  const [action, setAction] = useState<RuleAction>(own.action);
  const [from, setFrom] = useState(isDraft ? own.effectiveFrom : next);
  const [reason, setReason] = useState(isDraft ? (own.changeReason ?? "") : "");
  const [retiring, setRetiring] = useState(false);
  const [tested, setTested] = useState<string | null>(null);
  const schema = template?.paramsSchema ?? [];
  const filled = paramsValid(schema, params);
  const changed = JSON.stringify(params) !== JSON.stringify(rule.params) || action !== rule.action;
  const body = { params, action, effectiveFrom: from, changeReason: reason.trim(), rowVersion: rule.rowVersion };
  const debounced = useDebounce(params, 500);
  const dry = useDryRun(["rule", rule.ruleId, debounced], () => api.updateRule(rule.ruleId, { ...body, params: debounced, dryRun: true }), filled && schema.length > 0);
  const key = JSON.stringify(params);
  const impact = useDryRun(["rule-impact", rule.ruleId, key], () => api.getRuleImpact(rule.ruleId, params), tested === key);
  const versions = useSettings(["rule", rule.ruleId], () => api.getRule(rule.ruleId));
  const save = useSave(async (submit: boolean) => {
    await api.updateRule(rule.ruleId, body);
    if (submit) await api.submitRule(rule.ruleId);
  });
  const discard = useSave(() => api.discardRuleDraft(rule.ruleId), t("discarded"));
  const retire = useSave((r: { code: string; text?: string }) => api.retireRule(rule.ruleId, from, r), t("sent"));
  const owner = t(`who.${rule.ownerRole}.name`);
  const ok = filled && !!from && !!reason.trim() && (changed || isDraft) && !dry.isError && debounced === params && !dry.isFetching && !save.pending;
  return (
    <Modal
      wide
      title={name(rule.code)}
      description={t("editHint", { owner })}
      onClose={onClose}
      footer={
        <>
          {isDraft ? <Button type="button" size="md" variant="outline" color="destructive" disabled={discard.pending} onClick={() => discard.save(undefined, onClose)}>{t("discard")}</Button> : <Button type="button" size="md" variant="outline" color="destructive" onClick={() => setRetiring(true)}>{t("retire")}</Button>}
          <CancelButton onClick={onClose} />
          <Button type="button" size="md" variant="outline" disabled={!ok} onClick={() => save.save(false, onClose)}>{t("saveDraft")}</Button>
          <Button type="button" size="md" disabled={!ok} onClick={() => save.save(true, onClose)}>{t("sendTo", { owner })}</Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <ParamForm schema={schema} value={params} onChange={setParams} />
        <Field label={t("does")}><select value={action} onChange={(e) => setAction(e.target.value as RuleAction)} className={fieldClass}>{(template?.allowedActions ?? [rule.action]).map((a) => <option key={a} value={a}>{t(`action.${a}`)}</option>)}</select></Field>
        <Field label={t("from")} required><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={fieldClass} /></Field>
      </div>
      <Field label={t("reason")} required><input value={reason} onChange={(e) => setReason(e.target.value)} className={fieldClass} /></Field>
      {dry.isError && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{errorText(dry.error)}</p>}
      <div className="space-y-2">
        <Button type="button" size="sm" variant="outline" disabled={!filled || !changed || impact.isFetching} onClick={() => setTested(key)}>{t("test")}</Button>
        {tested === key && impact.data && (
          <ul className="space-y-1 text-sm">
            {impact.data.draftRosters.map((d) => <li key={d.periodId}>{t("impactDraft", { station: d.stationCode, month: d.month, count: d.newViolations })}</li>)}
            <li>{t(impact.data.publishedRosters.affected ? "impactPublished" : "impactNotPublished")}</li>
            {impact.data.manpower.map((m) => <li key={m.stationCode}>{t("impactManpower", { station: m.stationCode, cs: m.csDelta, mech: m.mechDelta })}</li>)}
          </ul>
        )}
      </div>
      {versions.data && (
        <section className="space-y-1">
          <h3 className="text-sm font-semibold">{t("history")}</h3>
          <ul className="space-y-1 text-sm">
            {versions.data.versions.map((v) => <li key={v.version}><b>v{v.version}</b> · {text(v.template, v.params)} · {t(`status.${v.status}`)} · {fullDay(v.effectiveFrom)}{v.proposedBy && ` · ${v.proposedBy.shortName}`}{v.changeReason && ` · ${v.changeReason}`}</li>)}
          </ul>
        </section>
      )}
      {retiring && <ConfirmModal title={t("retireTitle", { name: name(rule.code) })} description={t("retireHint", { owner, date: fullDay(from) })} confirm={t("sendTo", { owner })} danger reasonContext="SETTING" pending={retire.pending} onClose={() => setRetiring(false)} onConfirm={(r) => retire.save(r, onClose)} />}
    </Modal>
  );
}

function NewRule({ ruleSetId, templates, onClose }: { ruleSetId: number; templates: RuleTemplate[]; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.rules");
  const label = useCodeLabel("rules.template");
  const usable = templates.filter((x) => x.kind === "HARD" && x.isAvailable);
  const start = (x: RuleTemplate): Params => Object.fromEntries(x.paramsSchema.filter((s) => s.type === "ENUM").map((s) => [s.name, s.options?.[0]]));
  const [tpl, setTpl] = useState(usable[0]);
  const [params, setParams] = useState<Params>(() => start(usable[0]));
  const [f, setF] = useState({ code: "", ownerRole: "QA" as RuleOwner, sourceRef: "", effectiveFrom: useNextMonth(), changeReason: "", action: usable[0].allowedActions[0] });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const create = useSave(() => api.createRule({ ...f, ruleSetId, template: tpl.code, kind: "HARD", params, references: [{ ref: f.sourceRef, params }] }));
  const ok = paramsValid(tpl.paramsSchema, params) && /^[A-Z][A-Z0-9_]+$/.test(f.code) && f.sourceRef.trim() && f.effectiveFrom && f.changeReason.trim();
  return (
    <Modal title={t("add")} description={t("addHint")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!ok || create.pending} onClick={() => create.save(undefined, onClose)}>{t("saveDraft")}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("templateLabel")} required><select value={tpl.code} onChange={(e) => { const x = usable.find((y) => y.code === e.target.value)!; setTpl(x); setParams(start(x)); set({ action: x.allowedActions[0] }); }} className={fieldClass}>{usable.map((x) => <option key={x.code} value={x.code}>{label(x.code)}</option>)}</select></Field>
        <Field label={t("code")} required><input value={f.code} placeholder="REST_AFTER_TRAVEL" onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "_") })} className={fieldClass} /></Field>
        <ParamForm schema={tpl.paramsSchema} value={params} onChange={setParams} />
        <Field label={t("does")}><select value={f.action} onChange={(e) => set({ action: e.target.value as RuleAction })} className={fieldClass}>{tpl.allowedActions.map((a) => <option key={a} value={a}>{t(`action.${a}`)}</option>)}</select></Field>
        <Field label={t("owner")}><select value={f.ownerRole} onChange={(e) => set({ ownerRole: e.target.value as RuleOwner })} className={fieldClass}>{(["QA", "HR", "PLANNING"] as const).map((o) => <option key={o} value={o}>{t(`who.${o}.name`)}</option>)}</select></Field>
        <Field label={t("source")} required><input value={f.sourceRef} onChange={(e) => set({ sourceRef: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("from")} required><input type="date" value={f.effectiveFrom} onChange={(e) => set({ effectiveFrom: e.target.value })} className={fieldClass} /></Field>
      </div>
      <Field label={t("reason")} required><input value={f.changeReason} onChange={(e) => set({ changeReason: e.target.value })} className={fieldClass} /></Field>
    </Modal>
  );
}

// ── Soft weights ───────────────────────────────────────────

function WeightsCard({ stationCode }: { stationCode: string }) {
  const q = useSettings(["weights", stationCode], () => api.getSoftWeights(stationCode));
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} />;
  return <WeightsForm key={`${stationCode}${q.data.rowVersion}`} stationCode={stationCode} data={q.data} />;
}

function WeightsForm({ stationCode, data }: { stationCode: string; data: SoftWeights }) {
  const t = useTranslations("RosterPlatform.settings.rules");
  const ts = useTranslations("RosterPlatform.settings");
  const name = useCodeLabel("rules.soft");
  const perm = useSettingsPerm();
  const { me } = useRosterContext();
  // "*" only matches a grant for every station, which is what the company value needs
  const orgEdit = perm.menu.canEdit && canDo(me, "SOFT_WEIGHT_EDIT", "*");
  const stationEdit = perm.edit("SOFT_WEIGHT_EDIT");
  const [items, setItems] = useState(data.items);
  const set = (code: string, p: Partial<SoftWeights["items"][number]>) => setItems(items.map((i) => (i.ruleCode === code ? { ...i, ...p } : i)));
  const before = (code: string) => data.items.find((i) => i.ruleCode === code)!;
  const orgChanges = items.filter((i) => i.orgWeight !== before(i.ruleCode).orgWeight).map((i) => ({ ruleCode: i.ruleCode, weight: i.orgWeight }));
  const stationChanges = items.filter((i) => i.stationWeight !== before(i.ruleCode).stationWeight).map((i) => ({ ruleCode: i.ruleCode, weight: i.stationWeight }));
  const dirty = !!orgChanges.length || !!stationChanges.length;
  useUnsaved(dirty);
  const save = useSave(async () => {
    let rowVersion = data.rowVersion;
    if (orgChanges.length) rowVersion = (await api.saveSoftWeights({ stationCode: null, items: orgChanges, changeReason: "", rowVersion })).rowVersion;
    if (stationChanges.length) await api.saveSoftWeights({ stationCode, items: stationChanges, changeReason: "", rowVersion });
  });
  return (
    <Card title={t("softTitle")} action={dirty && <span className="flex gap-2"><CancelButton onClick={() => setItems(data.items)} /><Button type="button" size="md" disabled={save.pending} onClick={() => save.save(undefined)}>{ts("save")}</Button></span>}>
      <p className="text-sm text-muted-foreground">{t("softHint")}</p>
      <DataTable head={[t("goal"), t("orgWeight"), t("stationWeight", { station: stationCode })]}>
        {items.map((i) => (
          <tr key={i.ruleCode}>
            <td className="font-medium">{name(i.ruleCode)}</td>
            <td>
              <span className="flex items-center gap-3">
                <input type="range" min={0} max={10} value={i.orgWeight} disabled={!orgEdit} aria-label={t("weightOf", { name: name(i.ruleCode) })} onChange={(e) => set(i.ruleCode, { orgWeight: Number(e.target.value) })} className="w-40" />
                <b className="w-6 tabular-nums">{i.orgWeight}</b>
              </span>
            </td>
            <td>
              <select value={i.stationWeight ?? ""} disabled={!stationEdit} aria-label={t("stationWeight", { station: stationCode })} onChange={(e) => set(i.ruleCode, { stationWeight: e.target.value === "" ? null : Number(e.target.value) })} className={`${fieldClass} max-w-52`}>
                <option value="">{t("useOrg")}</option>
                {Array.from({ length: 11 }, (_, n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </td>
          </tr>
        ))}
      </DataTable>
    </Card>
  );
}
