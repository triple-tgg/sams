"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { ArrowLeft, History, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useContractLog } from "@/lib/api/hooks/useContractLog";
import { useAirlineOptions } from "@/lib/api/hooks/useAirlines";
import { useContractStatusOptions } from "@/lib/api/hooks/useContractStatus";
import { useContractTypesOptions } from "@/lib/api/hooks/useContractTypes";
import { buildContractLogEvents, type ContractLogEvent, type FieldChange } from "@/lib/utils/contractLog";
import { formatAuditStamp, formatAuditValue } from "@/lib/utils/preInvoiceAudit";

const TAG_STYLES = {
    success: "bg-success/10 text-success border-success/20",
    primary: "bg-primary/10 text-primary border-primary/20",
    destructive: "bg-destructive/10 text-destructive border-destructive/20",
    muted: "bg-muted text-muted-foreground border-border",
};

function Tag({ tone, children }: { tone: keyof typeof TAG_STYLES; children: React.ReactNode }) {
    return (
        <span className={cn("inline-flex rounded border px-1.5 py-0.5 text-[11px] font-semibold uppercase", TAG_STYLES[tone])}>
            {children}
        </span>
    );
}

function EventTag({ event }: { event: ContractLogEvent }) {
    if (event.kind === "updated") return <Tag tone="primary">Edited</Tag>;
    if (event.kind === "created") return <Tag tone="success">First version</Tag>;
    return <Tag tone="muted">{event.after.contractLog.action || "-"}</Tag>;
}

function ChangeTable({ fields, showBefore }: { fields: FieldChange[]; showBefore: boolean }) {
    return (
        <Table wrapperClassName="rounded-md border">
            <TableHeader>
                <TableRow className="bg-muted/50">
                    <TableHead className="w-[38%]">Field</TableHead>
                    {showBefore && <TableHead className="w-[31%]">Before</TableHead>}
                    <TableHead>{showBefore ? "After" : "Value"}</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {fields.map((f) => (
                    <TableRow key={f.key} className={cn(showBefore && f.changed && "bg-amber-50/60")}>
                        <TableCell className="text-muted-foreground">{f.label}</TableCell>
                        {showBefore && <TableCell className={cn(f.changed && "text-muted-foreground line-through")}>{formatAuditValue(f.before)}</TableCell>}
                        <TableCell className={cn(showBefore && f.changed && "font-semibold")}>{formatAuditValue(f.after)}</TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}

function LogEventCard({ event, canLoadOlder, isNewest = false }: { event: ContractLogEvent; canLoadOlder: boolean; isNewest?: boolean }) {
    const { contractLog } = event.after;
    const hasBefore = Boolean(event.before);
    const nothingChanged = hasBefore && event.contractFields.length === 0 && event.pricing.length === 0;

    return (
        <div className="rounded-lg border bg-card p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2" data-tour={isNewest ? "contract.log.first-event" : undefined}>
                <EventTag event={event} />
                <span className="text-sm font-medium">{formatAuditStamp(contractLog.createdDate, contractLog.createdBy) || "-"}</span>
            </div>

            {event.kind === "created" && (
                <p className="text-xs text-muted-foreground">
                    {canLoadOlder
                        ? "The values before this save are on an older page. Click \"Load older\" to compare."
                        : "First saved version: all values."}
                </p>
            )}

            {nothingChanged && <p className="text-sm text-muted-foreground">Saved without changes to contract details or rates.</p>}

            {event.contractFields.length > 0 && (
                <div className="space-y-1.5">
                    <h4 className="text-xs font-semibold uppercase text-muted-foreground">Contract details</h4>
                    <ChangeTable fields={event.contractFields} showBefore={hasBefore} />
                </div>
            )}

            {event.pricing.map((rate, index) => (
                <div key={`${rate.status}-${rate.pricingId ?? index}`} className="space-y-1.5">
                    <h4 className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                        Rates{rate.pricingId !== null ? ` · Rate set #${rate.pricingId}` : ""}
                        {rate.status === "added" && <Tag tone="success">Added</Tag>}
                        {rate.status === "removed" && <Tag tone="destructive">Removed</Tag>}
                    </h4>
                    {rate.fields.length > 0 ? (
                        <ChangeTable fields={rate.fields} showBefore={hasBefore && rate.status === "changed"} />
                    ) : (
                        <p className="text-sm text-muted-foreground">All rates are 0 or empty. Tick &quot;Show unchanged values&quot; to list them.</p>
                    )}
                </div>
            ))}
        </div>
    );
}

function ContractLogContent() {
    const router = useRouter();
    const locale = useLocale();
    const contractNo = useSearchParams().get("contractNo")?.trim() ?? "";
    const [showUnchanged, setShowUnchanged] = useState(false);

    const { data, isLoading, isError, error, fetchNextPage, hasNextPage, isFetchingNextPage } = useContractLog(contractNo);
    const { options: airlineOptions } = useAirlineOptions();
    const { options: statusOptions } = useContractStatusOptions();
    const { options: contractTypeOptions } = useContractTypesOptions();

    const lookups = useMemo(
        () => ({
            airlines: new Map(airlineOptions.map((o) => [o.id, o.label])),
            statuses: new Map(statusOptions.map((o) => [o.id, o.label])),
            contractTypes: new Map(contractTypeOptions.map((o) => [o.id, o.label])),
        }),
        [airlineOptions, statusOptions, contractTypeOptions],
    );

    const events = useMemo(
        () => buildContractLogEvents(data?.entries ?? [], lookups, showUnchanged),
        [data, lookups, showUnchanged],
    );

    return (
        <Card>
            <CardHeader className="pb-4">
                <div>
                    <Button variant="ghost" size="sm" className="-ml-2 mb-2 h-8" onClick={() => router.push(`/${locale}/contract`)} data-tour="contract.log.back">
                        <ArrowLeft className="mr-1.5 h-4 w-4" />
                        Back to Contracts
                    </Button>
                </div>
                <CardTitle className="flex items-center gap-2">
                    <History className="h-5 w-5 text-primary" />
                    Contract Log
                </CardTitle>
                <CardDescription>
                    {contractNo ? <>Change history of contract <span className="font-semibold text-foreground">{contractNo}</span></> : "Change history of a contract"}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                {!contractNo ? (
                    <p className="py-10 text-center text-sm text-muted-foreground">
                        No contract selected. Open the log from the Contract list (row menu › View Log).
                    </p>
                ) : isLoading ? (
                    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                        <Loader2 className="h-5 w-5 animate-spin" />
                        Loading contract log...
                    </div>
                ) : isError ? (
                    <p className="py-10 text-center text-sm text-destructive">
                        Could not load the contract log. {error instanceof Error ? error.message : ""}
                    </p>
                ) : events.length === 0 ? (
                    <p className="py-10 text-center text-sm text-muted-foreground">No log entries for this contract.</p>
                ) : (
                    <>
                        <div className="flex flex-wrap items-center justify-between gap-2" data-tour="contract.log.toolbar">
                            <p className="text-sm text-muted-foreground">
                                {events.length} {events.length === 1 ? "save" : "saves"} · {data?.entries.length ?? 0} of {data?.total ?? 0} log records loaded · newest first
                            </p>
                            <div className="flex items-center gap-2">
                                <Checkbox
                                    id="show-unchanged"
                                    checked={showUnchanged}
                                    onCheckedChange={(checked) => setShowUnchanged(checked === true)}
                                />
                                <Label htmlFor="show-unchanged" className="cursor-pointer text-sm font-normal">
                                    Show unchanged values
                                </Label>
                            </div>
                        </div>

                        <div className="space-y-3">
                            {events.map((event, index) => (
                                <LogEventCard
                                    key={event.after.contractLog.id}
                                    event={event}
                                    canLoadOlder={Boolean(hasNextPage)}
                                    isNewest={index === 0}
                                />
                            ))}
                        </div>

                        {hasNextPage && (
                            <div className="flex justify-center">
                                <Button variant="outline" onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
                                    {isFetchingNextPage && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    Load older
                                </Button>
                            </div>
                        )}
                    </>
                )}
            </CardContent>
        </Card>
    );
}

const ContractLogPage = () => (
    // useSearchParams needs a Suspense boundary so the rest of the route can prerender
    <Suspense
        fallback={
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                Loading...
            </div>
        }
    >
        <ContractLogContent />
    </Suspense>
);

export default ContractLogPage;
