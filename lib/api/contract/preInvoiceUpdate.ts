import axiosConfig from "@/lib/axios.config";
import { readLatestThf } from "@/lib/api/lineMaintenances/readLatestThf";
import { getThfStatus } from "@/lib/utils/thfStatus";
import type { PreInvoiceItem } from "./invoiceApi";

/** Amounts that make up the service price and can be edited. */
export const PRE_INVOICE_PRICE_FIELDS = [
    "tsChkUnder2hrsCert",
    "tsChk2to3hrsCert",
    "tsChk3to4hrsCert",
    "tsChk4to5hrsCert",
    "tsChk5to6hrsCert",
    "additionalFee6hrsPlusCert",
    "tsChkUnder2hrsNoCert",
    "tsChk2to3hrsNoCert",
    "tsChk3to4hrsNoCert",
    "tsChk4to5hrsNoCert",
    "tsChk5to6hrsNoCert",
    "additionalFee6hrsPlusNoCert",
    "standbyEngineer",
    "standbyMechanic",
    "onCallEngineer",
    "onCallMechanic",
    "preFlightCheck",
    "weeklyCheck",
    "nightStop",
    "additionalLaeMhHr",
    "additionalMechMhHr",
    "towingPerService",
    "marshalling",
    "engineOilQuad",
    "hydraulicFluidQuad",
] as const;

export type PreInvoicePriceField = (typeof PRE_INVOICE_PRICE_FIELDS)[number];
export type PreInvoicePrices = Record<PreInvoicePriceField, number | null>;
/** Text typed by the user, per price. */
export type PreInvoicePriceInputs = Record<PreInvoicePriceField, string>;

/** The API stores every other price as a whole number. */
const DECIMAL_FIELDS: PreInvoicePriceField[] = [
    "additionalLaeMhHr",
    "additionalMechMhHr",
    "engineOilQuad",
    "hydraulicFluidQuad",
];

/** The rest of the update body: sent back exactly as it was read. */
const UNCHANGED_FIELDS = [
    "id",
    "serviceTypeRoleId",
    "activityDate",
    "airlineCode",
    "stationCode",
    "flightNo",
    "aircraftCode",
    "acReg",
    "flagCert",
    "ataTime",
    "atdTime",
    "trTime",
    "complimentaryDefectLaeMh",
    "complimentaryDefectMechMh",
    "retentionFee",
    "retentionFeeType",
    "retentionFeeForContract",
    "remark",
    "standbyCounting",
    "onCallCounting",
    "preFlightCounting",
    "weeklyCounting",
    "nightStopCounting",
    "additionalLaeMhHrCounting",
    "additionalMechMhHrCounting",
    "towingPerServiceCounting",
    "marshallingCounting",
    "engineOilQuadCounting",
    "hydraulicFluidQuadCounting",
] as const;

/** A stored pre-invoice, as returned by GET /contract/pre-invoice/byid/{id}. */
export type PreInvoiceRecord = PreInvoicePrices &
    Record<Exclude<(typeof UNCHANGED_FIELDS)[number], "id">, unknown> & {
        id: number;
        mappingThfContractId: number;
        totalServicePrice: number | null;
    };

/** The list rows carry no id of their own; their pricing record does. */
export const getPreInvoiceId = (
    inv: Pick<PreInvoiceItem, "preInvoicePricingObj" | "preInvoicePricingLogList"> | null | undefined,
): number | null => inv?.preInvoicePricingObj?.preInvoiceId || inv?.preInvoicePricingLogList?.[0]?.preInvoiceId || null;

/** Why the typed price can't be saved, or null. Empty means no price. */
export const getPriceError = (field: PreInvoicePriceField, text: string): string | null => {
    const value = text.trim();
    if (!value) return null;
    if (DECIMAL_FIELDS.includes(field)) {
        return /^\d+(\.\d{1,2})?$/.test(value) ? null : "Enter a number with up to 2 decimals";
    }
    return /^\d+$/.test(value) ? null : "Enter a whole number";
};

export const toPriceInputs = (record: PreInvoiceRecord): PreInvoicePriceInputs =>
    Object.fromEntries(
        PRE_INVOICE_PRICE_FIELDS.map((field) => [field, record[field]?.toString() ?? ""]),
    ) as PreInvoicePriceInputs;

const toPrice = (text: string) => (text.trim() ? Number(text) : null);

/** Prices the user really changed; leaving a price empty or writing it differently ("5.0") is no change. */
export const getChangedPrices = (record: PreInvoiceRecord, inputs: PreInvoicePriceInputs): Partial<PreInvoicePrices> =>
    Object.fromEntries(
        PRE_INVOICE_PRICE_FIELDS.map((field) => [field, toPrice(inputs[field])] as const).filter(
            ([field, price]) => price !== (record[field] ?? null),
        ),
    );

/** The stored total moved by the difference of the changed prices. */
export const getUpdatedTotal = (record: PreInvoiceRecord, changes: Partial<PreInvoicePrices>) => {
    const difference = PRE_INVOICE_PRICE_FIELDS.reduce(
        (sum, field) => (field in changes ? sum + (changes[field] ?? 0) - (record[field] ?? 0) : sum),
        0,
    );
    return Math.round(((record.totalServicePrice ?? 0) + difference) * 100) / 100;
};

/** POST body: the stored pre-invoice with only the changed prices and the total replaced. */
export const buildPreInvoiceUpdate = (record: PreInvoiceRecord, changes: Partial<PreInvoicePrices>) => ({
    ...Object.fromEntries(
        [...UNCHANGED_FIELDS, ...PRE_INVOICE_PRICE_FIELDS].map((field) => [field, record[field] ?? null]),
    ),
    ...changes,
    totalServicePrice: getUpdatedTotal(record, changes),
});

export const readResponse = (data: { message?: string; error?: string; responseData?: unknown }, fallback: string) => {
    if (data?.message === "error") throw new Error(data.error || fallback);
    return data?.responseData;
};

/** Reads the stored pre-invoice; fails unless it is the one behind the row. */
export const getPreInvoiceRecord = async (id: number, mappingThfContractId?: number | null): Promise<PreInvoiceRecord> => {
    const res = await axiosConfig.get(`/contract/pre-invoice/byid/${id}`);
    const record = readResponse(res.data, "Failed to load the pre-invoice.") as PreInvoiceRecord | null | undefined;
    if (record?.id !== id || (mappingThfContractId && record.mappingThfContractId !== mappingThfContractId)) {
        throw new Error("The pre-invoice could not be found. Please search again.");
    }
    return record;
};

/** Saves the changed prices. The THF is re-read first, because it may have been locked since the list was loaded. */
export const updatePreInvoicePrices = async (
    record: PreInvoiceRecord,
    changes: Partial<PreInvoicePrices>,
    thf: { lineMaintenancesId: number; thfNumber?: string | null },
) => {
    const latest = await readLatestThf(thf);
    if (latest && getThfStatus(latest).isLocked) {
        throw new Error("This THF is locked. Its prices can no longer be edited.");
    }
    const res = await axiosConfig.post("/contract/pre-invoice/update", buildPreInvoiceUpdate(record, changes));
    return readResponse(res.data, "Failed to update the prices.");
};
