"use client";

import React, { Fragment, useState } from "react";
import clsx from "clsx";
import { Button } from "@/components/ui/button";
import type { PreInvoiceContractPricing, PreInvoicePricingLog } from "@/lib/api/contract/invoiceApi";
import {
    buildPricingComparison,
    countChangedRates,
    countHiddenChangedRates,
    formatAuditStamp,
    formatAuditValue,
    getVisibleLogIndexes,
} from "@/lib/utils/preInvoiceAudit";

interface PreInvoicePricingTabProps {
    contractPricing: PreInvoiceContractPricing | null;
    pricingLogs: PreInvoicePricingLog[] | null;
    currency?: string | null;
}

const ALL_CATEGORIES = "All Categories";
const LATEST_LOG_COUNT = 5;

// Rate and Contract Pricing stay in view while the logs scroll sideways (Contract Pricing only where there is room).
// The contract offset (left-56) matches the width of the Rate column.
const RATE_COLUMN = "sticky left-0 w-56 min-w-56";
const CONTRACT_COLUMN = "min-w-36 border-r md:sticky md:left-56";

interface CategoryButtonProps {
    label: string;
    rateCount: number;
    changedCount: number;
    isActive: boolean;
    onClick: () => void;
}

const CategoryButton = ({ label, rateCount, changedCount, isActive, onClick }: CategoryButtonProps) => (
    <button
        type="button"
        aria-pressed={isActive}
        onClick={onClick}
        className={clsx(
            "flex shrink-0 items-center justify-between gap-3 whitespace-nowrap rounded-md border px-3 py-2 text-left text-xs transition-colors lg:whitespace-normal",
            isActive
                ? "border-primary bg-primary/10 font-semibold text-primary"
                : "border-transparent text-slate-700 hover:bg-slate-100"
        )}
    >
        <span>{label}</span>
        <span className="flex items-center gap-1">
            {changedCount > 0 && (
                <span
                    title={`${changedCount} rate(s) differ from the contract pricing`}
                    className="rounded-full bg-amber-100 px-1.5 text-[10px] font-semibold leading-4 text-amber-900"
                >
                    {changedCount}
                </span>
            )}
            <span className="min-w-6 rounded-full bg-slate-200 px-1.5 text-center text-[10px] leading-4 text-slate-700">
                {rateCount}
            </span>
        </span>
    </button>
);

/** Contract pricing beside each pre-invoice pricing log, filtered by price category. */
export function PreInvoicePricingTab({ contractPricing, pricingLogs, currency }: PreInvoicePricingTabProps) {
    const { logs, groups } = buildPricingComparison(contractPricing, pricingLogs);
    const [category, setCategory] = useState(ALL_CATEGORIES);
    const [showAllLogs, setShowAllLogs] = useState(false);

    if (groups.length === 0) {
        return <p className="rounded-md border py-8 text-center text-xs text-muted-foreground">No pricing data</p>;
    }

    const selected = groups.find((group) => group.title === category);
    const visibleGroups = selected ? [selected] : groups;
    const logIndexes = getVisibleLogIndexes(logs.length, showAllLogs ? null : LATEST_LOG_COUNT);
    const hiddenChangedCount = countHiddenChangedRates(visibleGroups, logIndexes);

    return (
        <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
            <nav aria-label="Price categories" className="flex shrink-0 gap-1 overflow-x-auto lg:w-64 lg:flex-col lg:overflow-y-auto lg:border-r lg:pr-3">
                <CategoryButton
                    label={ALL_CATEGORIES}
                    rateCount={groups.reduce((total, group) => total + group.rows.length, 0)}
                    changedCount={groups.reduce((total, group) => total + countChangedRates(group), 0)}
                    isActive={!selected}
                    onClick={() => setCategory(ALL_CATEGORIES)}
                />
                {groups.map((group) => (
                    <CategoryButton
                        key={group.title}
                        label={group.title}
                        rateCount={group.rows.length}
                        changedCount={countChangedRates(group)}
                        isActive={selected?.title === group.title}
                        onClick={() => setCategory(group.title)}
                    />
                ))}
            </nav>

            <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-muted-foreground">
                        {currency ? `Amounts in ${currency}. ` : ""}
                        <span className="rounded bg-amber-100 px-1 text-amber-900">Highlighted</span> values differ from the
                        contract pricing. Rates with no value are hidden.
                        {logs.length === 0 ? " There are no pricing logs." : " Logs are shown newest first."}
                    </p>
                    {logs.length > LATEST_LOG_COUNT && (
                        <div role="group" aria-label="Logs to show" className="flex gap-1">
                            {[
                                { label: `Latest ${LATEST_LOG_COUNT}`, value: false },
                                { label: `All (${logs.length})`, value: true },
                            ].map(({ label, value }) => (
                                <Button
                                    key={label}
                                    type="button"
                                    size="sm"
                                    variant={showAllLogs === value ? undefined : "outline"}
                                    aria-pressed={showAllLogs === value}
                                    className="h-7 text-xs"
                                    onClick={() => setShowAllLogs(value)}
                                >
                                    {label}
                                </Button>
                            ))}
                        </div>
                    )}
                </div>
                {hiddenChangedCount > 0 && (
                    <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
                        {hiddenChangedCount} rate(s) differ from the contract pricing only in older logs.{" "}
                        <button type="button" className="font-semibold underline" onClick={() => setShowAllLogs(true)}>
                            Show all logs
                        </button>
                    </p>
                )}
                {/* Keyed by category so a new selection starts at the top */}
                <div key={selected?.title ?? ALL_CATEGORIES} className="min-h-0 flex-1 overflow-auto">
                    <div className="rounded-md border">
                        <table className="w-full border-separate border-spacing-0 text-xs">
                            <thead className="text-slate-700">
                                <tr>
                                    <th className={clsx(RATE_COLUMN, "top-0 z-20 border-b bg-slate-100 px-3 py-2 text-left font-semibold")}>
                                        Rate
                                    </th>
                                    <th className={clsx(CONTRACT_COLUMN, "sticky top-0 z-20 whitespace-nowrap border-b bg-slate-100 px-3 py-2 text-right font-semibold")}>
                                        Contract Pricing
                                        <span className="block text-[10px] font-normal text-muted-foreground">
                                            {contractPricing ? `#${contractPricing.id}` : "-"}
                                        </span>
                                    </th>
                                    {logIndexes.map((index) => (
                                        <th
                                            key={logs[index].id}
                                            className="sticky top-0 z-10 min-w-36 whitespace-nowrap border-b bg-slate-100 px-3 py-2 text-right font-semibold"
                                        >
                                            Log {index + 1}
                                            <span className="block text-[10px] font-normal text-muted-foreground">
                                                {formatAuditStamp(logs[index].createdDate, logs[index].createdBy) || "-"}
                                            </span>
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {visibleGroups.map((group) => (
                                    <Fragment key={group.title}>
                                        <tr>
                                            <th colSpan={logIndexes.length + 2} className="border-b bg-slate-50 px-3 py-2 text-left font-semibold text-primary">
                                                {/* Stays in view when the logs are scrolled sideways */}
                                                <span className="sticky left-3">{group.title}</span>
                                            </th>
                                        </tr>
                                        {group.rows.map((row) => (
                                            <tr key={row.key} className="group">
                                                <td className={clsx(RATE_COLUMN, "border-b bg-card px-3 py-2 text-slate-700 group-hover:bg-slate-50")}>
                                                    {row.label}
                                                </td>
                                                <td className={clsx(CONTRACT_COLUMN, "border-b bg-slate-50 px-3 py-2 text-right font-semibold tabular-nums text-slate-900")}>
                                                    {formatAuditValue(row.contract)}
                                                </td>
                                                {logIndexes.map((index) => {
                                                    const cell = row.logs[index];
                                                    return (
                                                        <td
                                                            key={logs[index].id}
                                                            className={clsx(
                                                                "border-b px-3 py-2 text-right tabular-nums",
                                                                cell.changed
                                                                    ? "bg-amber-100 font-semibold text-amber-900"
                                                                    : "group-hover:bg-slate-50"
                                                            )}
                                                        >
                                                            {formatAuditValue(cell.value)}
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        ))}
                                    </Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}
