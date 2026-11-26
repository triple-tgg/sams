'use client';

import { useQuery } from '@tanstack/react-query';
import { getThfStatesApi } from '@/lib/api/lineMaintenances/thfRevision';

/** THF state master (GET /master/ThfStates) — resolves `thfStateId` to its code. */
export function useThfStates() {
  return useQuery({
    queryKey: ['thfStates'],
    queryFn: getThfStatesApi,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}
