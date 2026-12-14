"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getApiErrorMessage } from "@/lib/api/apiErrorMessage";
import { getPreInvoiceLogs } from "@/lib/api/contract/preInvoiceLog";
import { formatAuditStamp, formatAuditValue } from "@/lib/utils/preInvoiceAudit";
import { buildPreInvoiceLogEvents, type PreInvoiceLogEvent } from "@/lib/utils/preInvoiceLog";

interface PreInvoiceOverwriteLogTabProps {
    preInvoiceId: number | null;
    currency?: string | null;
}

/** Every save of the pre-invoice, with the values before and after it. */
export function PreInvoiceOverwriteLogTab({ preInvoiceId, currency }: PreInvoiceOverwriteLogTabProps) {
    const query = useQuery({
        queryKey: ["preInvoiceLog", preInvoiceId],
        queryFn: () => getPreInvoiceLogs(preInvoiceId!),
        enabled: preInvoiceId !== null,
        // Always read when the tab opens: the prices may just have been edited
        staleTime: 0,
        gcTime: 0,
    });

    if (query.isLoading) {
        return (
            <p className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading overwrite log...
            </p>
        );
    }
    if (query.isError) {
        return (
            <div className="flex flex-col items-center gap-3 rounded-md border py-8 text-xs text-destructive">
                {getApiErrorMessage(query.error) ?? "Failed to load the overwrite log."}
                <Button type="button" variant="outline" size="sm" disabled={query.isFetching} onClick={() => query.refetch()}>
                    Try again
                </Button>
            </div>
        );
    }

    const events = buildPreInvoiceLogEvents(query.data ?? []);
    if (events.length === 0) {
        return <p className="rounded-md border py-8 text-center text-xs text-muted-foreground">No overwrite log</p>;
    }

    return (
        <div className="space-y-3">
            <p className="text-[11px] text-muted-foreground">
                {currency ? `Amounts in ${currency}. ` : ""}Newest first.
            </p>
            {events.map((event) => (
                <LogEvent key={event.log.id} event={event} />
            ))}
        </div>
    );
}

function LogEvent({ event: { log, before, fields } }: { event: PreInvoiceLogEvent }) {
    return (
        <section className="overflow-hidden rounded-md border">
            <h3 className="flex flex-wrap items-center gap-2 border-b bg-muted/50 px-3 py-2 text-xs font-semibold text-slate-700">
                {formatAuditStamp(log.createdDate, log.createdBy) || "-"}
                {log.action && (
                    <span className="rounded border border-primary/20 bg-primary/10 px-1.5 py-0.5 text-[10px] uppercase text-primary">
                        {log.action}
                    </span>
                )}
            </h3>
            {fields.length === 0 ? (
                <p className="px-3 py-3 text-xs text-muted-foreground">
                    {before ? "Saved without changes." : "No values recorded."}
                </p>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[480px] table-fixed text-xs">
                        <thead className="text-left text-muted-foreground">
                            <tr className="border-b">
                                <th className="w-1/2 px-3 py-2 font-medium">Field</th>
                                {before && <th className="px-3 py-2 text-right font-medium">Before</th>}
                                <th className="px-3 py-2 text-right font-medium">{before ? "After" : "Value"}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {fields.map((field) => (
                                <tr key={field.key} className="border-b last:border-b-0">
                                    <td className="px-3 py-2 text-slate-700">{field.label}</td>
                                    {before && (
                                        <td className="break-words px-3 py-2 text-right tabular-nums text-muted-foreground line-through">
                                            {formatAuditValue(field.before)}
                                        </td>
                                    )}
                                    <td className="break-words px-3 py-2 text-right font-semibold tabular-nums text-slate-900">
                                        {formatAuditValue(field.after)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}
