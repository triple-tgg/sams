"use client";

/** Holidays & leave blackouts (prototype 31), per country and year. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DataFreshnessBadge, useRosterContext } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/settings/api";
import { useSettings } from "@/lib/api/roster-platform/settings/hooks";
import type { BlackoutResult, HolidayCalendar, HolidayFairness, LeaveBlackout } from "@/lib/api/roster-platform/settings/types";
import { dayMonth, dowLabel, monthEnd, monthLabel } from "@/lib/roster/schedule/grid";
import { stationToday } from "@/lib/roster/time";
import { EmptyState, QueryState, fieldClass } from "../../flights/_shared/AssignBits";
import { CancelButton, Card, Field, Modal, Segmented } from "../../schedule/_shared/common";
import { Chips, ConfirmModal, DataTable, EditButton, NumberInput, Row, Tag, fullDay, useCodeLabel, useSave, useSettingsPerm, useUnsaved } from "./common";

export function HolidaysPage() {
  const t = useTranslations("RosterPlatform.settings.holidays");
  const country = useCodeLabel("country");
  const { stations, timezone, timeDisplay } = useRosterContext();
  const countries = [...new Set(stations.map((s) => s.countryCode))];
  const thisYear = Number(stationToday(timezone).slice(0, 4));
  const [cc, setCc] = useState(countries[0] ?? "TH");
  const [year, setYear] = useState(thisYear + 1);
  const cal = useSettings(["holidays", cc, year], () => api.getHolidayCalendar(cc, year));
  const black = useSettings(["blackouts", cc, year], () => api.searchBlackouts(cc, year));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label={t("country")} value={cc} onChange={(e) => setCc(e.target.value)} className={cn(fieldClass, "w-auto")}>{countries.map((c) => <option key={c} value={c}>{country(c)}</option>)}</select>
        <Segmented label={t("year")} value={String(year)} onChange={(y) => setYear(Number(y))} options={[thisYear, thisYear + 1, thisYear + 2].map((y) => ({ value: String(y), label: String(y) }))} />
        {cal.data && <DataFreshnessBadge syncedAt={cal.data.syncedAt} sourceLabel="Human OS" timezone={timezone} timeDisplay={timeDisplay} />}
      </div>
      {!cal.data ? <QueryState isError={cal.isError} onRetry={() => void cal.refetch()} /> : <YearGrid cal={cal.data} blackouts={black.data ?? []} />}
      <Blackouts countryCode={cc} items={black.data} isError={black.isError} retry={() => void black.refetch()} />
      <Fairness countryCode={cc} year={year} />
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

function YearGrid({ cal, blackouts }: { cal: HolidayCalendar; blackouts: LeaveBlackout[] }) {
  const t = useTranslations("RosterPlatform.settings.holidays");
  const byDate = new Map(cal.holidays.filter((h) => h.date).map((h) => [h.date!, h.nameEn]));
  const tone = (d: string) => {
    const hit = blackouts.filter((b) => b.dateFrom && b.dateTo && d >= b.dateFrom && d <= b.dateTo);
    return hit.some((b) => b.type === "BLACKOUT") ? "BLACKOUT" : hit.length ? "LIMITED" : null;
  };
  return (
    <Card title={t("calendar", { count: cal.holidays.length })} action={<span className="flex flex-wrap gap-2 text-xs"><Tag tone="red">{t("holiday")}</Tag><span className="rounded bg-slate-300 px-2 py-0.5">{t("type.BLACKOUT")}</span><span className="rounded bg-amber-200 px-2 py-0.5">{t("type.LIMITED")}</span></span>}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 12 }, (_, i) => {
          const first = `${cal.year}-${pad(i + 1)}-01`;
          const lead = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(dowLabel(first));
          const mine = cal.holidays.filter((h) => h.month === i + 1);
          return (
            <section key={i} className="space-y-1 rounded-md border border-border p-2">
              <h4 className="text-sm font-semibold">{monthLabel(first)}</h4>
              <div className="grid grid-cols-7 gap-px text-center text-xs tabular-nums" aria-hidden="true">
                {Array.from({ length: lead }, (_, n) => <span key={n} />)}
                {Array.from({ length: +monthEnd(first).slice(8) }, (_, n) => {
                  const d = `${cal.year}-${pad(i + 1)}-${pad(n + 1)}`;
                  const b = tone(d);
                  return <span key={d} title={byDate.get(d)} className={cn("rounded py-0.5", b === "BLACKOUT" && "bg-slate-300", b === "LIMITED" && "bg-amber-200", byDate.has(d) && "font-bold text-red-700 ring-1 ring-red-400")}>{n + 1}</span>;
                })}
              </div>
              <ul className="text-xs text-muted-foreground">{mine.map((h) => <li key={`${h.date}${h.nameEn}`}>{h.date ? dayMonth(h.date) : t("dateTbc")} · {h.nameEn}</li>)}</ul>
            </section>
          );
        })}
      </div>
    </Card>
  );
}

function Blackouts({ countryCode, items, isError, retry }: { countryCode: string; items?: LeaveBlackout[]; isError: boolean; retry: () => void }) {
  const t = useTranslations("RosterPlatform.settings.holidays");
  const ts = useTranslations("RosterPlatform.settings");
  const ref = useCodeLabel("holidays.ref");
  const perm = useSettingsPerm(null);
  const [editing, setEditing] = useState<LeaveBlackout | "NEW" | null>(null);
  const [removing, setRemoving] = useState<LeaveBlackout | null>(null);
  const remove = useSave((id: number) => api.deleteBlackout(id), ts("deleted"));
  const dates = (b: LeaveBlackout) => (b.holidayRef ? t("around", { name: ref(b.holidayRef.code), before: b.holidayRef.daysBefore, after: b.holidayRef.daysAfter }) : `${fullDay(b.dateFrom)} – ${fullDay(b.dateTo)}`);
  return (
    <Card title={t("blackouts")} action={perm.create("HOLIDAY_SETTING_EDIT") && <Button type="button" size="sm" onClick={() => setEditing("NEW")}>{t("add")}</Button>}>
      {!items ? <QueryState isError={isError} onRetry={retry} rows={2} /> : !items.length ? <EmptyState>{t("none")}</EmptyState> : (
        <DataTable head={[t("dates"), t("typeLabel"), t("stations"), t("why"), ""]}>
          {items.map((b) => (
            <tr key={b.id}>
              <td className="whitespace-nowrap font-medium">{dates(b)}</td>
              <td><Tag tone={b.type === "BLACKOUT" ? "red" : "amber"}>{t(`type.${b.type}`)}</Tag>{b.limit && <span className="ml-1 text-xs">{t("perTeam", { count: b.limit.perTeam })}</span>}</td>
              <td>{b.stationCodes.includes("*") ? t("allStations") : b.stationCodes.join(", ")}</td>
              <td>{b.reasonText}</td>
              <td className="whitespace-nowrap text-right"><span className="inline-flex gap-1">{perm.edit("HOLIDAY_SETTING_EDIT") && <EditButton onClick={() => setEditing(b)} />}{perm.remove("HOLIDAY_SETTING_EDIT") && <Button type="button" size="sm" variant="outline" color="destructive" onClick={() => setRemoving(b)}>{ts("delete")}</Button>}</span></td>
            </tr>
          ))}
        </DataTable>
      )}
      {editing && <BlackoutDialog countryCode={countryCode} item={editing === "NEW" ? null : editing} onClose={() => setEditing(null)} />}
      {removing && <ConfirmModal title={t("removeTitle")} description={`${dates(removing)} · ${removing.reasonText}`} confirm={ts("delete")} danger pending={remove.pending} onClose={() => setRemoving(null)} onConfirm={() => remove.save(removing.id, () => setRemoving(null))} />}
    </Card>
  );
}

function BlackoutDialog({ countryCode, item, onClose }: { countryCode: string; item: LeaveBlackout | null; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.holidays");
  const ts = useTranslations("RosterPlatform.settings");
  const ref = useCodeLabel("holidays.ref");
  const { stations } = useRosterContext();
  const [f, setF] = useState({ stationCodes: item?.stationCodes ?? ["*"], type: item?.type ?? ("BLACKOUT" as LeaveBlackout["type"]), byHoliday: !!item?.holidayRef, dateFrom: item?.dateFrom ?? "", dateTo: item?.dateTo ?? "", refCode: item?.holidayRef?.code ?? "CHINESE_NEW_YEAR", before: item?.holidayRef?.daysBefore ?? 0, after: item?.holidayRef?.daysAfter ?? 0, perTeam: item?.limit?.perTeam ?? 1, reasonText: item?.reasonText ?? "" });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const [result, setResult] = useState<BlackoutResult["affectedApprovedLeaves"] | null>(null);
  const save = useSave(() => api.saveBlackout(item?.id ?? null, { countryCode, stationCodes: f.stationCodes, type: f.type, dateFrom: f.byHoliday ? null : f.dateFrom, dateTo: f.byHoliday ? null : f.dateTo, holidayRef: f.byHoliday ? { code: f.refCode, daysBefore: f.before, daysAfter: f.after } : null, limit: f.type === "LIMITED" ? { perTeam: f.perTeam } : null, reasonText: f.reasonText.trim(), rowVersion: item?.rowVersion }));
  const ok = f.stationCodes.length && f.reasonText.trim() && (f.byHoliday ? Number.isInteger(f.before) && Number.isInteger(f.after) : f.dateFrom && f.dateTo >= f.dateFrom) && (f.type === "BLACKOUT" || f.perTeam >= 1);
  if (result)
    return (
      <Modal title={t("affectedTitle")} description={t("affectedHint")} onClose={onClose} footer={<CancelButton onClick={onClose}>{ts("close")}</CancelButton>}>
        <ul className="space-y-1 text-sm">{result.map((a) => <li key={a.staffId}><b>{a.shortName}</b> · {fullDay(a.from)} – {fullDay(a.to)}</li>)}</ul>
      </Modal>
    );
  return (
    <Modal title={item ? t("editTitle") : t("add")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!ok || save.pending} onClick={() => save.save(undefined, (r) => (r.affectedApprovedLeaves.length ? setResult(r.affectedApprovedLeaves) : onClose()))}>{ts("save")}</Button></>}>
      <Segmented label={t("typeLabel")} value={f.type} onChange={(type) => set({ type })} options={(["BLACKOUT", "LIMITED"] as const).map((v) => ({ value: v, label: t(`type.${v}`) }))} />
      {f.type === "LIMITED" && <Field label={t("perTeamLabel")} required><NumberInput min={1} value={f.perTeam} onChange={(perTeam) => set({ perTeam })} /></Field>}
      <div className="space-y-1 text-sm">
        <span className="font-medium">{t("stations")}</span>
        <Chips label={t("stations")} options={[{ value: "*", label: t("allStations") }, ...stations.filter((s) => s.countryCode === countryCode).map((s) => ({ value: s.code, label: s.code }))]} value={f.stationCodes} onChange={(v) => set({ stationCodes: v.includes("*") && !f.stationCodes.includes("*") ? ["*"] : v.length > 1 ? v.filter((x) => x !== "*") : v })} />
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.byHoliday} onChange={(e) => set({ byHoliday: e.target.checked })} />{t("byHoliday")}</label>
      {f.byHoliday ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t("holiday")}><select value={f.refCode} onChange={(e) => set({ refCode: e.target.value })} className={fieldClass}>{[...new Set(["CHINESE_NEW_YEAR", f.refCode])].map((c) => <option key={c} value={c}>{ref(c)}</option>)}</select></Field>
          <Field label={t("daysBefore")}><NumberInput value={f.before} onChange={(before) => set({ before })} /></Field>
          <Field label={t("daysAfter")}><NumberInput value={f.after} onChange={(after) => set({ after })} /></Field>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("from")} required><input type="date" value={f.dateFrom} onChange={(e) => set({ dateFrom: e.target.value })} className={fieldClass} /></Field>
          <Field label={t("to")} required><input type="date" min={f.dateFrom} value={f.dateTo} onChange={(e) => set({ dateTo: e.target.value })} className={fieldClass} /></Field>
        </div>
      )}
      <Field label={t("why")} required><input value={f.reasonText} onChange={(e) => set({ reasonText: e.target.value })} className={fieldClass} /></Field>
    </Modal>
  );
}

function Fairness({ countryCode, year }: { countryCode: string; year: number }) {
  const q = useSettings(["fairness", countryCode, year], () => api.getHolidayFairness(countryCode, year));
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} rows={2} />;
  return <FairnessForm key={`${countryCode}${year}${q.data.settings.rowVersion}`} data={q.data} />;
}

function FairnessForm({ data }: { data: HolidayFairness }) {
  const t = useTranslations("RosterPlatform.settings.holidays");
  const ts = useTranslations("RosterPlatform.settings");
  const canEdit = useSettingsPerm(null).edit("HOLIDAY_SETTING_EDIT");
  const [f, setF] = useState(data.settings);
  const dirty = JSON.stringify(f) !== JSON.stringify(data.settings);
  useUnsaved(dirty);
  const save = useSave(() => api.saveHolidayFairness(f));
  const ok = f.maxPublicHolidaysPerPersonYear >= 0 && f.lookbackYears >= 1;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title={t("fairness")} action={dirty && <span className="flex gap-2"><CancelButton onClick={() => setF(data.settings)} /><Button type="button" size="md" disabled={!ok || save.pending} onClick={() => save.save(undefined)}>{ts("save")}</Button></span>}>
        <div>
          <Row label={t("maxDays")}><NumberInput max={30} disabled={!canEdit} value={f.maxPublicHolidaysPerPersonYear} onChange={(n) => setF({ ...f, maxPublicHolidaysPerPersonYear: n })} /></Row>
          <Row label={t("noRepeat")}><input type="checkbox" disabled={!canEdit} checked={f.noRepeatEnabled} onChange={(e) => setF({ ...f, noRepeatEnabled: e.target.checked })} /></Row>
          <Row label={t("lookback")}><NumberInput min={1} max={5} disabled={!canEdit || !f.noRepeatEnabled} value={f.lookbackYears} onChange={(n) => setF({ ...f, lookbackYears: n })} /></Row>
        </div>
        <p className="text-xs text-muted-foreground">{t("linked", { weight: data.linkedSoftRule.weight })}</p>
      </Card>
      <Card title={t("topWorkers")}>
        {!data.topWorkers.length ? <EmptyState>{t("noWorkers")}</EmptyState> : <ul className="space-y-1 text-sm">{data.topWorkers.map((w) => <li key={w.staffId} className="flex justify-between"><span>{w.shortName} · {w.stationCode}</span><Tag tone={w.overThreshold ? "amber" : "grey"}>{t("daysCount", { count: w.days })}</Tag></li>)}</ul>}
      </Card>
    </div>
  );
}
