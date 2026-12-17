// The counting switch through TanStack Query (api.ts): a change shows at once on the person as the
// phone holds them (GET /v1/me), one at a time, and a refused change goes back to what it was and
// says why. Counting is the person's, not one group's, so the call names no group.

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { userMessage } from '../api/errors';
import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { logger } from '../lib/logger';
import type { Me } from '../onboarding/me';
import { useToast } from '../ui';
import { saveCounting } from './api';

export function useSaveCounting() {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const toast = useToast();
  const key = queryKeys.me();
  return useMutation({
    scope: { id: 'counting' },
    mutationFn: (on: boolean) => saveCounting(client, on),
    onMutate: async (on: boolean) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<Me>(key)?.counting;
      queryClient.setQueryData<Me>(key, (me) => (me === undefined ? me : { ...me, counting: on }));
      return { before };
    },
    onError: (error, _on, context) => {
      logger.warn('[counting] the switch was not saved', error);
      queryClient.setQueryData<Me>(key, (me) =>
        me === undefined ? me : { ...me, counting: context?.before },
      );
      toast.show(userMessage(error));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
