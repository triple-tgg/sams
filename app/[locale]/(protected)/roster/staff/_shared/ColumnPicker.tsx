"use client";

/** Choose the columns of a table and keep the choice as "my default" (prototypes 14a, 17B). */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Columns3, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RosterApiError } from "@/lib/api/roster-platform/common/client";
import * as api from "@/lib/api/roster-platform/staff/api";
import { useStaff, useStaffWrite } from "@/lib/api/roster-platform/staff/hooks";
import type * as T from "@/lib/api/roster-platform/staff/types";
import { useLabel, useStaffError } from "./common";

/** The saved set, and the choice on screen (kept until the page closes or it is saved) */
export function useColumns(key: T.ScreenKey) {
  const q = useStaff(["column-set", key], () => api.getColumnSet(key));
  const [draft, setDraft] = useState<string[] | null>(null);
  return { q, set: q.data, selected: draft ?? q.data?.selected ?? [], draft, setDraft };
}

export function ColumnPicker({ screen, cols }: { screen: T.ScreenKey; cols: ReturnType<typeof useColumns> }) {
  const t = useTranslations("RosterPlatform.staff.columns");
  const name = useLabel("column");
  const source = useLabel("source");
  const onError = useStaffError();
  const save = useStaffWrite((v: { selected: string[]; rowVersion: number }) => api.saveColumnSet(screen, v.selected, v.rowVersion));
  const reset = useStaffWrite(() => api.resetColumnSet(screen));
  const { set, selected, draft, setDraft } = cols;
  if (!set) return null;
  const toggle = (key: string, on: boolean) => setDraft(set.available.filter((c) => (c.key === key ? on : selected.includes(c.key))).map((c) => c.key));
  return (
    <Popover>
      <PopoverTrigger asChild><Button type="button" size="md" variant="outline"><Columns3 className="mr-1 h-4 w-4" aria-hidden="true" />{t("title")}</Button></PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-3 p-3">
        <ul className="max-h-72 space-y-1 overflow-y-auto text-sm">
          {set.available.map((c) => (
            <li key={c.key}>
              <label className="flex items-center gap-2" title={c.permitted ? undefined : t("locked")}>
                <input type="checkbox" className="accent-primary" checked={selected.includes(c.key)} disabled={!c.permitted || (selected.length === 1 && selected[0] === c.key)} onChange={(e) => toggle(c.key, e.target.checked)} />
                <span className={c.permitted ? "flex-1" : "flex-1 text-muted-foreground"}>{c.key.startsWith("fam:") ? c.key.slice(4) : name(c.key)}</span>
                {c.restricted && <Lock className="h-3 w-3 text-muted-foreground" aria-label={t("restricted")} />}
                <span className="text-xs text-muted-foreground">{source(c.source)}</span>
              </label>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <Button type="button" size="sm" disabled={!draft || save.isPending} onClick={() => save.mutate({ selected, rowVersion: set.rowVersion }, {
            onSuccess: () => { setDraft(null); toast.success(t("saved")); },
            onError: (e) => { if (e instanceof RosterApiError && e.errorCode === "VERSION_CONFLICT") { setDraft(null); void cols.q.refetch(); toast.error(t("conflict")); } else onError(e); },
          })}>{t("save")}</Button>
          <Button type="button" size="sm" variant="outline" disabled={(set.isDefault && !draft) || reset.isPending} onClick={() => (set.isDefault ? setDraft(null) : reset.mutate(undefined, { onSuccess: () => setDraft(null), onError }))}>{t("reset")}</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
