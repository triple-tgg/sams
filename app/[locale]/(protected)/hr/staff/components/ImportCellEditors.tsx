'use client';

import { useRef, useState } from 'react';
import { CalendarDays, Check, ChevronsUpDown } from 'lucide-react';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { isAcceptedDateText, maskTypedDate, parseTypedDate, typedDateToIso } from '@/lib/utils/typedDate';

const borderClass = (invalid: boolean) =>
    invalid
        ? 'border-red-400 dark:border-red-500 focus:ring-red-400/40 text-red-600 dark:text-red-400'
        : 'border-blue-400 dark:border-blue-600 focus:ring-blue-400/40';

export interface SearchSelectOption {
    value: string;
    label: string;
}

interface SearchSelectCellProps {
    label: string;
    value: string;
    options: SearchSelectOption[];
    onChange: (value: string) => void;
    placeholder: string;
    /** The current value is not one of the options, or is missing where one is required. */
    invalid?: boolean;
    /** Offers a first choice that empties the cell. */
    clearLabel?: string;
}

/** A dropdown with a search box, for picking a master value in an import row. */
export function SearchSelectCell({ label, value, options, onChange, placeholder, invalid = false, clearLabel }: SearchSelectCellProps) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');

    const current = value ? options.find((o) => o.value === value) : undefined;
    const text = current?.label ?? (value ? `${value} (Invalid - please select)` : placeholder);
    const wanted = search.trim().toLowerCase();
    const shown = wanted ? options.filter((o) => o.label.toLowerCase().includes(wanted)) : options;

    const pick = (next: string) => {
        onChange(next);
        setOpen(false);
    };

    return (
        // modal: without it the import dialog's scroll lock also blocks the wheel inside this list
        <Popover
            modal
            open={open}
            onOpenChange={(next) => {
                setOpen(next);
                setSearch('');
            }}
        >
            <PopoverTrigger asChild>
                <button
                    type="button"
                    role="combobox"
                    aria-label={label}
                    aria-expanded={open}
                    title={text}
                    className={cn(
                        'flex h-8 w-full max-w-[280px] cursor-pointer items-center justify-between gap-1.5 rounded-md border bg-background px-2 py-1 text-left text-xs font-normal transition-all focus:outline-none focus:ring-2',
                        borderClass(invalid)
                    )}
                >
                    <span className={cn('truncate', !value && !invalid && 'text-muted-foreground')}>{text}</span>
                    <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
                </button>
            </PopoverTrigger>
            <PopoverContent className="z-[9999] w-[300px] p-0" align="start">
                <Command shouldFilter={false}>
                    <CommandInput
                        value={search}
                        onValueChange={setSearch}
                        placeholder={`Search ${label}...`}
                        className="h-9 text-xs"
                    />
                    <CommandList className="max-h-[260px] overflow-y-auto">
                        <CommandEmpty className="py-3 text-center text-xs text-muted-foreground">No {label} found.</CommandEmpty>
                        <CommandGroup>
                            {clearLabel && !wanted && (
                                <CommandItem
                                    value="clear"
                                    onSelect={() => pick('')}
                                    className="cursor-pointer gap-2 px-2 py-1.5 text-xs italic text-muted-foreground"
                                >
                                    <Check className={cn('h-3.5 w-3.5 shrink-0', value && 'opacity-0')} />
                                    {clearLabel}
                                </CommandItem>
                            )}
                            {shown.map((option, i) => (
                                <CommandItem
                                    key={`${option.value}-${i}`}
                                    value={`option-${i}`}
                                    onSelect={() => pick(option.value)}
                                    className="cursor-pointer gap-2 px-2 py-1.5 text-xs"
                                >
                                    <Check className={cn('h-3.5 w-3.5 shrink-0', option !== current && 'opacity-0')} />
                                    <span className={cn(option === current && 'font-semibold')}>{option.label}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
}

interface DateCellProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    onEnter: () => void;
    onEscape: () => void;
}

/**
 * A DD/MM/YYYY date: typed, or picked from the browser's calendar.
 * Not a plain date input, because that shows the date in the browser's own order (often MM/DD/YYYY).
 */
export function DateCell({ label, value, onChange, onEnter, onEscape }: DateCellProps) {
    const pickerRef = useRef<HTMLInputElement>(null);
    const invalid = !isAcceptedDateText(value);

    return (
        <div className="relative min-w-[130px] flex-1">
            <input
                type="text"
                inputMode="numeric"
                aria-label={label}
                aria-invalid={invalid}
                title={invalid ? 'Enter a valid date as DD/MM/YYYY' : undefined}
                value={value}
                onChange={(e) => {
                    const { value: text, selectionStart } = e.target;
                    // Editing in the middle is left as typed, otherwise the caret would jump to the end
                    onChange(selectionStart === text.length ? maskTypedDate(text) : text);
                }}
                onBlur={() => {
                    const parsed = parseTypedDate(value);
                    if (parsed && parsed !== value) onChange(parsed);
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') onEnter();
                    if (e.key === 'Escape') onEscape();
                }}
                placeholder="DD/MM/YYYY"
                className={cn(
                    'h-8 w-full rounded-md border bg-background py-1 pl-2.5 pr-8 text-xs font-normal tabular-nums transition-all focus:outline-none focus:ring-2',
                    borderClass(invalid)
                )}
            />
            {/* Holds the calendar only; the button opens it */}
            <input
                ref={pickerRef}
                type="date"
                tabIndex={-1}
                aria-hidden="true"
                value={typedDateToIso(value)}
                onChange={(e) => onChange(parseTypedDate(e.target.value) ?? '')}
                className="pointer-events-none absolute bottom-0 right-0 h-8 w-8 opacity-0"
            />
            <button
                type="button"
                aria-label={`Open calendar for ${label}`}
                onClick={() => pickerRef.current?.showPicker()}
                className="absolute right-1 top-1 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800"
            >
                <CalendarDays className="h-3.5 w-3.5" />
            </button>
        </div>
    );
}
