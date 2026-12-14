"use client";

/**
 * Multi-select dropdown with search, counts and "short" counts (prototype 6a, airline filter).
 * Used for airlines and aircraft types. Ticks are a draft until "Apply"; the Apply button shows
 * how many flights the draft matches (POST /roster/flights/facets, debounced).
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useFlightFacets, useSaveSavedView } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { FlightFilter } from "@/lib/api/roster-platform/flight-roster/types";

export interface FacetItem {
  code: string;
  name?: string;
  flights: number;
  shortFlights: number;
  isMine?: boolean;
  /** Group header (e.g. aircraft family) */
  group?: string;
  /** Leading marker (colour dot / swatch) */
  marker?: ReactNode;
}

type Tab = "ALL" | "SHORT" | "MINE";

export function FacetDropdown({
  label,
  allLabel,
  items,
  selected,
  filter,
  filterKey,
  onApply,
  searchPlaceholder,
  columnLabel,
  saveScope = "FLIGHT_ROSTER",
}: {
  label: string;
  /** Trigger text when nothing is selected, e.g. "All 12" */
  allLabel: string;
  items: FacetItem[];
  selected: string[];
  /** Current filter, used to count the draft */
  filter: FlightFilter;
  /** The filter field this dropdown sets */
  filterKey: "airlineCodes" | "aircraftTypeCodes";
  onApply: (codes: string[]) => void;
  searchPlaceholder: string;
  columnLabel: string;
  saveScope?: "FLIGHT_ROSTER" | "PEOPLE" | "STATIONS";
}) {
  const t = useTranslations("RosterPlatform.flights.filter");
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>(selected);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<Tab>("ALL");
  const [countFilter, setCountFilter] = useState<FlightFilter | null>(null);
  const [viewName, setViewName] = useState<string | null>(null);
  const saveView = useSaveSavedView();

  useEffect(() => {
    if (open) {
      setDraft(selected);
      setQ("");
      setTab("ALL");
      setViewName(null);
    }
    // Reset the draft only when the popover opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Count the draft after a short pause (spec screens/01 §3: debounce 300 ms)
  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => setCountFilter({ ...filter, [filterKey]: draft }), 300);
    return () => clearTimeout(id);
  }, [open, draft, filter, filterKey]);
  const facets = useFlightFacets(countFilter ?? filter, { enabled: open && !!countFilter });

  const totalShort = items.filter((i) => i.shortFlights > 0).length;
  const hasMine = items.some((i) => i.isMine);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items
      .filter((i) => (tab === "SHORT" ? i.shortFlights > 0 : tab === "MINE" ? i.isMine : true))
      .filter((i) => !needle || i.code.toLowerCase().includes(needle) || i.name?.toLowerCase().includes(needle))
      .sort((a, b) => (a.group ?? "").localeCompare(b.group ?? "") || b.flights - a.flights);
  }, [items, q, tab]);

  const toggle = (code: string) => setDraft((d) => (d.includes(code) ? d.filter((c) => c !== code) : [...d, code]));
  const summary = selected.length ? t("selected", { count: selected.length }) : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-md border bg-card px-3 text-sm hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary/20",
            selected.length ? "border-primary text-primary" : "border-border",
          )}
          aria-haspopup="dialog"
        >
          <span className="text-muted-foreground">{label}</span>
          <span className="font-semibold">{summary ?? allLabel}</span>
          {totalShort > 0 && !summary && <span className="text-xs font-semibold text-orange-700">· {t("shortSuffix", { count: totalShort })}</span>}
          <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={8} className="flex max-h-[var(--radix-popover-content-available-height)] w-[calc(100vw-2rem)] max-w-[360px] flex-col p-0">
        <div className="space-y-2 border-b border-border p-3">
          <label className="flex h-9 items-center gap-2 rounded-md border border-border px-2 focus-within:ring-2 focus-within:ring-primary/20">
            <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-full w-full bg-transparent text-sm outline-none"
            />
          </label>
          <div className="flex flex-wrap gap-1.5" role="tablist">
            {(["ALL", "SHORT", ...(hasMine ? ["MINE"] : [])] as Tab[]).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs font-medium",
                  tab === k ? (k === "SHORT" ? "border-red-300 bg-red-50 text-red-700" : "border-primary bg-primary/10 text-primary") : "border-border text-muted-foreground",
                )}
              >
                {k === "ALL" ? t("tabAll") : k === "SHORT" ? t("tabShort", { count: totalShort }) : t("tabMine")}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between px-3 pt-2 text-[11px] font-medium text-muted-foreground">
          <span>{columnLabel}</span>
          <span className="flex gap-6">
            <span>{t("colFlights")}</span>
            <span className="w-8 text-right">{t("colShort")}</span>
          </span>
        </div>
        <ul className="max-h-72 min-h-0 flex-1 overflow-y-auto px-1 py-1">
          {shown.length === 0 && <li className="px-3 py-6 text-center text-xs text-muted-foreground">{t("noMatch")}</li>}
          {shown.map((i, idx) => (
            <li key={i.code}>
              {i.group && i.group !== shown[idx - 1]?.group && (
                <p className="px-2 pb-0.5 pt-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{i.group}</p>
              )}
              <label className={cn("flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted", draft.includes(i.code) && "bg-primary/5")}>
                <input type="checkbox" checked={draft.includes(i.code)} onChange={() => toggle(i.code)} className="h-4 w-4 accent-primary" />
                {i.marker}
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-semibold">{i.code}</span>
                  {i.name && <span className="ml-1.5 text-xs text-muted-foreground">{i.name}</span>}
                </span>
                <span className="w-10 text-right tabular-nums">{i.flights}</span>
                <span className={cn("w-8 text-right font-semibold tabular-nums", i.shortFlights ? "text-red-600" : "text-muted-foreground")}>
                  {i.shortFlights || "—"}
                </span>
              </label>
            </li>
          ))}
        </ul>
        {draft.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 border-t border-border px-3 py-2">
            <span className="mr-1 text-xs text-muted-foreground">{t("selectedList")}</span>
            {draft.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => toggle(c)}
                className="inline-flex items-center gap-0.5 rounded bg-primary/10 px-1.5 py-0.5 text-xs font-semibold text-primary"
                aria-label={t("remove", { name: c })}
              >
                {c}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-border p-3">
          <Button type="button" size="md" variant="outline" color="secondary" onClick={() => setDraft([])}>
            {t("clear")}
          </Button>
          {viewName === null ? (
            <Button type="button" size="md" variant="outline" color="secondary" disabled={draft.length === 0} onClick={() => setViewName(draft.join(", "))}>
              {t("saveView")}
            </Button>
          ) : (
            <form
              className="flex items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                if (!viewName.trim()) return;
                saveView.mutate(
                  { scope: saveScope, name: viewName.trim(), filter: { [filterKey]: draft }, isDefault: false, searchAlias: null },
                  { onSuccess: () => setViewName(null) },
                );
              }}
            >
              <input
                autoFocus
                value={viewName}
                onChange={(e) => setViewName(e.target.value)}
                aria-label={t("saveViewName")}
                placeholder={t("saveViewName")}
                className="h-9 w-32 rounded-md border border-border bg-card px-2 text-sm"
              />
              <Button type="submit" size="md" variant="outline" color="secondary" disabled={saveView.isPending || !viewName.trim()}>
                {t("saveView")}
              </Button>
            </form>
          )}
          <Button
            type="button"
            size="md"
            className="ml-auto"
            onClick={() => {
              onApply(draft);
              setOpen(false);
            }}
          >
            {t("apply", { count: facets.data?.matchingFlights ?? "…" })}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
