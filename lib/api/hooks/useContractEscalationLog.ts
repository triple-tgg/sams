import { useQuery } from "@tanstack/react-query";
import { getContractEscalationLog } from "../contract/escalationLog";

/** Escalation summary, applied rounds and upcoming rounds of one contract. */
export const useContractEscalationLog = (contractId: number | null | undefined, enabled = true) =>
    useQuery({
        queryKey: ["contractEscalationLog", contractId],
        queryFn: () => getContractEscalationLog(contractId as number),
        enabled: enabled && Boolean(contractId),
        select: (res) => res.responseData,
        staleTime: 60 * 1000,
    });
