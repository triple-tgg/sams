import { useInfiniteQuery } from "@tanstack/react-query";
import { getContractLogList, type ContractLogEntry } from "../contract/contractLog";

const PER_PAGE = 20;

/**
 * Change log of one contract, loaded a page at a time ("Load older").
 * Pages are kept together so each entry can be compared with the one saved before it.
 */
export const useContractLog = (contractNo: string) =>
    useInfiniteQuery({
        queryKey: ["contractLog", contractNo],
        queryFn: ({ pageParam }) => getContractLogList({ contractNo, page: pageParam, perPage: PER_PAGE }),
        initialPageParam: 1,
        getNextPageParam: (lastPage, allPages) => {
            const loaded = allPages.reduce((sum, p) => sum + (p.responseData?.length ?? 0), 0);
            const total = lastPage.total ?? 0;
            return (lastPage.responseData?.length ?? 0) > 0 && loaded < total ? allPages.length + 1 : undefined;
        },
        enabled: Boolean(contractNo),
        select: (data) => ({
            entries: data.pages.flatMap((p) => p.responseData ?? []) as ContractLogEntry[],
            total: data.pages[data.pages.length - 1]?.total ?? 0,
        }),
    });
