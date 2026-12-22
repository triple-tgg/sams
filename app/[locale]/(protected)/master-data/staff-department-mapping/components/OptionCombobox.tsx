"use client";

import { useState } from "react";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type IdOption = {
  id: number;
  label: string;
  /** Extra words the search matches but the list does not show, e.g. a code. */
  searchText?: string;
};

type Props = {
  id?: string;
  value: number | null;
  options: IdOption[];
  /** Shown when the value is not in the options, e.g. a deleted master row */
  fallbackLabel?: string;
  placeholder: string;
  disabled?: boolean;
  isLoading?: boolean;
  className?: string;
  /** Match the search as one piece of text (e.g. a code like "POS-061") instead of fuzzy letters. */
  substringSearch?: boolean;
  onChange: (value: number | null) => void;
};

const substringFilter = (value: string, search: string) =>
  value.toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0;

/** Searchable, clearable single select for master rows keyed by a numeric id. */
const OptionCombobox = ({
  id,
  value,
  options,
  fallbackLabel,
  placeholder,
  disabled = false,
  isLoading = false,
  className,
  substringSearch = false,
  onChange,
}: Props) => {
  const [open, setOpen] = useState(false);
  const label =
    value === null ? "" : options.find((o) => o.id === value)?.label || fallbackLabel || `ID ${value}`;

  return (
    <div className={cn("relative", className)}>
      {/* modal: lets the list scroll when the select sits inside a dialog */}
      <Popover open={open} onOpenChange={setOpen} modal>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            color="secondary"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className={cn(
              "h-9 w-full justify-between border-default-200 bg-background px-3 text-xs font-normal text-default-500 hover:border-default-200 hover:bg-background hover:text-default-500 md:px-3",
              value !== null && !disabled && "pr-14"
            )}
          >
            <span className={"truncate"} title={label || undefined}>
              {label || (isLoading ? "Loading..." : placeholder)}
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-[260px] p-0">
          <Command filter={substringSearch ? substringFilter : undefined}>
            <CommandInput placeholder="Search..." />
            <CommandList className="max-h-[240px]">
              <CommandEmpty>{isLoading ? "Loading..." : "No results found"}</CommandEmpty>
              <CommandGroup>
                {options.map((o) => (
                  <CommandItem
                    key={o.id}
                    value={`${o.label} ${o.searchText ?? ""} #${o.id}`}
                    onSelect={() => {
                      if (o.id !== value) onChange(o.id);
                      setOpen(false);
                    }}
                  >
                    <Check className={cn("mr-2 h-4 w-4 shrink-0", o.id === value ? "opacity-100" : "opacity-0")} />
                    <span className="normal-case">{o.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {value !== null && !disabled && (
        <button
          type="button"
          aria-label="Clear selection"
          onClick={() => onChange(null)}
          className="absolute right-9 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};

export default OptionCombobox;
