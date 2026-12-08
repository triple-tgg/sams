import axiosConfig from "@/lib/axios.config";

/** One rate field changed by an escalation round. */
export interface EscalationPriceChange {
    id: number;
    contractEscalationId: number;
    contractId: number;
    /** Pricing row (rate set) the field belongs to. */
    contractPricingId: number;
    /** Rate field name, e.g. "tsChkUnder2hrsCert". */
    fieldName: string;
    escalationPercentage: number | null;
    beforePrice: number | null;
    afterPrice: number | null;
    /** ISO date-time (UTC). */
    appliedAt: string | null;
}

/** A scheduled escalation round. Dates are "YYYY-MM-DD". */
export interface EscalationRoundInfo {
    id: number;
    escalationDate: string | null;
    /** e.g. "YEARLY" | "ADDITIONAL" */
    roundType: string | null;
    isApplied: boolean | null;
    appliedDate: string | null;
    appliedBy: string | null;
    priceChanges: EscalationPriceChange[] | null;
}

export interface EscalationRateSummary {
    contractPricingId: number;
    stationCodes: string[] | null;
    aircraftTypeCodes: string[] | null;
    escalationPercentage: number | null;
    roundsApplied: number | null;
    totalIncreasePercentage: number | null;
}

export interface ContractEscalationLog {
    contractId: number;
    roundsApplied: number | null;
    thisRound: EscalationRoundInfo | null;
    nextRound: EscalationRoundInfo | null;
    /** "YYYY-MM-DD"; only day and month matter (yearly). */
    yearlyDate: string | null;
    rates: EscalationRateSummary[] | null;
    escalationLog: EscalationRoundInfo[] | null;
    upcomingRounds: EscalationRoundInfo[] | null;
}

export interface ContractEscalationLogResponse {
    message: string;
    responseData: ContractEscalationLog | null;
    error: string;
}

export const getContractEscalationLog = async (contractId: number): Promise<ContractEscalationLogResponse> => {
    const response = await axiosConfig.get(`/contract/escalationLog/${contractId}`);
    return response.data;
};
