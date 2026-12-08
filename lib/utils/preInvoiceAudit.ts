import type {
    PreInvoiceContractPricing,
    PreInvoiceLineMaintenance,
    PreInvoicePricingLog,
    PreInvoiceRateFields,
} from "@/lib/api/contract/invoiceApi";
import type { MasterStatusItem } from "@/lib/api/lineMaintenances/thfRevision";
import type { ThfStatusSource } from "@/lib/utils/thfStatus";
import { formatUtcToLocalDisplay } from "@/lib/utils/flightDatetime";

export type AuditValue = string | number | boolean | null | undefined;

export const formatAuditValue = (value: AuditValue) => {
    if (value === null || value === undefined || value === "") return "-";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (typeof value === "number") return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
    return value;
};

/** "<local date time> · <user>" for a UTC timestamp, leaving out what is missing. */
export const formatAuditStamp = (date: string | null | undefined, by: string | null | undefined) =>
    [formatUtcToLocalDisplay(date), by].filter(Boolean).join(" · ");

/** Pre-Invoice rows carry status ids; resolve them to the codes the THF workflow rules use. */
export function getPreInvoiceThfStatus(
    lineMaintenance: Pick<PreInvoiceLineMaintenance, "mappingStatusId" | "thfStateId"> | null | undefined,
    mappingStatuses: MasterStatusItem[],
    thfStates: MasterStatusItem[],
): ThfStatusSource {
    const mappingCode = mappingStatuses.find((item) => item.id === lineMaintenance?.mappingStatusId)?.code;
    const stateCode = thfStates.find((item) => item.id === lineMaintenance?.thfStateId)?.code;
    return {
        mappingStatus: mappingCode?.toUpperCase() ?? null,
        state: stateCode?.toLowerCase() ?? null,
    };
}

type ContractOnlyField = "disbursement" | "escalation" | "latePenalty";
export type PricingField = keyof PreInvoiceRateFields | ContractOnlyField;

interface RateDefinition {
    key: PricingField;
    label: string;
}

/** Rate labels grouped as on the contract pricing form; also used by the contract change log. */
export const RATE_GROUPS: { title: string; rates: RateDefinition[] }[] = [
    {
        title: "Transit Checks - With Certificate",
        rates: [
            { key: "tsChkUnder2hrsCert", label: "<2hrs" },
            { key: "tsChk2to3hrsCert", label: "2-3hrs" },
            { key: "tsChk3to4hrsCert", label: "3-4hrs" },
            { key: "tsChk4to5hrsCert", label: "4-5hrs" },
            { key: "tsChk5to6hrsCert", label: "5-6hrs" },
            { key: "additionalFee6hrsPlusCert", label: "6+hrs" },
        ],
    },
    {
        title: "Transit Checks - Without Certificate",
        rates: [
            { key: "tsChkUnder2hrsNoCert", label: "<2hrs" },
            { key: "tsChk2to3hrsNoCert", label: "2-3hrs" },
            { key: "tsChk3to4hrsNoCert", label: "3-4hrs" },
            { key: "tsChk4to5hrsNoCert", label: "4-5hrs" },
            { key: "tsChk5to6hrsNoCert", label: "5-6hrs" },
            { key: "additionalFee6hrsPlusNoCert", label: "6+hrs" },
        ],
    },
    {
        title: "Transit Checks - Other",
        rates: [
            { key: "standbyEngineer", label: "Standby (Engineer)" },
            { key: "standbyMechanic", label: "Standby (Mechanic)" },
            { key: "onCallEngineer", label: "On-Call (Engineer)" },
            { key: "onCallMechanic", label: "On-Call (Mechanic)" },
        ],
    },
    {
        title: "Routine Checks",
        rates: [
            { key: "dailyCheck", label: "Daily" },
            { key: "preFlightCheck", label: "Pre-Flight" },
            { key: "weeklyCheck", label: "Weekly" },
            { key: "nightStop", label: "Night Stop" },
        ],
    },
    {
        title: "Labor",
        rates: [
            { key: "additionalLaeMhHr", label: "Additional LAE MH (per hr)" },
            { key: "additionalMechMhHr", label: "Additional Mech MH (per hr)" },
            { key: "complimentaryDefectLaeMh", label: "Complimentary Defect LAE (MH)" },
            { key: "complimentaryDefectMechMh", label: "Complimentary Defect Mechanic (MH)" },
        ],
    },
    {
        title: "Wheel Services",
        rates: [
            { key: "lhOrRhNoseWheelRpl", label: "LH or RH Nose Wheel Rpl" },
            { key: "lhAndRhNoseWheelRpl", label: "LH & RH Nose Wheel Rpl" },
            { key: "mainWheelRpl", label: "Main Wheel Rpl" },
            { key: "twoMwRplNoReposition", label: "2 MW Rpl (No Repos)" },
            { key: "twoMwRplReposition", label: "2 MW Rpl (Repos)" },
            { key: "brakeRpl", label: "Brake Rpl" },
        ],
    },
    {
        title: "Ground Services",
        rates: [
            { key: "towingPerService", label: "Towing (per service)" },
            { key: "storageFeeMonth", label: "Storage Fee (per Sq.M./month)" },
            { key: "storageHandlingFee", label: "Storage Handling Fee" },
            { key: "maintStepHr", label: "Maint Step (per hr)" },
            { key: "marshalling", label: "Marshalling" },
        ],
    },
    {
        title: "Fluids & Nitrogen",
        rates: [
            { key: "engineOilQuad", label: "Engine Oil (per qt)" },
            { key: "hydraulicFluidQuad", label: "Hydraulic Fluid (per qt)" },
            { key: "lowPressureN2", label: "Low Pressure N2" },
            { key: "highPressureN2", label: "High Pressure N2" },
        ],
    },
    {
        title: "Other Charges",
        rates: [
            { key: "defectRectificationTools", label: "Defect Rectification Tools (%)" },
            { key: "materialHandlingFee", label: "Material Handling Fee (%)" },
            { key: "escalation", label: "Escalation (% per year)" },
            { key: "disbursement", label: "Disbursement (%)" },
            { key: "latePenalty", label: "Late Penalty (%)" },
            { key: "retentionFee", label: "Retention Fee" },
        ],
    },
];

const CONTRACT_ONLY_FIELDS: PricingField[] = ["disbursement", "escalation", "latePenalty"];

export interface PricingRow {
    key: PricingField;
    label: string;
    contract: number | null;
    /** One cell per log, oldest first. `changed` = differs from the contract pricing. */
    logs: { value: number | null; changed: boolean }[];
}

export interface PricingGroup {
    title: string;
    rows: PricingRow[];
}

/**
 * Contract pricing next to each pre-invoice pricing log, oldest log first.
 * Rates that have no value anywhere are left out.
 */
export function buildPricingComparison(
    contractPricing: PreInvoiceContractPricing | null | undefined,
    pricingLogs: PreInvoicePricingLog[] | null | undefined,
): { logs: PreInvoicePricingLog[]; groups: PricingGroup[] } {
    const logs = [...(pricingLogs ?? [])].sort(
        (a, b) => (a.createdDate ?? "").localeCompare(b.createdDate ?? "") || a.id - b.id,
    );

    const groups = RATE_GROUPS.map(({ title, rates }) => ({
        title,
        rows: rates
            .map(({ key, label }): PricingRow => {
                const contract = contractPricing?.[key] ?? null;
                const isContractOnly = CONTRACT_ONLY_FIELDS.includes(key);
                return {
                    key,
                    label,
                    contract,
                    logs: logs.map((log) => {
                        const value = isContractOnly ? null : log[key as keyof PreInvoiceRateFields] ?? null;
                        return { value, changed: !isContractOnly && Boolean(contractPricing) && value !== contract };
                    }),
                };
            })
            .filter((row) => row.contract !== null || row.logs.some((cell) => cell.value !== null)),
    })).filter((group) => group.rows.length > 0);

    return { logs, groups };
}

/** Positions of the logs to show, newest first; `limit` null shows them all. */
export function getVisibleLogIndexes(logCount: number, limit: number | null): number[] {
    const newestFirst = Array.from({ length: logCount }, (_, index) => logCount - 1 - index);
    return limit === null ? newestFirst : newestFirst.slice(0, limit);
}

const differs = (row: PricingRow) => row.logs.some((cell) => cell.changed);

/** How many rates in the group differ from the contract pricing in any log. */
export const countChangedRates = (group: PricingGroup) => group.rows.filter(differs).length;

/** How many rates differ only in logs that are not shown, so nothing on screen is highlighted for them. */
export const countHiddenChangedRates = (groups: PricingGroup[], visibleIndexes: number[]) =>
    groups
        .flatMap((group) => group.rows)
        .filter((row) => differs(row) && !visibleIndexes.some((index) => row.logs[index]?.changed)).length;
