'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/api/contract/mappingContractsV2.hooks';

/**
 * THF workflow actions (request revision / unlock, review, lock).
 * Success runs `onSuccess`; failure shows the API error and leaves the dialog open.
 * Lists are refetched either way, so the screen always reflects the server.
 */
export function useThfWorkflowMutation<TVariables>(options: {
  mutationFn: (variables: TVariables) => Promise<unknown>;
  errorMessage: string;
  onSuccess: (variables: TVariables) => void;
}) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: options.mutationFn,
    onSuccess: (_data, variables) => options.onSuccess(variables),
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error) ?? options.errorMessage);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['thfDocumentList'] });
      qc.invalidateQueries({ queryKey: ['flightList'] });
      qc.invalidateQueries({ queryKey: ['lineMaintenancesThf'] });
      qc.invalidateQueries({ queryKey: ['preInvoice'] });
    },
  });
}
