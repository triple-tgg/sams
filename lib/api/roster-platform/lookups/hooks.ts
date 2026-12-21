import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getReasonCodes, searchRoster } from "./api";

export const useReasonCodes = (context: string, enabled = true) =>
  useQuery({
    queryKey: ["roster", "reason-codes", context],
    queryFn: () => getReasonCodes(context),
    staleTime: 60 * 60 * 1000,
    enabled,
  });

export const useRosterSearch = (q: string) =>
  useQuery({
    queryKey: ["roster", "search", q],
    queryFn: () => searchRoster(q),
    enabled: q.trim().length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  });
