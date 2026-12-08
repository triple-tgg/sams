"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, Columns3, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { PreInvoiceItem } from "@/lib/api/contract/invoiceApi";
import { formatUtcToLocalDisplay } from "@/lib/utils/flightDatetime";

export const formatValue = (value: number | null) => {
    if (!value) return "-";
    return value.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
};

// ── Columns ──────────────────────────────────────────────
// Total and Action always show; every other column can be hidden from the Columns menu.

/** How the ATA / ATD columns show their value. */
export type DateTimeDisplay = "datetime" | "date" | "time";

const DATE_TIME_DISPLAY_OPTIONS: { value: DateTimeDisplay; label: string }[] = [
    { value: "datetime", label: "Date & time" },
    { value: "date", label: "Date only" },
    { value: "time", label: "Time only" },
];

const isDateTimeDisplay = (value: unknown): value is DateTimeDisplay =>
    DATE_TIME_DISPLAY_OPTIONS.some((o) => o.value === value);

/** UTC datetime → local "DD-MMM-YYYY HH:mm", "DD-MMM-YYYY" or "HH:mm". */
const formatLocalDateTime = (utcDatetime: string | null | undefined, display: DateTimeDisplay) => {
    const full = formatUtcToLocalDisplay(utcDatetime);
    if (!full) return "-";
    const [date, time] = full.split(" ");
    return display === "date" ? date : display === "time" ? time : full;
};

export interface PreInvoiceColumnRenderOptions {
    dateTimeDisplay: DateTimeDisplay;
}

export interface PreInvoiceColumn {
    id: string;
    label: string;
    group: string;
    headClassName: string;
    cellClassName?: string;
    /** Width used when a date-time column shows only the date or only the time. */
    narrowHeadClassName?: string;
    render: (inv: PreInvoiceItem, options: PreInvoiceColumnRenderOptions) => ReactNode;
}

const localDateTime = (id: string, label: string, pick: (inv: PreInvoiceItem) => string | null | undefined): PreInvoiceColumn => ({
    id,
    label,
    group: "Time",
    headClassName: "min-w-[150px]",
    narrowHeadClassName: "min-w-[100px]",
    render: (inv, { dateTimeDisplay }) => formatLocalDateTime(pick(inv), dateTimeDisplay),
});

const money = (id: string, label: string, group: string, width: string, pick: (inv: PreInvoiceItem) => number | null): PreInvoiceColumn => ({
    id,
    label,
    group,
    headClassName: width,
    render: (inv) => formatValue(pick(inv)),
});

export const PRE_INVOICE_COLUMNS: PreInvoiceColumn[] = [
    // Flight Info
    { id: "thfNumber", label: "THF Number", group: "Flight Info", headClassName: "min-w-[120px]", cellClassName: "font-medium", render: (inv) => inv.lineMaintenanceObj?.thfNumber || "-" },
    {
        id: "airline",
        label: "Airline",
        group: "Flight Info",
        headClassName: "min-w-[80px]",
        render: (inv) => (
            <span
                className="px-1.5 py-0.5 rounded text-xs font-medium"
                style={{
                    backgroundColor: inv.airlineObj?.colorBackground || "#e5e7eb",
                    color: inv.airlineObj?.colorForeground || "#374151",
                }}
            >
                {inv.airlineObj?.code || "-"}
            </span>
        ),
    },
    { id: "station", label: "Station", group: "Flight Info", headClassName: "min-w-[80px]", render: (inv) => inv.stationCode },
    { id: "currency", label: "Currency", group: "Flight Info", headClassName: "min-w-[80px]", render: (inv) => inv.currencyType || "-" },
    {
        id: "retentionFee",
        label: "Retention Fee",
        group: "Flight Info",
        headClassName: "min-w-[140px]",
        render: (inv) =>
            inv.retentionFeeObj && inv.retentionFeeObj.length > 0 ? (
                <div className="flex flex-col gap-0.5">
                    {inv.retentionFeeObj.map((rf, rfIdx) => (
                        <div key={rfIdx} className="text-xs">
                            {rf.contractNo ? (
                                <>
                                    <span className="text-muted-foreground">{rf.contractNo}: </span>
                                    <span className="font-medium">{formatValue(rf.retentionFee)}</span>
                                </>
                            ) : (
                                <span className="font-medium">{formatValue(rf.retentionFee)}</span>
                            )}
                        </div>
                    ))}
                </div>
            ) : (
                "-"
            ),
    },
    { id: "flightNo", label: "Flight No.", group: "Flight Info", headClassName: "min-w-[130px]", cellClassName: "font-medium", render: (inv) => inv.flightNo },
    { id: "aircraft", label: "Aircraft", group: "Flight Info", headClassName: "min-w-[100px]", render: (inv) => inv.aircraftCode },
    { id: "acReg", label: "A/C Reg.", group: "Flight Info", headClassName: "min-w-[90px]", render: (inv) => inv.acReg || "-" },
    {
        id: "cert",
        label: "Cert",
        group: "Flight Info",
        headClassName: "min-w-[70px] text-center",
        render: (inv) => (
            <div className="flex items-center justify-center">
                {inv.flagCert ? (
                    <CheckCircle2 className="h-5 w-5 text-success" />
                ) : (
                    <XCircle className="h-5 w-5 text-muted-foreground/40" />
                )}
            </div>
        ),
    },
    // Time
    localDateTime("ata", "ATA(Local)", (inv) => inv.flightObj?.arrivalAtadate),
    localDateTime("atd", "ATD(Local)", (inv) => inv.flightObj?.departureAtddate),
    { id: "trTime", label: "T/R Time", group: "Time", headClassName: "min-w-[70px]", render: (inv) => inv.trTime || "-" },
    // Transit Checks - With Cert
    money("tsChkUnder2hrsCert", "<2hrs Cert", "Transit Checks (Cert)", "min-w-[100px]", (inv) => inv.tsChkUnder2hrsCert),
    money("tsChk2to3hrsCert", "2-3hrs Cert", "Transit Checks (Cert)", "min-w-[100px]", (inv) => inv.tsChk2to3hrsCert),
    money("tsChk3to4hrsCert", "3-4hrs Cert", "Transit Checks (Cert)", "min-w-[100px]", (inv) => inv.tsChk3to4hrsCert),
    money("tsChk4to5hrsCert", "4-5hrs Cert", "Transit Checks (Cert)", "min-w-[100px]", (inv) => inv.tsChk4to5hrsCert),
    money("tsChk5to6hrsCert", "5-6hrs Cert", "Transit Checks (Cert)", "min-w-[100px]", (inv) => inv.tsChk5to6hrsCert),
    money("additionalFee6hrsPlusCert", "6+hrs Cert", "Transit Checks (Cert)", "min-w-[100px]", (inv) => inv.additionalFee6hrsPlusCert),
    // Transit Checks - Without Cert
    money("tsChkUnder2hrsNoCert", "<2hrs NoCert", "Transit Checks (No Cert)", "min-w-[110px]", (inv) => inv.tsChkUnder2hrsNoCert),
    money("tsChk2to3hrsNoCert", "2-3hrs NoCert", "Transit Checks (No Cert)", "min-w-[110px]", (inv) => inv.tsChk2to3hrsNoCert),
    money("tsChk3to4hrsNoCert", "3-4hrs NoCert", "Transit Checks (No Cert)", "min-w-[110px]", (inv) => inv.tsChk3to4hrsNoCert),
    money("tsChk4to5hrsNoCert", "4-5hrs NoCert", "Transit Checks (No Cert)", "min-w-[110px]", (inv) => inv.tsChk4to5hrsNoCert),
    money("tsChk5to6hrsNoCert", "5-6hrs NoCert", "Transit Checks (No Cert)", "min-w-[110px]", (inv) => inv.tsChk5to6hrsNoCert),
    money("additionalFee6hrsPlusNoCert", "6+hrs NoCert", "Transit Checks (No Cert)", "min-w-[110px]", (inv) => inv.additionalFee6hrsPlusNoCert),
    // Other Checks
    { id: "role", label: "Role", group: "Other Checks", headClassName: "min-w-[100px]", render: (inv) => inv.serviceTypeRoleName || "-" },
    money("standbyEngineer", "Standby (Engineer)", "Other Checks", "min-w-[140px]", (inv) => inv.standbyEngineer),
    money("standbyMechanic", "Standby (Mechanic)", "Other Checks", "min-w-[140px]", (inv) => inv.standbyMechanic),
    money("onCallEngineer", "On-Call (Engineer)", "Other Checks", "min-w-[140px]", (inv) => inv.onCallEngineer),
    money("onCallMechanic", "On-Call (Mechanic)", "Other Checks", "min-w-[140px]", (inv) => inv.onCallMechanic),
    money("preFlightCheck", "Pre-Flight", "Other Checks", "min-w-[100px]", (inv) => inv.preFlightCheck),
    money("weeklyCheck", "Weekly", "Other Checks", "min-w-[90px]", (inv) => inv.weeklyCheck),
    money("nightStop", "Night Stop", "Other Checks", "min-w-[90px]", (inv) => inv.nightStop),
    // Labor
    money("additionalLaeMhHr", "Add. LAE", "Labor", "min-w-[100px]", (inv) => inv.additionalLaeMhHr),
    money("additionalMechMhHr", "Add. Mech", "Labor", "min-w-[100px]", (inv) => inv.additionalMechMhHr),
    // Ground
    money("towingPerService", "Towing", "Ground", "min-w-[90px]", (inv) => inv.towingPerService),
    money("marshalling", "Marshalling", "Ground", "min-w-[100px]", (inv) => inv.marshalling),
    // Fluids
    money("engineOilQuad", "Engine Oil", "Fluids", "min-w-[100px]", (inv) => inv.engineOilQuad),
    money("hydraulicFluidQuad", "Hydraulic", "Fluids", "min-w-[110px]", (inv) => inv.hydraulicFluidQuad),
];

/** Shown after the always-visible Total column. */
export const REMARK_COLUMN: PreInvoiceColumn = {
    id: "remark",
    label: "Remark",
    group: "Other",
    headClassName: "min-w-[180px]",
    cellClassName: "text-muted-foreground",
    render: (inv) => inv.remark || "-",
};

const TOGGLEABLE_COLUMNS = [...PRE_INVOICE_COLUMNS, REMARK_COLUMN];
const COLUMN_GROUPS = Array.from(new Set(TOGGLEABLE_COLUMNS.map((c) => c.group)));

// Column choices are a per-viewer convenience, so they live in this browser only.
const HIDDEN_COLUMNS_STORAGE_KEY = "invoice.preInvoice.hiddenColumns";
const DATE_TIME_DISPLAY_STORAGE_KEY = "invoice.preInvoice.dateTimeDisplay";

const readStored = <T,>(key: string, isValid: (value: unknown) => value is T, fallback: T): T => {
    try {
        const raw = window.localStorage.getItem(key);
        const parsed: unknown = raw ? JSON.parse(raw) : fallback;
        return isValid(parsed) ? parsed : fallback;
    } catch {
        return fallback;
    }
};

const writeStored = (key: string, value: unknown) => {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Storage can be blocked (private mode); the choice then lasts for this visit only.
    }
};

const isStringArray = (value: unknown): value is string[] =>
    Array.isArray(value) && value.every((id) => typeof id === "string");

/** A value remembered in this browser. Read after mount so the server render and the first client render match. */
const useStoredState = <T,>(key: string, isValid: (value: unknown) => value is T, fallback: T) => {
    const [value, setValue] = useState<T>(fallback);

    useEffect(() => {
        setValue(readStored(key, isValid, fallback));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);

    const update = (next: T) => {
        setValue(next);
        writeStored(key, next);
    };

    return [value, update] as const;
};

/** Hidden Pre-Invoice columns. The page owns it so the Columns button can sit in the header. */
export const usePreInvoiceHiddenColumns = () =>
    useStoredState<string[]>(HIDDEN_COLUMNS_STORAGE_KEY, isStringArray, []);

/** Date / time format of the ATA and ATD columns. */
export const usePreInvoiceDateTimeDisplay = () =>
    useStoredState<DateTimeDisplay>(DATE_TIME_DISPLAY_STORAGE_KEY, isDateTimeDisplay, "datetime");

interface PreInvoiceColumnsButtonProps {
    hiddenColumns: string[];
    onHiddenColumnsChange: (next: string[]) => void;
    dateTimeDisplay: DateTimeDisplay;
    onDateTimeDisplayChange: (next: DateTimeDisplay) => void;
}

/** Icon button that opens the show / hide columns menu. */
export const PreInvoiceColumnsButton = ({
    hiddenColumns,
    onHiddenColumnsChange,
    dateTimeDisplay,
    onDateTimeDisplayChange,
}: PreInvoiceColumnsButtonProps) => {
    const isVisible = (id: string) => !hiddenColumns.includes(id);
    const hiddenCount = TOGGLEABLE_COLUMNS.filter((c) => !isVisible(c.id)).length;
    const tooltip = hiddenCount > 0 ? `Show / hide columns (${hiddenCount} hidden)` : "Show / hide columns";

    const toggleColumn = (id: string, visible: boolean) =>
        onHiddenColumnsChange(visible ? hiddenColumns.filter((c) => c !== id) : [...hiddenColumns, id]);

    return (
        <DropdownMenu>
            <TooltipProvider>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" color="primary" size="icon" aria-label={tooltip} className="relative">
                                <Columns3 className="h-4 w-4" />
                                {hiddenCount > 0 && (
                                    <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-background" />
                                )}
                            </Button>
                        </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent>{tooltip}</TooltipContent>
                </Tooltip>
            </TooltipProvider>
            <DropdownMenuContent
                align="end"
                side="bottom"
                avoidCollisions={false}
                // Fit the space under the button and scroll the rest
                className="max-h-[min(60vh,var(--radix-dropdown-menu-content-available-height))] w-60 overflow-y-auto"
            >
                <div className="flex gap-1 p-1">
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 flex-1 text-xs"
                        disabled={hiddenCount === 0}
                        onClick={() => onHiddenColumnsChange([])}
                    >
                        Show all
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 flex-1 text-xs"
                        disabled={hiddenCount === TOGGLEABLE_COLUMNS.length}
                        onClick={() => onHiddenColumnsChange(TOGGLEABLE_COLUMNS.map((c) => c.id))}
                    >
                        Hide all
                    </Button>
                </div>
                {COLUMN_GROUPS.map((group) => (
                    <Fragment key={group}>
                        <DropdownMenuSeparator />
                        <DropdownMenuLabel className="text-xs text-muted-foreground">{group}</DropdownMenuLabel>
                        {group === "Time" && (
                            <>
                                <p className="px-2 pb-1 text-[11px] text-muted-foreground">ATA / ATD show</p>
                                <DropdownMenuRadioGroup
                                    value={dateTimeDisplay}
                                    onValueChange={(value) => isDateTimeDisplay(value) && onDateTimeDisplayChange(value)}
                                >
                                    {DATE_TIME_DISPLAY_OPTIONS.map((option) => (
                                        <DropdownMenuRadioItem
                                            key={option.value}
                                            value={option.value}
                                            onSelect={(e) => e.preventDefault()}
                                        >
                                            {option.label}
                                        </DropdownMenuRadioItem>
                                    ))}
                                </DropdownMenuRadioGroup>
                                <div className="mx-2 my-1 border-t border-dashed" />
                            </>
                        )}
                        {TOGGLEABLE_COLUMNS.filter((c) => c.group === group).map((column) => (
                            <DropdownMenuCheckboxItem
                                key={column.id}
                                checked={isVisible(column.id)}
                                // Keep the menu open so several columns can be changed in a row
                                onSelect={(e) => e.preventDefault()}
                                onCheckedChange={(checked) => toggleColumn(column.id, checked === true)}
                            >
                                {column.label}
                            </DropdownMenuCheckboxItem>
                        ))}
                    </Fragment>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
};
