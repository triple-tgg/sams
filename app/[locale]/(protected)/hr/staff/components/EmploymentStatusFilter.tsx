'use client'

import { Check, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export interface EmploymentStatusOption {
    id: number
    label: string
}

const sameIds = (a: number[], b: number[]) => a.length === b.length && a.every((id) => b.includes(id))

/** Trigger and chip text for the chosen statuses. "Current staff" = every status flagged active (the default). */
export function employmentStatusFilterLabel(
    ids: number[],
    options: EmploymentStatusOption[],
    currentStaffIds: number[]
): string {
    if (ids.length === 0 || (options.length > 0 && ids.length === options.length)) return 'All Status'
    if (currentStaffIds.length > 0 && sameIds(ids, currentStaffIds)) return 'Current staff'
    if (ids.length === 1) return options.find((o) => o.id === ids[0])?.label ?? `Status ${ids[0]}`
    return `${ids.length} statuses`
}

interface EmploymentStatusFilterProps {
    id?: string
    /** Chosen Employment Status ids; [] = every status. */
    value: number[]
    onChange: (ids: number[]) => void
    options: EmploymentStatusOption[]
    /** Statuses flagged active in the Employment Status master (Resign and Blacklist are not). */
    currentStaffIds: number[]
    isLoading?: boolean
    className?: string
    contentClassName?: string
}

/** Multi-select of Employment Status for the staff list, with "Current staff" and "All Status" shortcuts. */
export function EmploymentStatusFilter({
    id,
    value,
    onChange,
    options,
    currentStaffIds,
    isLoading,
    className,
    contentClassName,
}: EmploymentStatusFilterProps) {
    const toggle = (statusId: number, checked: boolean) =>
        onChange(checked ? [...value.filter((v) => v !== statusId), statusId] : value.filter((v) => v !== statusId))

    const isAll = value.length === 0
    const isCurrentStaff = sameIds(value, currentStaffIds)
    const inactiveNames = options
        .filter((o) => !currentStaffIds.includes(o.id))
        .map((o) => o.label)
        .join(', ')

    const shortcut = (label: string, active: boolean, ids: number[]) => (
        <div
            role="menuitemcheckbox"
            aria-checked={active}
            tabIndex={0}
            className="flex cursor-pointer items-center space-x-2 rounded p-2 hover:bg-muted"
            onClick={() => onChange(ids)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onChange(ids))}
        >
            <Checkbox checked={active} tabIndex={-1} aria-hidden className="pointer-events-none" />
            <span className="flex-1 text-sm font-medium">{label}</span>
            {active && <Check className="h-4 w-4 text-primary" />}
        </div>
    )

    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button
                    id={id}
                    variant="outline"
                    role="combobox"
                    disabled={isLoading}
                    className={cn(
                        'h-9 justify-between bg-white px-3 text-left text-xs font-normal text-slate-700 hover:bg-transparent hover:text-slate-700 data-[state=open]:bg-white data-[state=open]:text-slate-700',
                        className
                    )}
                >
                    <span className="truncate">
                        {isLoading ? 'Loading...' : employmentStatusFilterLabel(value, options, currentStaffIds)}
                    </span>
                    <ChevronDown className="ml-1 h-4 w-4 shrink-0 opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className={cn('w-[240px] p-2', contentClassName)} align="end">
                <div className="mb-1 space-y-0.5 border-b pb-1">
                    {shortcut('Current staff', isCurrentStaff, currentStaffIds)}
                    {shortcut('All Status', isAll, [])}
                </div>
                <div className="max-h-[320px] space-y-0.5 overflow-y-auto">
                    {options.map((status) => {
                        const checked = value.includes(status.id)
                        return (
                            <div
                                key={status.id}
                                role="menuitemcheckbox"
                                aria-checked={checked}
                                tabIndex={0}
                                className="flex cursor-pointer items-center space-x-2 rounded p-2 hover:bg-muted"
                                onClick={() => toggle(status.id, !checked)}
                                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggle(status.id, !checked))}
                            >
                                <Checkbox checked={checked} tabIndex={-1} aria-hidden className="pointer-events-none" />
                                <span className="flex-1 text-sm">{status.label}</span>
                            </div>
                        )
                    })}
                </div>
                <p className="mt-1 border-t px-2 pt-2 text-[11px] text-muted-foreground">
                    {inactiveNames
                        ? `Current staff = every status except ${inactiveNames}.`
                        : 'Current staff = every status flagged active.'}
                </p>
            </PopoverContent>
        </Popover>
    )
}
