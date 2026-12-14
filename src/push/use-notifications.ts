// The person's notification settings through TanStack Query (GET and PUT /v1/me/notifications):
// friends' check-ins and quiet hours, drawn in Settings (NotificationRows.tsx), and the mute of the
// current group, which Group settings draws (useMuted). Every change sends all three, as the route
// takes them, shows at once, and puts the server's answer in the cache; a refused change goes back
// to what the server held and says why in the taxonomy's words.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { userMessage } from '../api/errors';
import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { logger } from '../lib/logger';
import { useToast } from '../ui';
import { readNotifications, saveNotifications } from './api';
import type { Notifications } from './schemas';

export function useNotifications() {
  const client = useApiClient();
  return useQuery({
    queryKey: queryKeys.notifications(),
    queryFn: () => readNotifications(client),
  });
}

/** Sends a change of the settings: shown at once, the server's answer kept, a refusal undone. */
export function useSaveNotifications() {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const toast = useToast();
  const key = queryKeys.notifications();
  return useMutation({
    mutationFn: (next: Notifications) => saveNotifications(client, next),
    onMutate: async (next: Notifications) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<Notifications>(key);
      queryClient.setQueryData(key, next);
      return { before };
    },
    onSuccess: (kept) => queryClient.setQueryData(key, kept),
    onError: (error, _next, context) => {
      logger.warn('[push] the notification settings were not saved', error);
      if (context?.before !== undefined) queryClient.setQueryData(key, context.before);
      toast.show(userMessage(error));
    },
  });
}

export type Muted = Readonly<{
  /** The mute of the person's current group; undefined until the server has answered. */
  muted: boolean | undefined;
  setMuted: (muted: boolean) => void;
  busy: boolean;
}>;

/** The mute of the current group (no push of any kind from it), for Group settings' switch. */
export function useMuted(): Muted {
  const settings = useNotifications().data;
  const save = useSaveNotifications();
  const setMuted = useCallback(
    (muted: boolean) => {
      if (settings !== undefined) save.mutate({ ...settings, muted });
    },
    [settings, save],
  );
  return { muted: settings?.muted, setMuted, busy: save.isPending };
}
