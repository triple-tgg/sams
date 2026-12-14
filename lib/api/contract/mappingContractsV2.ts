import axiosConfig from "@/lib/axios.config";
import type { ListDoneOrMappedRequest } from "@/lib/api/lineMaintenances/listDoneOrMapped";

export interface MappingContractsV2Request {
    lineMaintenanceIdLiist: number[];
    curencyType?: string;
    curencyRate?: number;
}

/**
 * Pre-Invoice generation can take well over the global 30s axios timeout (many THFs / long ranges).
 * Give this one request more time instead of changing the whole app.
 */
export const PRE_INVOICE_TIMEOUT_MS = 3 * 60 * 1000;

/** One THF as returned by PUT /lineMaintenances/mapping-contracts-v2. */
export interface MappingContractResultItem {
    lineMaintenanceId: number;
    thfNumber: string | null;
    /** The contract the invoice was created with (the first match). */
    contractNo: string | null;
    /** More than one contract matched; there is no way to choose one in the request yet. */
    isContractOverlap: boolean;
    contractOverlapList: { contractNo: string | null }[] | null;
}

const MAX_OVERLAP_WARNINGS = 5;

/** One sentence per THF whose contract the user should check. */
export function getContractOverlapWarnings(items: MappingContractResultItem[] | null | undefined): string[] {
    const overlapping = (items ?? []).filter((item) => item.isContractOverlap);
    const warnings = overlapping.slice(0, MAX_OVERLAP_WARNINGS).map((item) => {
        const label = item.thfNumber || `THF #${item.lineMaintenanceId}`;
        const used = item.contractNo || "-";
        const others = Array.from(new Set((item.contractOverlapList ?? []).map((c) => c.contractNo))).filter(
            (contractNo): contractNo is string => !!contractNo && contractNo !== item.contractNo,
        );
        return others.length
            ? `${label} used contract ${used}, but ${others.join(", ")} also matched.`
            : `${label} used contract ${used}, which matched more than once.`;
    });
    const hidden = overlapping.length - warnings.length;
    return hidden > 0 ? [...warnings, `And ${hidden} more THF.`] : warnings;
}

export const mapContractsV2 = async (data: MappingContractsV2Request) => {
    const res = await axiosConfig.put(
        "/lineMaintenances/mapping-contracts-v2",
        { lineMaintenanceIdLiist: data.lineMaintenanceIdLiist },
        { timeout: PRE_INVOICE_TIMEOUT_MS },
    );
    if (res.data?.message === "error") {
        throw new Error(res.data.error || "Failed to map contracts");
    }
    return res.data;
};

/** Create Invoice for every THF that matches the search; takes the same body as the THF DOCUMENT list. */
export const mapContractsCreateAll = async (data: ListDoneOrMappedRequest) => {
    const res = await axiosConfig.post("/lineMaintenances/mapping-contracts-create-all", data, {
        timeout: PRE_INVOICE_TIMEOUT_MS,
    });
    if (res.data?.message === "error") {
        throw new Error(res.data.error || "Failed to create invoices");
    }
    return res.data;
};
