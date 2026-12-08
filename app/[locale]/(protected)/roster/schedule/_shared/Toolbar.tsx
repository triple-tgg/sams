"use client";

/** Filter bar of the Work Schedule (prototype TB). Everything it sets lives in the URL. */
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ChevronDown, Search, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useRosterContext } from "@/components/roster";
import { createScheduleView, deleteScheduleView, updateScheduleView } from "@/lib/api/roster-platform/schedule/api";
import { useRotations, useScheduleViews, useScheduleWrite } from "@/lib/api/roster-platform/schedule/hooks";
import type { ScheduleSavedView } from "@/lib/api/roster-platform/schedule/types";
import { dayMonth, filterParams, type ScheduleState } from "@/lib/roster/schedule/grid";
import { Segmented, useScheduleError } from "./common";

const btn = "inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-muted";

export function Toolbar({ state, nav, types, dutyDate, multi, onMulti, onImport }: {
  state: ScheduleState;
  nav: (patch: Record<string, string | null>) => void;
  types: string[];
  /** Day used by "Only on duty" */
  dutyDate: string;
  multi: boolean;
  /** Missing = the user cannot use it here */
  onMulti?: () => void;
  onImport?: () => void;
}) {
  const t = useTranslations("RosterPlatform.schedule.toolbar");
  const { stationCode } = useRosterContext();
  const f = state.filters;
  const rotated = useRotations({ stationCode: stationCode ?? "", direction: "OUT", activeOn: state.anchor });
  const targets = Array.from(new Set(rotated.data?.map((r) => r.toStationCode)));
  const picked = f.aircraftTypeCodes ?? [];

  const [q, setQ] = useState(f.text ?? "");
  const navRef = useRef(nav);
  navRef.current = nav;
  // Follow the URL (back button, saved view), but not while the user is ahead of it
  useEffect(() => setQ(f.text ?? ""), [f.text]);
  useEffect(() => {
    if (q.trim() === (f.text ?? "")) return;
    const id = setTimeout(() => navRef.current({ q: q.trim() || null }), 300);
    return () => clearTimeout(id);
  }, [q, f.text]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {targets.map((st) => (
        <button key={st} type="button" onClick={() => nav({ station: st })} className="h-9 rounded-md border border-dashed border-primary px-3 text-sm font-medium text-primary hover:bg-primary/5">
          {t("rotated", { station: st })}
        </button>
      ))}
      <span className="text-sm text-muted-foreground">{t("groupBy")}</span>
      <Segmented label={t("groupBy")} value={state.groupBy} onChange={(g) => nav({ groupBy: g === "PERSON" ? null : g })} options={(["PERSON", "TEAM", "SHIFT_PATTERN", "POSITION"] as const).map((g) => ({ value: g, label: t(`group.${g}`) }))} />
      <select aria-label={t("position")} value={f.licenseCategories?.[0] ?? f.positions?.[0] ?? ""} onChange={(e) => nav({ pos: e.target.value || null })} className="h-9 rounded-md border border-border bg-card px-2 text-sm">
        <option value="">{t("allPositions")}</option>
        <option value="CS">CS</option>
        <option value="B1">CS · B1</option>
        <option value="B2">CS · B2</option>
        <option value="MECH">Mech</option>
      </select>
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" className={cn(btn, picked.length && "border-primary text-primary")}>
            {t("typeRating")}: {picked.length ? picked.join(", ") : t("all")} <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="max-h-72 w-48 space-y-1 overflow-y-auto p-2">
          {types.map((c) => (
            <label key={c} className="flex items-center gap-2 rounded px-1 py-0.5 text-sm hover:bg-muted">
              <input type="checkbox" checked={picked.includes(c)} onChange={() => nav({ types: (picked.includes(c) ? picked.filter((x) => x !== c) : [...picked, c]).join(",") || null })} />
              {c}
            </label>
          ))}
        </PopoverContent>
      </Popover>
      <label className="flex h-9 items-center gap-2 text-sm">
        <input type="checkbox" checked={!!f.workingOnDate} onChange={(e) => nav({ onDuty: e.target.checked ? dutyDate : null })} />
        {t("onDuty", { date: dayMonth(f.workingOnDate ?? dutyDate) })}
      </label>
      {onMulti && (
        <button type="button" aria-pressed={multi} onClick={onMulti} className={cn(btn, multi && "border-primary bg-primary text-primary-foreground hover:bg-primary/90")}>{t("multi")}</button>
      )}
      {onImport && <button type="button" onClick={onImport} className={btn}>{t("import")}</button>}
      <SavedViews state={state} nav={nav} />
      <label className="ml-auto flex h-9 items-center gap-2 rounded-md border border-border px-2">
        <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} aria-label={t("search")} className="h-full w-40 bg-transparent text-sm outline-none" />
      </label>
    </div>
  );
}

function SavedViews({ state, nav }: { state: ScheduleState; nav: (patch: Record<string, string | null>) => void }) {
  const t = useTranslations("RosterPlatform.schedule.toolbar");
  const { stationCode } = useRosterContext();
  const showError = useScheduleError();
  const { data: views = [], isSuccess } = useScheduleViews();
  const [name, setName] = useState("");
  const [isDefault, setDefault] = useState(false);
  const save = useScheduleWrite(createScheduleView);
  const update = useScheduleWrite((v: ScheduleSavedView) => updateScheduleView(v.viewId, v));
  const remove = useScheduleWrite(deleteScheduleView);

  const apply = (v: ScheduleSavedView) => nav({ station: v.state.stationCode, view: v.state.range === "WEEK" ? null : v.state.range.toLowerCase(), ...filterParams(v.state.groupBy, v.state.filters) });
  // The default view opens only on a plain link, once
  const applied = useRef(false);
  useEffect(() => {
    if (!isSuccess || applied.current) return;
    applied.current = true;
    const view = views.find((v) => v.isDefault);
    if (view && !window.location.search) apply(view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuccess]);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={btn}>{t("views")} <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /></button>
      </PopoverTrigger>
      <PopoverContent align="start" className="space-y-3 p-3">
        {views.map((v) => (
          <div key={v.viewId} className="flex items-center gap-1 text-sm">
            <button type="button" onClick={() => apply(v)} className="min-w-0 flex-1 truncate rounded px-1 py-1 text-left hover:bg-muted">{v.name}{v.isDefault && <span className="text-xs text-muted-foreground"> · {t("default")}</span>}</button>
            {!v.isDefault && <button type="button" className="text-xs text-primary hover:underline" onClick={() => update.mutate({ ...v, isDefault: true }, { onError: showError })}>{t("makeDefault")}</button>}
            <button type="button" aria-label={t("deleteView", { name: v.name })} onClick={() => remove.mutate(v.viewId, { onError: showError })} className="rounded p-1 text-muted-foreground hover:text-red-700"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        ))}
        {!views.length && <p className="text-xs text-muted-foreground">{t("noViews")}</p>}
        <form
          className="space-y-2 border-t border-border pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            const { workingOnDate: _d, ...filters } = state.filters;
            save.mutate(
              { screen: "ROSTER_GRID", name: name.trim(), isDefault, state: { stationCode: stationCode ?? "", groupBy: state.groupBy, filters, range: state.view.toUpperCase() as "WEEK" | "MONTH" | "SUMMARY" } },
              { onSuccess: () => { setName(""); toast.success(t("viewSaved")); }, onError: showError },
            );
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("viewName")} aria-label={t("viewName")} maxLength={60} className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm" />
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={isDefault} onChange={(e) => setDefault(e.target.checked)} />{t("setDefault")}</label>
          <Button type="submit" size="sm" disabled={!name.trim() || save.isPending}>{t("saveView")}</Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
