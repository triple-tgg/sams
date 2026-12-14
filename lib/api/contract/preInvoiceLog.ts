import axiosConfig from "@/lib/axios.config";
import type { PreInvoiceRateFields } from "./invoiceApi";
import { readResponse } from "./preInvoiceUpdate";

/** One saved version of a pre-invoice, as returned by GET /contract/pre-invoice/log/byid/{preInvoiceId}. */
export interface PreInvoiceLog extends Partial<PreInvoiceRateFields> {
    id: number;
    action: string | null;
    preInvoiceId: number;
    mappingThfContractId: number | null;
    serviceTypeRoleId: number | null;
    activityDate: string | null;
    airlineCode: string | null;
    stationCode: string | null;
    flightNo: string | null;
    aircraftCode: string | null;
    acReg: string | null;
    flagCert: boolean | null;
    ataTime: string | null;
    atdTime: string | null;
    trTime: string | null;
    retentionFeeType: string | null;
    retentionFeeForContract: number | null;
    totalServicePrice: number | null;
    remark: string | null;
    standbyCounting: number | null;
    onCallCounting: number | null;
    preFlightCounting: number | null;
    weeklyCounting: number | null;
    nightStopCounting: number | null;
    additionalLaeMhHrCounting: number | null;
    additionalMechMhHrCounting: number | null;
    towingPerServiceCounting: number | null;
    marshallingCounting: number | null;
    engineOilQuadCounting: number | null;
    hydraulicFluidQuadCounting: number | null;
    createdDate: string | null;
    createdBy: string | null;
}

export const getPreInvoiceLogs = async (preInvoiceId: number): Promise<PreInvoiceLog[]> => {
    const res = await axiosConfig.get(`/contract/pre-invoice/log/byid/${preInvoiceId}`);
    return (readResponse(res.data, "Failed to load the overwrite log.") as PreInvoiceLog[] | null | undefined) ?? [];
};
