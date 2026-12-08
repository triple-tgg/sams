import axiosConfig from "@/lib/axios.config";
import type { PreInvoiceRateFields } from "./invoiceApi";

// ── Request ──────────────────────────────────────────────
export interface ContractLogListRequest {
    contractNo: string;
    page: number;
    perPage: number;
}

// ── Response ─────────────────────────────────────────────
/** One saved version of the contract header. Date-time values are ISO strings. */
export interface ContractLog {
    id: number;
    contractId: number;
    action: string | null;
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
    domicileCountry: string | null;
    currencyType: string | null;
}

/** One rate set (pricing row) as saved with a contract log. `contractPricing` is the pricing row id. */
export interface ContractPricingLog extends PreInvoiceRateFields {
    id: number;
    action: string | null;
    contractPricing: number | null;
    contractId: number | null;
    contractLogId: number | null;
    disbursement: number | null;
    escalation: number | null;
    latePenalty: number | null;
    isDelete: boolean | null;
    createdDate: string | null;
    createdBy: string | null;
}

export interface ContractLogEntry {
    contractLog: ContractLog;
    contractPricingLogs: ContractPricingLog[] | null;
}

export interface ContractLogListResponse {
    message: string;
    responseData: ContractLogEntry[] | null;
    page: number;
    perPage: number;
    total: number;
    totalAll: number;
    error: string;
}

// ── API ──────────────────────────────────────────────────
export const getContractLogList = async (data: ContractLogListRequest): Promise<ContractLogListResponse> => {
    const response = await axiosConfig.post("/contract/contractLogList", data);
    return response.data;
};
