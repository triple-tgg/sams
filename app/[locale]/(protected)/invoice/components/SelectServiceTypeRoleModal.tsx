"use client";

import React, { useState } from "react";
import { AlertTriangle, BadgeDollarSign, CheckCircle2, CircleSlash, UserCog } from "lucide-react";
import clsx from "clsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { describeMissingRates, formatRate, getMissingServices } from "@/lib/api/contract/thfServiceRates";
import { useContractCurrencies, type ContractCurrency } from "@/lib/api/contract/useContractCurrencies";
import type {
    ReadyThf,
    RoleOption,
    RoleSelection,
    RoleSelectionPlan,
    RoleSelectionRow,
} from "@/lib/api/contract/serviceTypeRole";

interface SelectServiceTypeRoleModalProps {
    plan: RoleSelectionPlan;
    isSaving: boolean;
    onCancel: () => void;
    /** `skipped`: THFs to leave out of this invoice. */
    onConfirm: (selection: RoleSelection, skipped: number[]) => void;
}

const RATE_ROWS = [
    { label: "Standby / Check", rate: "standbyRate" },
    { label: "On-Call / Check", rate: "onCallRate" },
] as const;

const describeCurrency = ({ status, code }: ContractCurrency) => {
    if (status === "loading") return "Loading currency...";
    if (status === "error") return "Currency unavailable";
    return code ? `Contract currency: ${code}` : "Currency not set";
};

const thfLabel = (thf: { lineMaintenanceId: number; thfNumber: string | null }) =>
    thf.thfNumber || `THF #${thf.lineMaintenanceId}`;

const isBlocked = (row: RoleSelectionRow) => !row.options.some((option) => option.isAvailable);

const blockedReason = (row: RoleSelectionRow) =>
    row.contractId != null
        ? "The matched contract has no Standby or On-Call rate. Update the contract, then create the invoice again."
        : "No matching contract was found for this THF.";

/** Why this THF needs attention, or null. */
const getRowNote = (row: RoleSelectionRow): string | null => {
    const saved = row.options.find((option) => option.id === row.savedRoleId);
    return saved && !saved.isAvailable ? `The saved role ${saved.name} has no rate in the contract.` : null;
};

/** Services of the THF that the selected role would not charge. */
const getRowWarnings = (row: RoleSelectionRow, roleId: number | undefined): string[] => {
    const option = row.options.find((o) => o.id === roleId);
    return option ? describeMissingRates(option, row.options, row.services) : [];
};

/** "On-Call", "Standby and On-Call": what the user accepts not to charge, over all THFs. */
const getUnchargedServices = (rows: RoleSelectionRow[], selection: RoleSelection): string => {
    const names = rows.flatMap((row) => {
        const option = row.options.find((o) => o.id === selection[row.lineMaintenanceId]);
        return option ? getMissingServices(option, row.services) : [];
    });
    return ["Standby", "On-Call"].filter((name) => names.includes(name)).join(" and ");
};

interface RateTableProps {
    options: RoleOption[];
    currency: ContractCurrency;
    selectedId: number | undefined;
    label: string;
    disabled: boolean;
    onSelect: (roleId: number) => void;
}

/** One column per role, so the rates read like the contract. Clicking a rate also selects its role. */
function RateTable({ options, currency, selectedId, label, disabled, onSelect }: RateTableProps) {
    const cellClass = (option: RoleOption) =>
        clsx(
            "border-l px-3 py-1.5",
            option.isAvailable && !disabled ? "cursor-pointer" : "cursor-not-allowed",
            !option.isAvailable && "bg-slate-50 text-slate-400",
            selectedId === option.id && "bg-primary/10",
        );
    const select = (option: RoleOption) => {
        if (option.isAvailable && !disabled && selectedId !== option.id) onSelect(option.id);
    };

    return (
        <RadioGroup
            className="block overflow-x-auto rounded-md border"
            aria-label={`Role for ${label}`}
            // An empty string keeps the group controlled while nothing is selected
            value={selectedId === undefined ? "" : String(selectedId)}
            disabled={disabled}
            onValueChange={(next) => onSelect(Number(next))}
        >
            <table className="w-full table-fixed text-sm text-slate-700">
                <thead>
                    <tr className="border-b">
                        <th className="w-[34%] px-3 py-2 text-left text-xs font-normal text-muted-foreground">
                            {describeCurrency(currency)}
                        </th>
                        {options.map((option) => (
                            <th key={option.id} className={clsx(cellClass(option), "text-left font-medium")}>
                                <label className="flex cursor-[inherit] items-center gap-2">
                                    <RadioGroupItem value={String(option.id)} size="sm" disabled={!option.isAvailable} />
                                    <span>
                                        {option.name}
                                        {!option.isAvailable && <span className="block text-xs font-normal">No rate</span>}
                                    </span>
                                </label>
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {RATE_ROWS.map(({ label: rowLabel, rate }) => (
                        <tr key={rate} className="border-b last:border-b-0">
                            <th scope="row" className="px-3 py-1.5 text-left text-xs font-normal text-muted-foreground">
                                {rowLabel}
                            </th>
                            {options.map((option) => (
                                <td
                                    key={option.id}
                                    className={clsx(cellClass(option), "tabular-nums")}
                                    onClick={() => select(option)}
                                >
                                    {formatRate(option[rate], currency.code)}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </RadioGroup>
    );
}

const READY_TEXT: Record<ReadyThf["reason"], string> = {
    auto: "selected automatically, the only role with a rate",
    saved: "saved on the THF",
    notRequired: "no Standby / On-Call",
};

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
    return (
        <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {title} ({count})
            </h3>
            {children}
        </section>
    );
}

/** Mounted only while open, so every opening starts from what pre-check returned. */
export function SelectServiceTypeRoleModal({ plan, isSaving, onCancel, onConfirm }: SelectServiceTypeRoleModalProps) {
    const choiceRows = plan.rows.filter((row) => !isBlocked(row));
    const blockedRows = plan.rows.filter(isBlocked);

    const [selection, setSelection] = useState<RoleSelection>(() =>
        Object.fromEntries(choiceRows.map((row) => [row.lineMaintenanceId, row.defaultRoleId ?? undefined])),
    );
    /** THFs left out by the user; THFs without any rate are always left out. */
    const [skippedIds, setSkippedIds] = useState<number[]>([]);
    const [isAccepted, setIsAccepted] = useState(false);
    const getCurrency = useContractCurrencies(choiceRows.map((row) => row.contractId));

    const isSkipped = (row: RoleSelectionRow) => skippedIds.includes(row.lineMaintenanceId);
    const activeRows = choiceRows.filter((row) => !isSkipped(row));
    const missingCount = activeRows.filter((row) => selection[row.lineMaintenanceId] === undefined).length;
    const hasWarning = activeRows.some((row) => getRowWarnings(row, selection[row.lineMaintenanceId]).length > 0);
    const skipped = [...blockedRows.map((row) => row.lineMaintenanceId), ...skippedIds];
    const invoiceCount = plan.targets.length - skipped.length;
    const canConfirm = invoiceCount > 0 && missingCount === 0 && (!hasWarning || isAccepted);
    const canUse = (row: RoleSelectionRow, roleId: number) =>
        row.options.some((option) => option.id === roleId && option.isAvailable);

    const hint =
        invoiceCount === 0
            ? "No THF is left to invoice."
            : missingCount > 0
              ? `Choose Engineer or Mechanic for ${missingCount} THF.`
              : hasWarning && !isAccepted
                ? "Confirm the services that will not be charged."
                : null;

    // What was accepted no longer matches the request
    const resetAcceptance = () => setIsAccepted(false);

    const select = (lineMaintenanceId: number, roleId: number) => {
        resetAcceptance();
        setSelection((prev) => ({ ...prev, [lineMaintenanceId]: roleId }));
    };

    const toggleSkip = (lineMaintenanceId: number) => {
        resetAcceptance();
        setSkippedIds((prev) =>
            prev.includes(lineMaintenanceId) ? prev.filter((id) => id !== lineMaintenanceId) : [...prev, lineMaintenanceId],
        );
    };

    /** Applies the role to every THF whose contract has a rate for it. */
    const setAll = (roleId: number) => {
        resetAcceptance();
        setSelection((prev) => ({
            ...prev,
            ...Object.fromEntries(activeRows.filter((row) => canUse(row, roleId)).map((row) => [row.lineMaintenanceId, roleId])),
        }));
    };

    const summary = [
        choiceRows.length && `${choiceRows.length} to choose`,
        plan.ready.length && `${plan.ready.length} ready`,
        blockedRows.length && `${blockedRows.length} cannot be invoiced`,
    ].filter(Boolean);

    return (
        <Dialog open onOpenChange={(open) => !open && onCancel()}>
            <DialogContent className="md:max-w-[680px]">
                <DialogHeader>
                    <div className="flex items-center gap-2 text-slate-700">
                        <UserCog className="h-5 w-5" />
                        <DialogTitle className="text-lg">Select Engineer / Mechanic</DialogTitle>
                    </div>
                    <DialogDescription className="text-xs text-muted-foreground pt-1">
                        The selected role is saved on the THF and decides which Standby and On-Call rate the invoice uses.
                    </DialogDescription>
                    <p className="pt-1 text-xs font-medium text-slate-700">
                        {plan.targets.length} THF selected · {summary.join(" · ")}
                    </p>
                </DialogHeader>

                {activeRows.length > 1 && (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                        <span className="font-medium">Set all to:</span>
                        {activeRows[0].options.map((option) => (
                            <Button
                                key={option.id}
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs"
                                disabled={isSaving || !activeRows.some((row) => canUse(row, option.id))}
                                onClick={() => setAll(option.id)}
                            >
                                {option.name}
                            </Button>
                        ))}
                        <span className="ml-auto text-muted-foreground">
                            {activeRows.length - missingCount} of {activeRows.length} chosen
                        </span>
                    </div>
                )}

                <div className="max-h-[55vh] space-y-4 overflow-y-auto pr-1">
                    {choiceRows.length > 0 && (
                        <Section title="Choose a role" count={choiceRows.length}>
                            <ul className="divide-y rounded-lg border">
                                {choiceRows.map((row) => {
                                    const label = thfLabel(row);
                                    const details = [row.airlineCode, row.stationCode, row.flightNo].filter(Boolean).join(" · ");
                                    const value = selection[row.lineMaintenanceId];
                                    const note = getRowNote(row);
                                    const warnings = getRowWarnings(row, value);
                                    const rowSkipped = isSkipped(row);
                                    return (
                                        <li key={row.lineMaintenanceId} className={clsx("space-y-2 p-3", rowSkipped && "bg-slate-50")}>
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className={clsx("text-sm font-semibold", rowSkipped ? "text-slate-400 line-through" : "text-slate-900")}>
                                                        {label}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground">
                                                        {details || "-"}
                                                        {row.isRemap && " · Invoice already created"}
                                                        {rowSkipped && " · Not invoiced this time"}
                                                    </p>
                                                </div>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-7 shrink-0 text-xs"
                                                    disabled={isSaving}
                                                    onClick={() => toggleSkip(row.lineMaintenanceId)}
                                                >
                                                    {rowSkipped ? "Invoice this THF" : "Skip this THF"}
                                                </Button>
                                            </div>
                                            {!rowSkipped && (
                                                <>
                                                    <RateTable
                                                        options={row.options}
                                                        currency={getCurrency(row.contractId)}
                                                        selectedId={value}
                                                        label={label}
                                                        disabled={isSaving}
                                                        onSelect={(roleId) => select(row.lineMaintenanceId, roleId)}
                                                    />
                                                    {note && <p className="text-xs text-destructive">{note}</p>}
                                                    {warnings.length > 0 && (
                                                        <div role="alert" className="flex gap-2 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
                                                            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                                                            <ul className="space-y-0.5">
                                                                {warnings.map((warning) => (
                                                                    <li key={warning}>{warning}</li>
                                                                ))}
                                                            </ul>
                                                        </div>
                                                    )}
                                                </>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        </Section>
                    )}

                    {blockedRows.length > 0 && (
                        <Section title="Cannot be invoiced" count={blockedRows.length}>
                            <ul className="divide-y rounded-lg border border-red-200 bg-red-50/40">
                                {blockedRows.map((row) => (
                                    <li key={row.lineMaintenanceId} className="flex gap-2 p-3 text-xs">
                                        <CircleSlash className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                                        <div>
                                            <p className="text-sm font-semibold text-slate-900">
                                                {thfLabel(row)}
                                                <span className="ml-1 font-normal text-muted-foreground">
                                                    {[row.airlineCode, row.stationCode, row.flightNo].filter(Boolean).join(" · ")}
                                                </span>
                                            </p>
                                            <p className="text-destructive">{blockedReason(row)}</p>
                                            <p className="text-muted-foreground">Left out of this invoice.</p>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </Section>
                    )}

                    {plan.ready.length > 0 && (
                        <Section title="Ready" count={plan.ready.length}>
                            <ul className="divide-y rounded-lg border">
                                {plan.ready.map((thf) => (
                                    <li key={thf.lineMaintenanceId} className="flex items-center gap-2 px-3 py-2 text-xs">
                                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                                        <span className="font-semibold text-slate-900">{thfLabel(thf)}</span>
                                        <span className="text-muted-foreground">
                                            {thf.roleName ? `${thf.roleName} · ` : ""}
                                            {READY_TEXT[thf.reason]}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </Section>
                    )}
                </div>

                {hasWarning && (
                    <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-700">
                        <Checkbox
                            className="mt-0.5"
                            checked={isAccepted}
                            disabled={isSaving}
                            onCheckedChange={(checked) => setIsAccepted(checked === true)}
                        />
                        Create the invoice without charging for {getUnchargedServices(activeRows, selection)}.
                    </label>
                )}

                <DialogFooter className="items-center gap-2 sm:gap-1">
                    {hint && <p className="mr-auto text-xs text-muted-foreground">{hint}</p>}
                    <Button type="button" variant="outline" size="sm" disabled={isSaving} onClick={onCancel}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        disabled={!canConfirm || isSaving}
                        onClick={() => onConfirm(selection, skipped)}
                    >
                        <BadgeDollarSign className="h-3.5 w-3.5 mr-1.5" />
                        {isSaving ? "Saving..." : `Create Invoice (${invoiceCount} THF)`}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
