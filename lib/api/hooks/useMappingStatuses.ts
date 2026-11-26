'use client';

import { useQuery } from '@tanstack/react-query';
import { getMappingStatusesApi } from '@/lib/api/lineMaintenances/thfRevision';

/** Mapping status master (GET /master/MappingStatuses) — resolves `mappingStatusId` to its code. */
export function useMappingStatuses() {
  return useQuery({
    queryKey: ['mappingStatuses'],
    queryFn: getMappingStatusesApi,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}
