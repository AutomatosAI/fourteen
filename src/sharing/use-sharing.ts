// The sharing switches through TanStack Query (api.ts). A change shows at once, the server's
// answer is kept, and a refused change goes back to what the server held and says why; Today and
// the boards are read again, since the switches move the person on and off the boards. The switches
// are the group on screen's (src/group/use-on-screen.ts): each group has its own.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { userMessage } from '../api/errors';
import { queryKeys } from '../api/query-keys';
import { useGroupClient } from '../group/use-on-screen';
import { logger } from '../lib/logger';
import { useToast } from '../ui';
import { readSharing, saveSharing } from './api';
import type { Sharing } from './schemas';

export function useSharing() {
  const { client, groupId } = useGroupClient();
  return useQuery({ queryKey: queryKeys.sharing(groupId), queryFn: () => readSharing(client) });
}

export function useSaveSharing() {
  const { client, groupId } = useGroupClient();
  const queryClient = useQueryClient();
  const toast = useToast();
  const key = queryKeys.sharing(groupId);
  return useMutation({
    mutationFn: (next: Sharing) => saveSharing(client, next),
    onMutate: async (next: Sharing) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<Sharing>(key);
      queryClient.setQueryData(key, next);
      return { before };
    },
    onSuccess: async (kept) => {
      queryClient.setQueryData(key, kept);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.boards(groupId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.today(groupId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.league(groupId) }),
      ]);
    },
    onError: (error, _next, context) => {
      logger.warn('[sharing] the switches were not saved', error);
      if (context?.before !== undefined) queryClient.setQueryData(key, context.before);
      toast.show(userMessage(error));
    },
  });
}
