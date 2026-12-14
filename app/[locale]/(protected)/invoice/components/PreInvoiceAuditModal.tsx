"use client";

import React from "react";
import dayjs from "dayjs";
import "@/lib/dayjs";
import { ClipboardCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { PreInvoiceItem } from "@/lib/api/contract/invoiceApi";
import type { ThfStatusSource } from "@/lib/utils/thfStatus";
import { formatAuditStamp, formatAuditValue, type AuditValue } from "@/lib/utils/preInvoiceAudit";
import { formatUtcToLocalDisplay } from "@/lib/utils/flightDatetime";
import { getPreInvoiceId } from "@/lib/api/contract/preInvoiceUpdate";
import { PreInvoiceOverwriteLogTab } from "./PreInvoiceOverwriteLogTab";
import { PreInvoicePricingTab } from "./PreInvoicePricingTab";

interface PreInvoiceAuditModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    invoice: PreInvoiceItem | null;
    /** Status codes of the row's THF, resolved from the status masters. */
    thfStatus: ThfStatusSource;
}

/** Contract dates are calendar dates, so they are shown without a time zone shift. */
const formatDate = (value: string | null | undefined) => (value ? dayjs.utc(value).format("DD-MMM-YYYY") : null);
const formatDateTime = (value: string | null | undefined) => formatUtcToLocalDisplay(value) || null;

/** Row ids are plain labels, not amounts, so they are not given thousands separators. */
const asId = (value: number | null | undefined) => (value === null || value === undefined ? null : `#${value}`);

const Section = ({ title, fields }: { title: string; fields: [label: string, value: AuditValue][] }) => (
    <section className="rounded-md border">
        <h3 className="border-b bg-muted/50 px-3 py-2 text-xs font-semibold uppercase text-slate-700">{title}</h3>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 p-3 sm:grid-cols-2 lg:grid-cols-3">
            {fields.map(([label, value]) => (
                <div key={label}>
                    <dt className="text-[11px] text-muted-foreground">{label}</dt>
                    <dd className="break-words text-xs font-medium text-slate-900">{formatAuditValue(value)}</dd>
                </div>
            ))}
        </dl>
    </section>
);

const NoData = ({ name }: { name: string }) => (
    <p className="rounded-md border py-8 text-center text-xs text-muted-foreground">No {name} data</p>
);

export function PreInvoiceAuditModal({ open, onOpenChange, invoice, thfStatus }: PreInvoiceAuditModalProps) {
    if (!invoice) return null;

    const { lineMaintenanceObj: thf, contractObj: contract, mappingThfContractObj: mapping } = invoice;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent size="full" className="flex flex-col">
                <DialogHeader>
                    <div className="flex items-center gap-2 text-slate-700">
                        <ClipboardCheck className="h-5 w-5" />
                        <DialogTitle className="text-lg">Pre-Invoice Audit</DialogTitle>
                    </div>
                    <DialogDescription className="text-xs text-muted-foreground">
                        THF {thf?.thfNumber || "-"} · Flight {invoice.flightNo || "-"} · {invoice.airlineObj?.code || "-"} ·{" "}
                        {invoice.stationCode || "-"} · {formatDate(invoice.activityDate) || "-"}
                    </DialogDescription>
                </DialogHeader>

                <Tabs defaultValue="thf" className="flex min-h-0 flex-1 flex-col">
                    <TabsList className="justify-start border-b">
                        <TabsTrigger value="thf">THF</TabsTrigger>
                        <TabsTrigger value="contract">Contract &amp; Mapping</TabsTrigger>
                        <TabsTrigger value="pricing">Pricing</TabsTrigger>
                        <TabsTrigger value="overwrite-log">Overwrite Log</TabsTrigger>
                    </TabsList>

                    <TabsContent value="thf" className="min-h-0 space-y-3 overflow-auto">
                        {!thf ? (
                            <NoData name="line maintenance" />
                        ) : (
                            <>
                                <Section
                                    title="Line Maintenance"
                                    fields={[
                                        ["THF Number", thf.thfNumber],
                                        ["Mapping Status", thfStatus.mappingStatus],
                                        ["THF State", thfStatus.state],
                                        ["Ramp Fuel", thf.rampFuel === null ? null : `${formatAuditValue(thf.rampFuel)} ${thf.rampFuelUnit ?? ""}`],
                                        ["Actual Uplift", thf.actualUplift],
                                        ["Revision Count", thf.revisionCount],
                                        ["Created", formatAuditStamp(thf.createdDate, thf.createdBy)],
                                        ["Updated", formatAuditStamp(thf.updatedDate, thf.updatedBy)],
                                    ]}
                                />
                                <Section
                                    title="Services Recorded"
                                    fields={[
                                        ["Personnel", thf.isPersonnels],
                                        ["Additional Defect", thf.isAdditionalDefect],
                                        ["Fluid Servicing", thf.isFluidServicing],
                                        ["Flight Deck", thf.isFlightDeck],
                                        ["Aircraft Towing", thf.isAircraftTowing],
                                    ]}
                                />
                                <Section
                                    title="Latest Revision Request"
                                    fields={[
                                        ["Category", thf.revisionCategory],
                                        ["Reason", thf.revisionReason],
                                        ["Requested", formatAuditStamp(thf.revisionRequestedAt, thf.revisionRequestedBy)],
                                    ]}
                                />
                                <Section
                                    title="Latest Unlock Request"
                                    fields={[
                                        ["Reason", thf.unlockReason],
                                        ["Requested", formatDateTime(thf.unlockRequestedAt)],
                                        ["Reviewer Note", thf.unlockReviewerNote],
                                        ["Reviewed", formatAuditStamp(thf.unlockReviewedAt, thf.unlockReviewedBy)],
                                    ]}
                                />
                            </>
                        )}
                    </TabsContent>

                    <TabsContent value="contract" className="min-h-0 space-y-3 overflow-auto">
                        {!contract ? (
                            <NoData name="contract" />
                        ) : (
                            <Section
                                title="Contract"
                                fields={[
                                    ["Contract No.", contract.contractNo],
                                    ["Airline", invoice.airlineObj?.name || invoice.airlineObj?.code],
                                    ["Domicile Country", contract.domicileCountry],
                                    ["Effective From", formatDate(contract.effectiveFrom)],
                                    ["Valid From", formatDate(contract.validFrom)],
                                    ["Expires On", contract.isNoExpiryDate ? "No Expiry" : formatDate(contract.expiresOn)],
                                    ["Escalation Date", formatDate(contract.escalationDate)],
                                    ["Last Escalation Applied", formatDate(contract.lastEscalationAppliedDate)],
                                    ["Currency", contract.currencyType],
                                    ["Credit Terms", contract.creditTerms],
                                    ["Retention Fee Type", contract.retentionFeeType],
                                    ["Retention Fee", contract.retentionFee],
                                    ["Created", formatAuditStamp(contract.createdDate, contract.createdBy)],
                                    ["Updated", formatAuditStamp(contract.updatedDate, contract.updatedBy)],
                                ]}
                            />
                        )}
                        {!mapping ? (
                            <NoData name="THF contract mapping" />
                        ) : (
                            <Section
                                title="THF Contract Mapping"
                                fields={[
                                    ["Mapping ID", asId(mapping.id)],
                                    ["Line Maintenance ID", asId(mapping.lineMaintenancesId)],
                                    ["Contract ID", asId(mapping.contractId)],
                                    ["Contract Pricing ID", asId(mapping.contractPricingId)],
                                    ["Mapped", formatAuditStamp(mapping.createdDate, mapping.createdBy)],
                                ]}
                            />
                        )}
                    </TabsContent>

                    {/* Display classes only while active, so the hidden panel takes no space */}
                    <TabsContent
                        value="pricing"
                        className="min-h-0 data-[state=active]:flex data-[state=active]:flex-1 data-[state=active]:flex-col"
                    >
                        <PreInvoicePricingTab
                            contractPricing={invoice.contractPricingObj}
                            pricingLogs={invoice.preInvoicePricingLogList}
                            currency={contract?.currencyType || invoice.currencyType}
                        />
                    </TabsContent>

                    <TabsContent value="overwrite-log" className="min-h-0 overflow-auto">
                        <PreInvoiceOverwriteLogTab
                            preInvoiceId={getPreInvoiceId(invoice)}
                            currency={contract?.currencyType || invoice.currencyType}
                        />
                    </TabsContent>
                </Tabs>

                <DialogFooter className="border-t pt-4">
                    <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                        Close
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
