// A start told to the person's groups (tell.ts), wired to the app: the groups and the wording from
// what GET /v1/me left on the phone, each group's switches from the same cache What the group sees
// reads. The function it gives is called once the player is open (src/workouts/StartWorkout.tsx),
// returns at once and draws nothing. A server without the week ahead is never asked.

import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { moreOffered } from '../consent/health';
import { scopedClient } from '../group/scoped-client';
import { useMyGroups } from '../group/use-on-screen';
import { logger } from '../lib/logger';
import type { Me } from '../onboarding/me';
import { liveNow } from '../session/generation';
import { readSharing } from '../sharing/api';
import type { Sharing } from '../sharing/schemas';
import { tellOfStart, tellTrainingNow } from './tell';

/** A group's switches older than this are read again before they are gone by. */
const SWITCHES_FRESH_MS = 5 * 60_000;

export function useTellTrainingNow(): () => void {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const { groups, scope } = useMyGroups();
  const send = scope?.send ?? false;
  return useCallback(() => {
    const consent = queryClient.getQueryData<Me>(queryKeys.me())?.consent;
    if (consent === undefined || !moreOffered(consent)) return;
    void tellOfStart({
      groupIds: groups.map((group) => group.id),
      held: (id) => queryClient.getQueryData<Sharing>(queryKeys.sharing(id)),
      read: (id) =>
        queryClient.fetchQuery({
          queryKey: queryKeys.sharing(id),
          queryFn: () => readSharing(scopedClient(client, { id, send })),
          staleTime: SWITCHES_FRESH_MS,
        }),
      tell: () => tellTrainingNow(client),
      live: liveNow(),
      failed: (error) => logger.warn('[training-now] a start was not told', error),
    });
  }, [client, queryClient, groups, send]);
}
