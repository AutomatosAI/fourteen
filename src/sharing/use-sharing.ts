// The sharing switches through TanStack Query (api.ts). A change shows at once, the server's
// answer is kept, and a refused change goes back to what the server held and says why; Today and
// the boards are read again, since the switches move the person on and off the boards. The switches
// are the group on screen's (src/group/use-on-screen.ts): each group has its own.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ApiClient } from '../api/client';
import { userMessage } from '../api/errors';
import { queryKeys } from '../api/query-keys';
import { isMoreRefusal } from '../consent/MoreFirst';
import { useGroupClient } from '../group/use-on-screen';
import { logger } from '../lib/logger';
import { liveNow } from '../session/generation';
import { useToast } from '../ui';
import { readSharing, saveSharing, saveTellOnStart } from './api';
import type { Sharing } from './schemas';

export function useSharing() {
  const { client, groupId } = useGroupClient();
  return useQuery({ queryKey: queryKeys.sharing(groupId), queryFn: () => readSharing(client) });
}

/** A change of the switches: how it is sent, and how they look until the server answers. */
type SwitchSave<T> = Readonly<{
  send: (client: ApiClient, change: T) => Promise<Sharing>;
  shown: (change: T) => Sharing;
}>;

const SAVE_ALL: SwitchSave<Sharing> = Object.freeze({
  send: saveSharing,
  shown: (next: Sharing) => next,
});

export type TellOnStartChange = Readonly<{ sharing: Sharing; on: boolean }>;
const SAVE_TELL: SwitchSave<TellOnStartChange> = Object.freeze({
  send: (client: ApiClient, { sharing, on }: TellOnStartChange) =>
    saveTellOnStart(client, sharing, on),
  shown: ({ sharing, on }: TellOnStartChange) => ({ ...sharing, tellOnStart: on }),
});

export function useSaveSharing() {
  return useSwitchSave(SAVE_ALL);
}

/** "Tell the group when I start a workout", sent on its own (schemas.ts tellOnStartBody). */
export function useSaveTellOnStart() {
  return useSwitchSave(SAVE_TELL);
}

/** An answer that comes after the person left writes nothing (src/session/generation.ts). */
function useSwitchSave<T>({ send, shown }: SwitchSave<T>) {
  const { client, groupId } = useGroupClient();
  const queryClient = useQueryClient();
  const toast = useToast();
  const key = queryKeys.sharing(groupId);
  return useMutation({
    mutationFn: (change: T) => send(client, change),
    onMutate: async (change: T) => {
      const live = liveNow();
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<Sharing>(key);
      const next = shown(change);
      queryClient.setQueryData(key, next);
      return { before, live };
    },
    onSuccess: async (kept, _change, { live }) => {
      if (!live()) return;
      queryClient.setQueryData(key, kept);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.boards(groupId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.today(groupId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.league(groupId) }),
      ]);
    },
    onError: (error, _change, context) => {
      logger.warn('[sharing] the switches were not saved', error);
      if (context !== undefined && !context.live()) return;
      if (context?.before !== undefined) queryClient.setQueryData(key, context.before);
      // the wording is asked for instead (TellOnStart.tsx)
      if (!isMoreRefusal(error)) toast.show(userMessage(error));
    },
  });
}
