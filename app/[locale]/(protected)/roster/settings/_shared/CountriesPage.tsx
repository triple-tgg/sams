"use client";

/** Countries and rule sets (prototype 32b): countries, employment groups and how the rule layers work together. */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useRosterContext } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/settings/api";
import { useSettings } from "@/lib/api/roster-platform/settings/hooks";
import type { Country, CountryWrite, EmploymentGroup, EmploymentGroupWrite } from "@/lib/api/roster-platform/settings/types";
import { formatDuration } from "@/lib/roster/time";
import { QueryState, fieldClass } from "../../flights/_shared/AssignBits";
import { CancelButton, Card, Field, Modal, Notice } from "../../schedule/_shared/common";
import { ACTION_TONE, useParamText } from "./RulesPage";
import { NewStation } from "./StationsPage";
import { DataTable, EditButton, Tag, useCodeLabel, useSave, useSettingsPerm } from "./common";

const ZONES = ["Asia/Bangkok", "Asia/Tokyo", "Asia/Singapore", "Asia/Hong_Kong", "Asia/Ho_Chi_Minh", "Asia/Seoul", "Asia/Kolkata", "Asia/Dubai"];

export function CountriesPage() {
  const t = useTranslations("RosterPlatform.settings.countries");
  const perm = useSettingsPerm(null);
  const router = useRouter();
  const { stations, setStationCode } = useRosterContext();
  const countries = useSettings(["countries"], api.searchCountries);
  const groups = useSettings(["employment-groups"], api.searchEmploymentGroups);
  const sets = useSettings(["rule-sets"], api.getRuleSets);
  const [country, setCountry] = useState<Country | "NEW" | null>(null);
  const [group, setGroup] = useState<EmploymentGroup | "NEW" | null>(null);
  const [station, setStation] = useState(false);
  const [draft, setDraft] = useState<Country | null>(null);
  if (!countries.data || !groups.data || !sets.data) return <QueryState isError={countries.isError || groups.isError || sets.isError} onRetry={() => (void countries.refetch(), void groups.refetch(), void sets.refetch())} />;
  const list = countries.data;
  const setName = (id: number | null) => sets.data.find((s) => s.ruleSetId === id)?.name ?? t("none");
  const countryName = (code: string) => list.find((c) => c.code === code)?.name ?? code;
  const calendarName = (id: number | null) => list.find((c) => c.holidayCalendar?.calendarId === id && id)?.name ?? t("none");
  return (
    <div className="space-y-4">
      {list.filter((c) => c.laborRuleSet?.status === "DRAFT").map((c) => <Notice key={c.code} tone="warn">{t("draftNotice", { country: c.name })}</Notice>)}
      <Card
        title={t("title")}
        action={perm.create("COUNTRY_EDIT") && (
          <span className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setCountry("NEW")}>{t("add")}</Button>
            <Button type="button" size="sm" onClick={() => setStation(true)}>{t("newStation")}</Button>
          </span>
        )}
      >
        <DataTable head={[t("country"), t("timezone"), t("regulator"), t("rules"), t("calendar"), t("privacy"), t("stations"), ""]}>
          {list.map((c) => {
            const s = c.laborRuleSet?.summary;
            const parts = [s?.normalDailyMin && t("perDay", { time: formatDuration(s.normalDailyMin) }), s?.normalWeeklyMin && t("perWeek", { time: formatDuration(s.normalWeeklyMin) }), s?.otCap7dMin && t("otCap", { time: formatDuration(s.otCap7dMin) })].filter(Boolean);
            return (
              <tr key={c.code}>
                <td className="whitespace-nowrap font-medium">{c.name} <span className="font-normal text-muted-foreground">{c.code}</span></td>
                <td className="whitespace-nowrap">{c.timezone}</td>
                <td>{c.regulator}</td>
                <td className="min-w-44">
                  {!c.laborRuleSet ? <Tag tone="amber">{t("none")}</Tag> : c.laborRuleSet.status === "DRAFT" ? (
                    <><Tag tone="amber">{t("draft")}</Tag> <button type="button" className="block text-sm font-medium text-primary hover:underline" aria-expanded={draft?.code === c.code} onClick={() => setDraft(draft?.code === c.code ? null : c)}>{t(draft?.code === c.code ? "hideDraft" : "showDraft")}</button></>
                  ) : <>{setName(c.laborRuleSet.ruleSetId)}{parts.length > 0 && <span className="block text-xs text-muted-foreground">{parts.join(" · ")}</span>}</>}
                </td>
                <td className="whitespace-nowrap">{c.holidayCalendar?.status === "IMPORTED" ? <Tag tone="green">{t("imported", { year: c.holidayCalendar.year })}</Tag> : <Tag tone="amber">{t("notImported")}</Tag>}</td>
                <td>{c.privacyLaw}</td>
                <td><span className="flex min-w-32 flex-wrap gap-1">{c.stationCodes.map((x) => <Tag key={x}>{x}</Tag>)}</span></td>
                <td className="text-right">{perm.edit("COUNTRY_EDIT") && <EditButton onClick={() => setCountry(c)} />}</td>
              </tr>
            );
          })}
        </DataTable>
      </Card>
      {draft?.laborRuleSet && <DraftRules country={draft.name} ruleSetId={draft.laborRuleSet.ruleSetId} />}
      <Card title={t("groupsTitle")} action={perm.create("EMPLOYMENT_GROUP_EDIT") && <Button type="button" size="sm" variant="outline" onClick={() => setGroup("NEW")}>{t("addGroup")}</Button>}>
        <p className="text-sm text-muted-foreground">{t("groupsHint")}</p>
        <DataTable head={[t("group"), t("employer"), t("rules"), t("calendar"), t("people"), ""]}>
          {groups.data.map((g) => (
            <tr key={g.id}>
              <td className="min-w-48"><span className="font-medium">{g.name}</span> {g.status === "PENDING_DECISION" && <Tag tone="amber">{t("pending")}</Tag>}<span className="block text-xs text-muted-foreground">{g.code} · {countryName(g.countryCode)}</span></td>
              <td>{g.employerName}</td>
              <td>{setName(g.laborRuleSetId)}</td>
              <td>{calendarName(g.holidayCalendarId)}</td>
              <td className="tabular-nums">{g.staffCount}</td>
              <td className="text-right">{perm.edit("EMPLOYMENT_GROUP_EDIT") && <EditButton onClick={() => setGroup(g)} />}</td>
            </tr>
          ))}
        </DataTable>
      </Card>
      <Card title={t("layersTitle")} action={<Link href="/roster/settings/rules" className="text-sm font-medium text-primary hover:underline">{t("openRules")}</Link>}>
        <ol className="grid gap-3 md:grid-cols-3">
          {(["ORG", "COUNTRY", "STATION"] as const).map((l, i) => (
            <li key={l} className="rounded-md border border-border p-3 text-sm"><b className="block">{i + 1}. {t(`layer.${l}.name`)}</b><span className="text-muted-foreground">{t(`layer.${l}.what`)}</span></li>
          ))}
        </ol>
        <p className="text-sm">{t("layersHint")}</p>
      </Card>
      {country && <CountryModal value={country === "NEW" ? null : country} taken={list.map((c) => c.code)} sets={sets.data.filter((s) => s.layer === "COUNTRY")} zones={[...new Set([...ZONES, ...stations.map((s) => s.timezone), ...list.map((c) => c.timezone)])]} canLink={perm.edit("EMPLOYMENT_GROUP_EDIT")} onClose={() => setCountry(null)} />}
      {group && <GroupModal value={group === "NEW" ? null : group} countries={list} sets={sets.data.filter((s) => s.layer === "COUNTRY")} onClose={() => setGroup(null)} />}
      {station && <NewStation onClose={() => setStation(false)} onDone={(code) => { setStation(false); setStationCode(code); router.push(`/roster/settings/stations?station=${code}`); }} />}
    </div>
  );
}

/** Rules of a country whose rule set is not approved yet */
function DraftRules({ country, ruleSetId }: { country: string; ruleSetId: number }) {
  const t = useTranslations("RosterPlatform.settings.countries");
  const tr = useTranslations("RosterPlatform.settings.rules");
  const name = useCodeLabel("rules.name");
  const template = useCodeLabel("rules.template");
  const rules = useSettings(["rules", ruleSetId], () => api.searchRules(ruleSetId));
  const templates = useSettings(["rule-templates"], api.getRuleTemplates);
  const text = useParamText(templates.data ?? []);
  if (!rules.data || !templates.data) return <QueryState isError={rules.isError || templates.isError} onRetry={() => (void rules.refetch(), void templates.refetch())} />;
  return (
    <Card title={t("draftTitle", { country })}>
      <Notice tone="warn">{t("draftHint")}</Notice>
      <DataTable head={[tr("rule"), tr("value"), t("template"), tr("does")]}>
        {rules.data.map((r) => (
          <tr key={r.ruleId}>
            <td className="font-medium">{name(r.code)}</td>
            <td className="whitespace-nowrap">{text(r.template, r.params)}</td>
            <td>{template(r.template)} {templates.data.find((x) => x.code === r.template)?.isAvailable === false && <Tag tone="violet">{t("newTemplate")}</Tag>}</td>
            <td><Tag tone={ACTION_TONE[r.action]}>{tr(`action.${r.action}`)}</Tag></td>
          </tr>
        ))}
      </DataTable>
    </Card>
  );
}

interface SetOption {
  ruleSetId: number;
  name: string;
}
function SetSelect({ value, onChange, sets, disabled }: { value: number | null; onChange: (v: number | null) => void; sets: SetOption[]; disabled?: boolean }) {
  const t = useTranslations("RosterPlatform.settings.countries");
  return <select value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={fieldClass}><option value="">{t("none")}</option>{sets.map((s) => <option key={s.ruleSetId} value={s.ruleSetId}>{s.name}</option>)}</select>;
}

function CountryModal({ value, taken, sets, zones, canLink, onClose }: { value: Country | null; taken: string[]; sets: SetOption[]; zones: string[]; canLink: boolean; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.countries");
  const ts = useTranslations("RosterPlatform.settings");
  const [f, setF] = useState<CountryWrite>({ code: value?.code ?? "", name: value?.name ?? "", timezone: value?.timezone ?? zones[0], regulator: value?.regulator ?? "", privacyLaw: value?.privacyLaw ?? "", laborRuleSetId: value?.laborRuleSet?.ruleSetId ?? null });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const save = useSave(() => api.saveCountry(!value, { ...f, rowVersion: value?.rowVersion }));
  const isTaken = !value && taken.includes(f.code);
  return (
    <Modal title={value ? t("editTitle", { country: value.name }) : t("add")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!/^[A-Z]{2}$/.test(f.code) || isTaken || !f.name.trim() || !f.regulator.trim() || save.pending} onClick={() => save.save(undefined, onClose)}>{ts(value ? "save" : "create")}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("code")} required><input maxLength={2} value={f.code} disabled={!!value} onChange={(e) => set({ code: e.target.value.toUpperCase() })} className={fieldClass} /></Field>
        <Field label={t("name")} required><input value={f.name} onChange={(e) => set({ name: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("timezone")} required><select value={f.timezone} onChange={(e) => set({ timezone: e.target.value })} className={fieldClass}>{zones.map((z) => <option key={z}>{z}</option>)}</select></Field>
        <Field label={t("regulator")} required><input value={f.regulator} onChange={(e) => set({ regulator: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("privacy")}><input value={f.privacyLaw} onChange={(e) => set({ privacyLaw: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("rules")}><SetSelect value={f.laborRuleSetId} sets={sets} disabled={!canLink} onChange={(laborRuleSetId) => set({ laborRuleSetId })} /></Field>
      </div>
      {isTaken && <p role="alert" className="text-sm text-red-700">{t("taken")}</p>}
      {!canLink && <p className="text-xs text-muted-foreground">{t("hrLinks")}</p>}
    </Modal>
  );
}

function GroupModal({ value, countries, sets, onClose }: { value: EmploymentGroup | null; countries: Country[]; sets: SetOption[]; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.countries");
  const ts = useTranslations("RosterPlatform.settings");
  const first = countries[0];
  const [f, setF] = useState<EmploymentGroupWrite & { employerName: string }>({ code: value?.code ?? "", name: value?.name ?? "", countryCode: value?.countryCode ?? first?.code ?? "", employerName: value?.employerName ?? "", laborRuleSetId: value ? value.laborRuleSetId : (first?.laborRuleSet?.ruleSetId ?? null), holidayCalendarId: value ? value.holidayCalendarId : (first?.holidayCalendar?.calendarId ?? null), status: value?.status ?? "ACTIVE" });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const save = useSave(() => api.saveEmploymentGroup(value?.id ?? null, { ...f, rowVersion: value?.rowVersion }));
  const pickCountry = (code: string) => {
    const c = countries.find((x) => x.code === code);
    set({ countryCode: code, laborRuleSetId: c?.laborRuleSet?.ruleSetId ?? null, holidayCalendarId: c?.holidayCalendar?.calendarId ?? null });
  };
  return (
    <Modal title={value ? t("editTitle", { country: value.name }) : t("addGroup")} description={value ? t("groupEditHint") : undefined} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!f.code.trim() || !f.name.trim() || save.pending} onClick={() => save.save(undefined, onClose)}>{ts(value ? "save" : "create")}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("groupCode")} required><input value={f.code} disabled={!!value} onChange={(e) => set({ code: e.target.value.toUpperCase() })} className={fieldClass} /></Field>
        <Field label={t("name")} required><input value={f.name} onChange={(e) => set({ name: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("employer")}><input value={f.employerName} onChange={(e) => set({ employerName: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("employerCountry")}><select value={f.countryCode} onChange={(e) => pickCountry(e.target.value)} className={fieldClass}>{countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></Field>
        <Field label={t("rules")}><SetSelect value={f.laborRuleSetId} sets={sets} onChange={(laborRuleSetId) => set({ laborRuleSetId })} /></Field>
        <Field label={t("calendar")}><select value={f.holidayCalendarId ?? ""} onChange={(e) => set({ holidayCalendarId: e.target.value ? Number(e.target.value) : null })} className={fieldClass}><option value="">{t("none")}</option>{countries.map((c) => c.holidayCalendar && <option key={c.code} value={c.holidayCalendar.calendarId}>{c.name}</option>)}</select></Field>
        <Field label={t("status")}><select value={f.status} onChange={(e) => set({ status: e.target.value as EmploymentGroup["status"] })} className={fieldClass}><option value="ACTIVE">{t("active")}</option><option value="PENDING_DECISION">{t("pending")}</option></select></Field>
      </div>
      {f.status === "PENDING_DECISION" && <p className="text-xs text-muted-foreground">{t("pendingHint")}</p>}
    </Modal>
  );
}
