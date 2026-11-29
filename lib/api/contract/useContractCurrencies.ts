"use client";
import { useQueries } from "@tanstack/react-query";
import { normalizeCurrency } from "@/lib/constants/currency";
import { getContractById } from "./getContractById";

export interface ContractCurrency {
    status: "loading" | "error" | "ready";
    /** "" until read, and when the contract has none. */
    code: string;
}

/**
 * Pre-check returns the contract but not its currency, so it is read from the contract detail.
 * Only for display: a failure never blocks the invoice.
 */
export function useContractCurrencies(contractIds: (number | null)[]) {
    const ids = Array.from(new Set(contractIds.filter((id): id is number => id !== null)));
    const results = useQueries({
        queries: ids.map((id) => ({
            // Shared with useContractById
            queryKey: ["contractById", id],
            queryFn: () => getContractById(id),
            retry: 1,
        })),
    });

    return (contractId: number | null): ContractCurrency => {
        const result = results[ids.findIndex((id) => id === contractId)];
        // No contract: there is no currency to show
        if (!result) return { status: "ready", code: "" };
        if (result.data?.message !== "error" && result.data?.responseData) {
            return { status: "ready", code: normalizeCurrency(result.data.responseData.currencyType) };
        }
        return { status: result.isPending ? "loading" : "error", code: "" };
    };
}
