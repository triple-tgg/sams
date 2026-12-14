"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { getApiErrorMessage } from "@/lib/api/apiErrorMessage";
import { getInvoiceCurrency, type PreInvoiceItem } from "@/lib/api/contract/invoiceApi";
import {
    PRE_INVOICE_PRICE_FIELDS,
    getChangedPrices,
    getPreInvoiceId,
    getPreInvoiceRecord,
    getPriceError,
    getUpdatedTotal,
    toPriceInputs,
    updatePreInvoicePrices,
    type PreInvoicePriceField,
    type PreInvoicePriceInputs,
    type PreInvoicePrices,
    type PreInvoiceRecord,
} from "@/lib/api/contract/preInvoiceUpdate";

type PriceRow = { label: string; fields: PreInvoicePriceField[] };
/** A small table of prices; `columns` names the price columns when a row has more than one. */
type PriceSection = { title: string; columns?: string[]; rows: PriceRow[] };

// Three columns on desktop, filled from the left
const PRICE_LAYOUT: PriceSection[][] = [
    [
        {
            title: "Transit Checks",
            columns: ["Cert", "No Cert"],
            rows: [
                { label: "<2 hrs", fields: ["tsChkUnder2hrsCert", "tsChkUnder2hrsNoCert"] },
                { label: "2-3 hrs", fields: ["tsChk2to3hrsCert", "tsChk2to3hrsNoCert"] },
                { label: "3-4 hrs", fields: ["tsChk3to4hrsCert", "tsChk3to4hrsNoCert"] },
                { label: "4-5 hrs", fields: ["tsChk4to5hrsCert", "tsChk4to5hrsNoCert"] },
                { label: "5-6 hrs", fields: ["tsChk5to6hrsCert", "tsChk5to6hrsNoCert"] },
                { label: "6+ hrs", fields: ["additionalFee6hrsPlusCert", "additionalFee6hrsPlusNoCert"] },
            ],
        },
    ],
    [
        {
            title: "Standby / On-Call",
            columns: ["Engineer", "Mechanic"],
            rows: [
                { label: "Standby", fields: ["standbyEngineer", "standbyMechanic"] },
                { label: "On-Call", fields: ["onCallEngineer", "onCallMechanic"] },
            ],
        },
        {
            title: "Routine Checks",
            rows: [
                { label: "Pre-Flight", fields: ["preFlightCheck"] },
                { label: "Weekly", fields: ["weeklyCheck"] },
                { label: "Night Stop", fields: ["nightStop"] },
            ],
        },
    ],
    [
        {
            title: "Labor",
            rows: [
                { label: "Add. LAE", fields: ["additionalLaeMhHr"] },
                { label: "Add. Mech", fields: ["additionalMechMhHr"] },
            ],
        },
        {
            title: "Ground",
            rows: [
                { label: "Towing", fields: ["towingPerService"] },
                { label: "Marshalling", fields: ["marshalling"] },
            ],
        },
        {
            title: "Fluids",
            rows: [
                { label: "Engine Oil", fields: ["engineOilQuad"] },
                { label: "Hydraulic", fields: ["hydraulicFluidQuad"] },
            ],
        },
    ],
];

const formatTotal = (value: number | null) =>
    (value ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface EditPreInvoicePriceModalProps {
    /** The row to edit; null keeps the dialog closed. */
    invoice: PreInvoiceItem | null;
    currencyType?: string;
    onClose: () => void;
}

export function EditPreInvoicePriceModal({ invoice, currencyType, onClose }: EditPreInvoicePriceModalProps) {
    const [isSaving, setIsSaving] = useState(false);
    const id = getPreInvoiceId(invoice);
    const record = useQuery({
        queryKey: ["preInvoiceRecord", id],
        queryFn: () => getPreInvoiceRecord(id!, invoice?.mappingThfContractObj?.id),
        enabled: id !== null,
        // Read once each time the dialog opens, and never replaced while the user is typing
        staleTime: Infinity,
        gcTime: 0,
        retry: 1,
        refetchOnWindowFocus: false,
    });

    return (
        <Dialog open={invoice !== null} onOpenChange={(open) => !open && !isSaving && onClose()}>
            <DialogContent size="md" className="md:max-w-[960px]">
                <DialogHeader>
                    <div className="flex items-center gap-2">
                        <Pencil className="h-5 w-5 text-primary" />
                        <DialogTitle className="text-lg">Edit Price</DialogTitle>
                    </div>
                    <DialogDescription className="text-xs">
                        THF {invoice?.lineMaintenanceObj?.thfNumber || "-"} · Flight {invoice?.flightNo || "-"} · {invoice?.airlineObj?.code || "-"} · {invoice?.stationCode || "-"}
                    </DialogDescription>
                </DialogHeader>

                {invoice && record.data && !record.isFetching ? (
                    <PriceForm
                        key={record.data.id}
                        record={record.data}
                        invoice={invoice}
                        currency={getInvoiceCurrency([invoice], currencyType)}
                        onSavingChange={setIsSaving}
                        onClose={onClose}
                    />
                ) : record.isError && !record.isFetching ? (
                    <div className="flex flex-col items-center gap-3 py-10 text-sm text-destructive">
                        {getApiErrorMessage(record.error) ?? "Failed to load the pre-invoice."}
                        <Button type="button" variant="outline" size="sm" onClick={() => record.refetch()}>
                            Try again
                        </Button>
                    </div>
                ) : (
                    <p className="py-10 text-center text-sm text-muted-foreground">Loading prices...</p>
                )}
            </DialogContent>
        </Dialog>
    );
}

interface PriceFormProps {
    record: PreInvoiceRecord;
    invoice: PreInvoiceItem;
    currency: string;
    onSavingChange: (isSaving: boolean) => void;
    onClose: () => void;
}

function PriceForm({ record, invoice, currency, onSavingChange, onClose }: PriceFormProps) {
    const qc = useQueryClient();
    const [inputs, setInputs] = useState(() => toPriceInputs(record));

    const changes = getChangedPrices(record, inputs);
    const changedCount = Object.keys(changes).length;
    const hasError = PRE_INVOICE_PRICE_FIELDS.some((field) => getPriceError(field, inputs[field]));
    const suffix = currency ? ` ${currency}` : "";

    const save = useMutation({
        mutationFn: () =>
            updatePreInvoicePrices(record, changes, {
                lineMaintenancesId: invoice.lineMaintenanceObj!.id,
                thfNumber: invoice.lineMaintenanceObj?.thfNumber,
            }),
        onMutate: () => onSavingChange(true),
        onSuccess: () => {
            toast.success("Price updated successfully.");
            onClose();
        },
        onError: (error) =>
            toast.error(getApiErrorMessage(error) ?? "Failed to update the prices.", { duration: Infinity, closeButton: true }),
        onSettled: () => {
            onSavingChange(false);
            qc.invalidateQueries({ queryKey: ["preInvoice"] });
            qc.invalidateQueries({ queryKey: ["draftInvoice"] });
        },
    });

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                if (changedCount && !hasError && !save.isPending) save.mutate();
            }}
        >
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
                <p>
                    <span className="font-semibold">Saving will overwrite the current prices</span> of this Pre-Invoice with the prices you enter here.
                </p>
            </div>

            <fieldset disabled={save.isPending} className="max-h-[60vh] overflow-y-auto">
                <div className="grid gap-4 md:grid-cols-[1.15fr_1.15fr_1fr]">
                    {PRICE_LAYOUT.map((sections, index) => (
                        <div key={index} className="space-y-4">
                            {sections.map((section) => (
                                <PriceTable
                                    key={section.title}
                                    section={section}
                                    inputs={inputs}
                                    changes={changes}
                                    onChange={(field, value) => setInputs((prev) => ({ ...prev, [field]: value }))}
                                />
                            ))}
                        </div>
                    ))}
                </div>
            </fieldset>

            <div className="my-4 flex items-center justify-between rounded-lg border bg-slate-50 px-4 py-3 text-sm tabular-nums">
                <span>
                    <span className="font-semibold">Total</span>
                    {changedCount > 0 && (
                        <span className="ml-2 text-xs text-muted-foreground">
                            {changedCount} {changedCount === 1 ? "price" : "prices"} changed
                        </span>
                    )}
                </span>
                <span>
                    {changedCount > 0 && !hasError && (
                        <span className="mr-3 text-muted-foreground line-through">{formatTotal(record.totalServicePrice)}</span>
                    )}
                    <span className="font-semibold text-primary">
                        {hasError ? "-" : `${formatTotal(getUpdatedTotal(record, changes))}${suffix}`}
                    </span>
                </span>
            </div>

            <DialogFooter className="gap-2 sm:gap-1">
                <Button type="button" variant="outline" size="sm" disabled={save.isPending} onClick={onClose}>
                    Cancel
                </Button>
                <Button type="submit" size="sm" disabled={!changedCount || hasError || save.isPending}>
                    {save.isPending ? "Saving..." : "Save"}
                </Button>
            </DialogFooter>
        </form>
    );
}

interface PriceTableProps {
    section: PriceSection;
    inputs: PreInvoicePriceInputs;
    changes: Partial<PreInvoicePrices>;
    onChange: (field: PreInvoicePriceField, value: string) => void;
}

function PriceTable({ section, inputs, changes, onChange }: PriceTableProps) {
    const { title, columns, rows } = section;
    const rowClassName = cn("grid items-start gap-2", columns ? "grid-cols-[1fr_88px_88px]" : "grid-cols-[1fr_104px]");

    return (
        <section className="rounded-lg border">
            <div className={cn(rowClassName, "rounded-t-lg border-b bg-slate-50 px-3 py-2 text-xs")}>
                <h3 className={cn("font-semibold text-slate-700", !columns && "col-span-2")}>{title}</h3>
                {columns?.map((column) => (
                    <span key={column} className="text-right text-muted-foreground">
                        {column}
                    </span>
                ))}
            </div>
            <div className="space-y-1.5 px-3 py-2">
                {rows.map(({ label, fields }) => (
                    <div key={label} className={rowClassName}>
                        <span className="text-xs leading-8 text-slate-600">{label}</span>
                        {fields.map((field, index) => {
                            const error = getPriceError(field, inputs[field]);
                            return (
                                <div key={field}>
                                    <Input
                                        size="sm"
                                        inputMode="decimal"
                                        autoComplete="off"
                                        placeholder="-"
                                        aria-label={[title, label, columns?.[index]].filter(Boolean).join(" ")}
                                        aria-invalid={Boolean(error)}
                                        value={inputs[field]}
                                        onFocus={(e) => e.target.select()}
                                        onChange={(e) => onChange(field, e.target.value)}
                                        className={cn(
                                            "px-2 text-right tabular-nums",
                                            // Prices in use stand out from the empty ones
                                            Number(inputs[field]) ? "font-semibold text-slate-900" : "text-slate-400",
                                            field in changes && "border-primary bg-primary/5",
                                            error && "border-destructive text-destructive",
                                        )}
                                    />
                                    {error && <p className="mt-0.5 text-[10px] leading-tight text-destructive">{error}</p>}
                                </div>
                            );
                        })}
                    </div>
                ))}
            </div>
        </section>
    );
}
