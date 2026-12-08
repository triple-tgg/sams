"use client";

/** Ctrl K / ⌘K search across people, IDs, licences, flights and registrations (api-spec/00 §8). */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useRosterSearch } from "@/lib/api/roster-platform/lookups/hooks";
import type { SearchHitKind } from "@/lib/api/roster-platform/lookups/api";

const KIND_ORDER: SearchHitKind[] = ["STAFF", "LICENSE", "FLIGHT", "REGISTRATION"];

export function GlobalSearch() {
  const t = useTranslations("RosterPlatform");
  const router = useRouter();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const { data: hits = [], isFetching } = useRosterSearch(debounced);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(id);
  }, [q]);

  const go = (href: string) => {
    setOpen(false);
    router.push(`/${locale}${href}`);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm text-muted-foreground hover:bg-muted"
        aria-label={t("search.open")}
      >
        <Search className="h-4 w-4" aria-hidden="true" />
        <span className="hidden md:inline">{t("search.placeholder")}</span>
        <kbd className="hidden rounded border border-border bg-muted px-1.5 font-mono text-[10px] md:inline">Ctrl K</kbd>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="overflow-hidden p-0">
          <DialogTitle className="sr-only">{t("search.open")}</DialogTitle>
          <DialogDescription className="sr-only">{t("search.hint")}</DialogDescription>
          {/* The server filters (it also matches subtitles), so cmdk must not filter again */}
          <Command shouldFilter={false}>
            <CommandInput placeholder={t("search.placeholder")} value={q} onValueChange={setQ} />
            <CommandList>
              {debounced.trim().length < 2 ? (
                <CommandEmpty>{t("search.hint")}</CommandEmpty>
              ) : hits.length === 0 ? (
                <CommandEmpty>{isFetching ? t("loading") : t("search.noResults")}</CommandEmpty>
              ) : (
                KIND_ORDER.filter((k) => hits.some((h) => h.kind === k)).map((kind) => (
                  <CommandGroup key={kind} heading={t(`search.kind.${kind}`)}>
                    {hits
                      .filter((h) => h.kind === kind)
                      .map((h) => (
                        <CommandItem key={`${h.kind}-${h.id}`} value={`${h.kind}-${h.id}-${h.title}`} onSelect={() => go(h.href)}>
                          <div className="flex flex-col">
                            <span className="font-medium">{h.title}</span>
                            {h.subtitle && <span className="text-xs text-muted-foreground">{h.subtitle}</span>}
                          </div>
                        </CommandItem>
                      ))}
                  </CommandGroup>
                ))
              )}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
