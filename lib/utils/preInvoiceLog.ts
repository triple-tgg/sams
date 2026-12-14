import type { PreInvoiceLog } from "@/lib/api/contract/preInvoiceLog";
import { formatUtcDisplay } from "@/lib/utils/flightDatetime";
import { RATE_GROUPS, type AuditValue } from "@/lib/utils/preInvoiceAudit";

export interface PreInvoiceLogField {
    key: string;
    label: string;
    before: AuditValue;
    after: AuditValue;
}

/** One save of the pre-invoice. */
export interface PreInvoiceLogEvent {
    /** The version this entry is about: the values after the save. */
    log: PreInvoiceLog;
    /** The values before the save, or null when the log does not hold them. */
    before: PreInvoiceLog | null;
    /** What changed or, without a `before`, every value that is set. */
    fields: PreInvoiceLogField[];
}

type LogField = { key: keyof PreInvoiceLog; label: string; format?: (value: string) => string };

const FIELDS: LogField[] = [
    { key: "totalServicePrice", label: "Total Service Price" },
    ...RATE_GROUPS.flatMap(({ title, rates }) =>
        rates.map(({ key, label }) => ({ key: key as keyof PreInvoiceLog, label: `${title} · ${label}` })),
    ),
    { key: "retentionFeeType", label: "Retention Fee Type" },
    { key: "retentionFeeForContract", label: "Retention Fee for Contract" },
    { key: "standbyCounting", label: "Count · Standby" },
    { key: "onCallCounting", label: "Count · On-Call" },
    { key: "preFlightCounting", label: "Count · Pre-Flight" },
    { key: "weeklyCounting", label: "Count · Weekly" },
    { key: "nightStopCounting", label: "Count · Night Stop" },
    { key: "additionalLaeMhHrCounting", label: "Count · Additional LAE MH" },
    { key: "additionalMechMhHrCounting", label: "Count · Additional Mech MH" },
    { key: "towingPerServiceCounting", label: "Count · Towing" },
    { key: "marshallingCounting", label: "Count · Marshalling" },
    { key: "engineOilQuadCounting", label: "Count · Engine Oil" },
    { key: "hydraulicFluidQuadCounting", label: "Count · Hydraulic Fluid" },
    { key: "activityDate", label: "Activity Date (UTC)", format: formatUtcDisplay },
    { key: "airlineCode", label: "Airline" },
    { key: "stationCode", label: "Station" },
    { key: "flightNo", label: "Flight No." },
    { key: "aircraftCode", label: "Aircraft" },
    { key: "acReg", label: "A/C Reg" },
    { key: "flagCert", label: "Certificate" },
    { key: "ataTime", label: "ATA (UTC)", format: formatUtcDisplay },
    { key: "atdTime", label: "ATD (UTC)", format: formatUtcDisplay },
    { key: "trTime", label: "TR Time" },
    { key: "serviceTypeRoleId", label: "Service Type Role ID" },
    { key: "remark", label: "Remark" },
];

const valueOf = (log: PreInvoiceLog | null, { key, format }: LogField): AuditValue => {
    const value = log?.[key];
    return (format && typeof value === "string" ? format(value) : value) ?? null;
};

/** An amount of 0 and no amount are the same price, and so are an empty text and none. */
const isSame = (a: AuditValue, b: AuditValue) => (a || null) === (b || null);

const actionOf = (log: PreInvoiceLog | undefined) => log?.action?.trim().toLowerCase() ?? "";

/** Saves of the pre-invoice, newest first. */
export function buildPreInvoiceLogEvents(logs: PreInvoiceLog[]): PreInvoiceLogEvent[] {
    const sorted = [...logs].sort(
        (a, b) => (a.createdDate ?? "").localeCompare(b.createdDate ?? "") || a.id - b.id,
    );

    const pairs: { log: PreInvoiceLog; before: PreInvoiceLog | null }[] = [];
    for (let i = 0; i < sorted.length; i++) {
        // As in the contract log, one save may be written as "old" (before) directly followed by "new" (after)
        if (actionOf(sorted[i]) === "old") {
            const isPair = actionOf(sorted[i + 1]) === "new";
            pairs.push(isPair ? { before: sorted[i], log: sorted[++i] } : { before: null, log: sorted[i] });
        } else {
            // Otherwise each log is the version after a save, following the one before it
            pairs.push({ before: pairs[pairs.length - 1]?.log ?? null, log: sorted[i] });
        }
    }

    return pairs
        .map(({ log, before }) => ({
            log,
            before,
            fields: FIELDS.map((field) => ({
                key: field.key,
                label: field.label,
                before: valueOf(before, field),
                after: valueOf(log, field),
            })).filter((field) => !isSame(field.before, field.after)),
        }))
        .reverse();
}
