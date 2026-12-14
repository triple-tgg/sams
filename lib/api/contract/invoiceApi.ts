import axiosConfig from "@/lib/axios.config";
import dayjs from "dayjs";
import "@/lib/dayjs";
import type { AcTypeObj, StationObj } from "@/lib/api/flight/filghtlist.interface";

// ── Request ──────────────────────────────────────────────
export interface PreInvoiceRequest {
    dateStart: string;   // "2026-02-15"
    dateEnd: string;     // "2026-02-16"
    airlineCode: string; // optional – send "" if not selected
    stationCodeList: string[];       // optional – send [] if not selected
    airCraftTypeCodeList: string[];  // optional – send [] if not selected
    currencyType: string;            // e.g. "USD" | "THB" | ""
}

export interface InvoiceRequest extends Omit<PreInvoiceRequest, "currencyType"> {
    thfNumber?: string;
    /** Mapping status codes; only the THF DOCUMENT list uses them. */
    mappingStatusList?: string[];
    currencyType?: string;
}

// ── Pre-Invoice Response ─────────────────────────────────
// Follows the backend Swagger (ReportPreInvoice); date-time values are ISO strings.
export interface AirlineObj {
    id: number;
    code: string | null;
    carrierCode?: string | null;
    name: string | null;
    description: string | null;
    isdelete: boolean | null;
    createddate: string | null;
    createdby: string | null;
    updateddate: string | null;
    updatedby: string | null;
    colorForeground: string | null;
    colorBackground: string | null;
    emailTo: string | null;
    emailCc: string | null;
}

export interface PreInvoiceRetentionFeeItem {
    contractNo: string | null;
    retentionFee: number | null;
}

export type DraftInvoiceRetentionFeeItem = PreInvoiceRetentionFeeItem;

export interface PreInvoiceMappingThfContract {
    id: number;
    lineMaintenancesId: number;
    contractId: number;
    contractPricingId: number;
    createdDate: string | null;
    createdBy: string | null;
}

export interface PreInvoiceLineMaintenance {
    id: number;
    flightInfosId: number;
    flightsId: number;
    thfNumber: string | null;
    mappingStatusId: number | null;
    serviceTypeRoleId?: number | null;
    thfStateId: number | null;
    flightDeletedStateId: number | null;
    revisionCategory: string | null;
    revisionReason: string | null;
    revisionRequestedBy: string | null;
    revisionRequestedAt: string | null;
    unlockReason: string | null;
    unlockRequestedAt: string | null;
    unlockReviewerNote: string | null;
    unlockReviewedBy: string | null;
    unlockReviewedAt: string | null;
    revisionCount: number;
    isPersonnels: boolean | null;
    isAdditionalDefect: boolean | null;
    isFluidServicing: boolean | null;
    isFlightDeck: boolean | null;
    isAircraftTowing: boolean | null;
    createdDate: string | null;
    createdBy: string | null;
    updatedDate: string | null;
    updatedBy: string | null;
    rampFuel: number | null;
    rampFuelUnit: string | null;
    actualUplift: number | null;
}

/** Flight behind the THF. Note the API casing: `arrivalStadate`, `departureStddate` (lower-case "d"). */
export interface PreInvoiceFlight {
    id: number;
    flightInfoId: number | null;
    airlinesId: number | null;
    stationId: number | null;
    acReg: string | null;
    acTypeId: number | null;
    arrivalFlightNo: string | null;
    arrivalStadate: string | null;
    arrivalAtadate: string | null;
    departureFlightNo: string | null;
    departureStddate: string | null;
    departureAtddate: string | null;
    bayNo: string | null;
    statusId: number | null;
    note: string | null;
    routeForm: string | null;
    routeTo: string | null;
    datasource: string | null;
    isDelete: boolean | null;
    createdDate: string | null;
    createdBy: string | null;
    updatedDate: string | null;
    updatedBy: string | null;
    csId: string | null;
    mechId: string | null;
    etaDate: string | null;
    maintenanceStatusId: number | null;
    series: string | null;
    engineCode: string | null;
    stationObj: StationObj | null;
    airlineObj: AirlineObj | null;
    acTypeObj: AcTypeObj | null;
}

/** Rate columns shared by the contract pricing and the pre-invoice pricing records. */
export interface PreInvoiceRateFields {
    tsChkUnder2hrsCert: number | null;
    tsChk2to3hrsCert: number | null;
    tsChk3to4hrsCert: number | null;
    tsChk4to5hrsCert: number | null;
    tsChk5to6hrsCert: number | null;
    additionalFee6hrsPlusCert: number | null;
    tsChkUnder2hrsNoCert: number | null;
    tsChk2to3hrsNoCert: number | null;
    tsChk3to4hrsNoCert: number | null;
    tsChk4to5hrsNoCert: number | null;
    tsChk5to6hrsNoCert: number | null;
    additionalFee6hrsPlusNoCert: number | null;
    standbyEngineer: number | null;
    standbyMechanic: number | null;
    onCallEngineer: number | null;
    onCallMechanic: number | null;
    dailyCheck: number | null;
    preFlightCheck: number | null;
    weeklyCheck: number | null;
    nightStop: number | null;
    additionalLaeMhHr: number | null;
    additionalMechMhHr: number | null;
    complimentaryDefectLaeMh: number | null;
    complimentaryDefectMechMh: number | null;
    retentionFee: number | null;
    lhOrRhNoseWheelRpl: number | null;
    lhAndRhNoseWheelRpl: number | null;
    mainWheelRpl: number | null;
    twoMwRplNoReposition: number | null;
    twoMwRplReposition: number | null;
    brakeRpl: number | null;
    towingPerService: number | null;
    storageFeeMonth: number | null;
    storageHandlingFee: number | null;
    maintStepHr: number | null;
    marshalling: number | null;
    engineOilQuad: number | null;
    hydraulicFluidQuad: number | null;
    lowPressureN2: number | null;
    highPressureN2: number | null;
    defectRectificationTools: number | null;
    materialHandlingFee: number | null;
}

export interface PreInvoicePricingLog extends PreInvoiceRateFields {
    id: number;
    preInvoicePricingId: number;
    preInvoiceId: number;
    pricingId: number;
    contractId: number;
    isDelete: boolean | null;
    createdDate: string | null;
    createdBy: string | null;
}

export interface PreInvoicePricing extends PreInvoiceRateFields {
    id: number;
    preInvoiceId: number;
    pricingId: number;
    contractId: number;
    isDelete: boolean | null;
    createdDate: string | null;
    createdBy: string | null;
    updatedDate: string | null;
    updatedBy: string | null;
}

export interface PreInvoiceContractPricing extends PreInvoiceRateFields {
    id: number;
    contractId: number;
    disbursement: number | null;
    escalation: number | null;
    latePenalty: number | null;
    isDelete: boolean | null;
    createdDate: string | null;
    createdBy: string | null;
    updatedDate: string | null;
    updatedBy: string | null;
}

export interface PreInvoiceContract {
    id: number;
    contractNo: string | null;
    airlineId: number | null;
    effectiveFrom: string | null;
    validFrom: string | null;
    expiresOn: string | null;
    escalationDate: string | null;
    lastEscalationAppliedDate: string | null;
    isNoExpiryDate: boolean | null;
    creditTerms: string | null;
    retentionFeeType: string | null;
    retentionFee: number | null;
    statusId: number | null;
    contractTypeId: number | null;
    isDelete: boolean | null;
    createdDate: string | null;
    createdBy: string | null;
    updatedDate: string | null;
    updatedBy: string | null;
    domicileCountry: string | null;
    currencyType: string | null;
}

export interface PreInvoiceItem {
    activityDate: string | null;
    airlineObj: AirlineObj | null;
    mappingThfContractObj: PreInvoiceMappingThfContract | null;
    lineMaintenanceObj: PreInvoiceLineMaintenance | null;
    /** Optional: older backend builds do not send it. */
    flightObj?: PreInvoiceFlight | null;
    preInvoicePricingObj: PreInvoicePricing | null;
    preInvoicePricingLogList: PreInvoicePricingLog[] | null;
    contractPricingObj: PreInvoiceContractPricing | null;
    contractObj: PreInvoiceContract | null;
    stationCode: string | null;
    currencyType: string | null;
    retentionFeeObj?: PreInvoiceRetentionFeeItem[] | null;
    /** Engineer / Mechanic used for the Standby and On-Call rates; null on invoices created before the role existed. */
    serviceTypeRoleId?: number | null;
    serviceTypeRoleName?: string | null;
    flightNo: string | null;
    aircraftCode: string | null;
    acReg: string | null;
    flagCert: boolean | null;
    ataTime: string | null;
    atdTime: string | null;
    trTime: string | null; // "HH:MM"
    // Transit Checks – with cert
    tsChkUnder2hrsCert: number | null;
    tsChk2to3hrsCert: number | null;
    tsChk3to4hrsCert: number | null;
    tsChk4to5hrsCert: number | null;
    tsChk5to6hrsCert: number | null;
    additionalFee6hrsPlusCert: number | null;
    // Transit Checks – without cert
    tsChkUnder2hrsNoCert: number | null;
    tsChk2to3hrsNoCert: number | null;
    tsChk3to4hrsNoCert: number | null;
    tsChk4to5hrsNoCert: number | null;
    tsChk5to6hrsNoCert: number | null;
    additionalFee6hrsPlusNoCert: number | null;
    // Other checks
    standbyEngineer: number | null;
    standbyMechanic: number | null;
    onCallEngineer: number | null;
    onCallMechanic: number | null;
    preFlightCheck: number | null;
    weeklyCheck: number | null;
    nightStop: number | null;
    // Labor
    additionalLaeMhHr: number | null;
    additionalMechMhHr: number | null;
    // Ground
    towingPerService: number | null;
    marshalling: number | null;
    // Fluids
    engineOilQuad: number | null;
    hydraulicFluidQuad: number | null;
    // Total
    totalServicePrice: number | null;
    remark: string | null;
}

/** Currency label for a set of invoice rows, e.g. "USD"; joins with " / " when rows differ, falls back to fallbackCurrency when rows have null currencyType. */
export const getInvoiceCurrency = (
    items: { currencyType: string | null }[],
    fallbackCurrency?: string | null
): string => {
    const fromItems = Array.from(new Set(items.map((i) => i.currencyType?.trim()).filter(Boolean))).join(" / ");
    return fromItems || (fallbackCurrency?.trim() ?? "");
};

export interface PreInvoiceResponse {
    message: string;
    responseData: PreInvoiceItem[];
    error: string;
}

// ── Draft-Invoice Response ───────────────────────────────
export interface DraftInvoiceItem {
    item: number;
    currencyType: string | null;
    retentionFeeObj?: DraftInvoiceRetentionFeeItem[] | null;
    descrition: string; // note: API typo preserved
    quantity: number;
    unitPrice: number;
    amount: number;
}

export interface DraftInvoiceResponse {
    message: string;
    responseData: DraftInvoiceItem[];
    error: string;
}

// ── API Functions ────────────────────────────────────────
const buildInvoicePayload = (data: InvoiceRequest): PreInvoiceRequest => ({
    dateStart: data.dateStart ? dayjs(data.dateStart).startOf('day').utc().format() : data.dateStart,
    dateEnd: data.dateEnd ? dayjs(data.dateEnd).endOf('day').utc().format() : data.dateEnd,
    airlineCode: data.airlineCode ?? "",
    stationCodeList: data.stationCodeList ?? [],
    airCraftTypeCodeList: data.airCraftTypeCodeList ?? [],
    currencyType: data.currencyType ?? "",
});

export const getPreInvoice = async (data: InvoiceRequest): Promise<PreInvoiceResponse> => {
    try {
        const utcParams = buildInvoicePayload(data);
        console.log("Fetching pre-invoice with:", utcParams);
        const response = await axiosConfig.post("/contract/pre-invoice", utcParams);
        console.log("Pre-invoice response:", response.data);
        return response.data;
    } catch (error) {
        console.error("Get pre-invoice error:", error);
        throw error;
    }
};

export const getDraftInvoice = async (data: InvoiceRequest): Promise<DraftInvoiceResponse> => {
    try {
        const utcParams = buildInvoicePayload(data);
        console.log("Fetching draft-invoice with:", utcParams);
        const response = await axiosConfig.post("/contract/draft-invoice", utcParams);
        console.log("Draft-invoice response:", response.data);
        return response.data;
    } catch (error) {
        console.error("Get draft-invoice error:", error);
        throw error;
    }
};
