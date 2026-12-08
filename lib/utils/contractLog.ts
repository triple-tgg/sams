import type { ContractLog, ContractLogEntry, ContractPricingLog } from "@/lib/api/contract/contractLog";
import { RATE_GROUPS, type PricingField } from "@/lib/utils/preInvoiceAudit";

export type LogValue = string | number | boolean | null | undefined;

/** Lookups that turn ids into names; a missing id shows as `#<id>`. */
export interface ContractLogLookups {
    airlines: Map<number, string>;
    statuses: Map<number, string>;
    contractTypes: Map<number, string>;
}

export interface FieldChange {
    key: string;
    label: string;
    before: LogValue;
    after: LogValue;
    /** false when the value is the same as before (kept only in "all values" mode). */
    changed: boolean;
}

export interface PricingChange {
    /** Pricing row id (`contractPricing`), or null when the log does not say. */
    pricingId: number | null;
    /** "added" = only in the after version, "removed" = only in the before version. */
    status: "changed" | "added" | "removed";
    fields: FieldChange[];
}

/**
 * One save of the contract. The backend writes each save as a pair of logs at the same time:
 * action "old" (values before the save) and action "new" (values after it).
 */
export interface ContractLogEvent {
    /** The log that holds the values after the save (the "new" log, or the only log of the event). */
    after: ContractLogEntry;
    /** The values before the save, or null when there are none (first version, or not loaded yet). */
    before: ContractLogEntry | null;
    kind: "updated" | "created" | "other";
    contractFields: FieldChange[];
    pricing: PricingChange[];
}

type ContractField = {
    key: keyof ContractLog;
    label: string;
    kind?: "date" | "airline" | "status" | "contractType";
};

const CONTRACT_FIELDS: ContractField[] = [
    { key: "contractNo", label: "Contract No." },
    { key: "contractTypeId", label: "Contract Type", kind: "contractType" },
    { key: "airlineId", label: "Customer Airline", kind: "airline" },
    { key: "statusId", label: "Status", kind: "status" },
    { key: "effectiveFrom", label: "Effective From", kind: "date" },
    { key: "validFrom", label: "Valid From", kind: "date" },
    { key: "expiresOn", label: "Expires On", kind: "date" },
    { key: "isNoExpiryDate", label: "No Expiry Date" },
    { key: "escalationDate", label: "Escalation Date", kind: "date" },
    { key: "lastEscalationAppliedDate", label: "Last Escalation Applied", kind: "date" },
    { key: "creditTerms", label: "Credit Terms" },
    { key: "currencyType", label: "Currency" },
    { key: "domicileCountry", label: "Domicile Country" },
    { key: "retentionFeeType", label: "Retention Fee Type" },
    { key: "retentionFee", label: "Retention Fee" },
    { key: "isDelete", label: "Deleted" },
];

const PRICING_FIELDS: { key: PricingField; label: string }[] = RATE_GROUPS.flatMap((group) =>
    group.rates.map((rate) => ({ key: rate.key, label: `${group.title} · ${rate.label}` })),
);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Contract dates are calendar dates: show the date part as saved ("01-Jan-2026"). */
const formatDate = (iso: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!match) return iso;
    return `${match[3]}-${MONTHS[Number(match[2]) - 1]}-${match[1]}`;
};

const lookupName = (map: Map<number, string>, id: LogValue) =>
    typeof id === "number" ? map.get(id) ?? `#${id}` : id;

const displayContractValue = (field: ContractField, value: LogValue, lookups: ContractLogLookups): LogValue => {
    if (value === null || value === undefined || value === "") return null;
    switch (field.kind) {
        case "date":
            return typeof value === "string" ? formatDate(value) : value;
        case "airline":
            return lookupName(lookups.airlines, value);
        case "status":
            return lookupName(lookups.statuses, value);
        case "contractType":
            return lookupName(lookups.contractTypes, value);
        default:
            return value;
    }
};

const sameValue = (a: LogValue, b: LogValue) => (a ?? null) === (b ?? null);
const actionOf = (entry: ContractLogEntry) => (entry.contractLog.action ?? "").trim().toLowerCase();

/** Oldest first; ties broken by id so an "old" log comes before its "new" log. */
const sortOldestFirst = (entries: ContractLogEntry[]) =>
    [...entries].sort(
        (a, b) =>
            (a.contractLog.createdDate ?? "").localeCompare(b.contractLog.createdDate ?? "") ||
            a.contractLog.id - b.contractLog.id,
    );

/** Groups logs into saves: an "old" log directly followed by a "new" log is one save. */
export function groupContractLogEvents(entries: ContractLogEntry[]): { after: ContractLogEntry; before: ContractLogEntry | null; kind: ContractLogEvent["kind"] }[] {
    const sorted = sortOldestFirst(entries);
    const events: { after: ContractLogEntry; before: ContractLogEntry | null; kind: ContractLogEvent["kind"] }[] = [];

    for (let i = 0; i < sorted.length; i++) {
        const current = sorted[i];
        const next = sorted[i + 1];
        const action = actionOf(current);

        if (action === "old" && next && actionOf(next) === "new") {
            events.push({ before: current, after: next, kind: "updated" });
            i++;
        } else if (action === "new") {
            // A "new" log with no "old" before it: the first version of the contract
            events.push({ before: null, after: current, kind: "created" });
        } else {
            // Any other action: compare with the state after the previous save
            events.push({ before: events[events.length - 1]?.after ?? null, after: current, kind: "other" });
        }
    }
    return events;
}

const comparePricing = (
    after: ContractPricingLog[],
    before: ContractPricingLog[] | null,
    includeUnchanged: boolean,
): PricingChange[] => {
    // Match the same rate set by its pricing row id; fall back to position when the id is missing
    const findBefore = (log: ContractPricingLog, index: number) =>
        before
            ? log.contractPricing !== null
                ? before.find((p) => p.contractPricing === log.contractPricing) ?? null
                : before[index] ?? null
            : null;

    // compare: before vs after of the same rate set. Otherwise one side only (added / removed / first
    // version), where zero rates are left out unless all values are asked for, to keep the list short.
    const valuesOf = (current: ContractPricingLog | null, prior: ContractPricingLog | null, compare: boolean) =>
        PRICING_FIELDS.map(({ key, label }) => {
            const a = current ? current[key] ?? null : null;
            const b = prior ? prior[key] ?? null : null;
            return { key, label, before: b, after: a, changed: compare ? !sameValue(b, a) : true };
        }).filter((f) => {
            const value = compare ? f.after ?? f.before : current ? f.after : f.before;
            if (value === null || value === undefined) return false;
            if (includeUnchanged) return true;
            return compare ? f.changed : value !== 0;
        });

    const changes: PricingChange[] = after.map((log, index) => {
        const prior = findBefore(log, index);
        const status = before && !prior ? "added" : "changed";
        return { pricingId: log.contractPricing, status, fields: valuesOf(log, prior, Boolean(before) && Boolean(prior)) };
    });

    // Rate sets that were in the before version but are gone after the save
    const removed: PricingChange[] = (before ?? [])
        .filter((p, index) =>
            p.contractPricing !== null
                ? !after.some((a) => a.contractPricing === p.contractPricing)
                : index >= after.length,
        )
        .map((p) => ({ pricingId: p.contractPricing, status: "removed", fields: valuesOf(null, p, false) }));

    return [...changes, ...removed].filter((p) => includeUnchanged || p.status !== "changed" || p.fields.length > 0);
};

/**
 * Saves of the contract, newest first, each with what changed in it.
 * `includeUnchanged` keeps fields that did not change, for an "all values" view.
 */
export function buildContractLogEvents(
    entries: ContractLogEntry[],
    lookups: ContractLogLookups,
    includeUnchanged = false,
): ContractLogEvent[] {
    return groupContractLogEvents(entries)
        .map(({ after, before, kind }) => {
            const contractFields = CONTRACT_FIELDS.map((field) => {
                const a = displayContractValue(field, after.contractLog[field.key], lookups);
                const b = before ? displayContractValue(field, before.contractLog[field.key], lookups) : null;
                return { key: field.key, label: field.label, before: b, after: a, changed: before ? !sameValue(b, a) : true };
            }).filter((f) => (includeUnchanged || f.changed) && (f.before !== null || f.after !== null));

            return {
                after,
                before,
                kind,
                contractFields,
                pricing: comparePricing(after.contractPricingLogs ?? [], before ? before.contractPricingLogs ?? [] : null, includeUnchanged),
            };
        })
        .reverse();
}
