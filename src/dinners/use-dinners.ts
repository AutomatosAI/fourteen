// The week's dinners through TanStack Query (api.ts): the read, kept on the phone for a shop with no
// signal, and the two changes, each putting what the server now holds in the cache. They are the
// person's own, so the key names the week and no group. A read under way when a change starts is
// stopped, so its older answer never lands over the change's. An answer that comes after the person has
// left the phone writes nothing: the cache is the next person's by then (session/generation.ts). Leaving
// clears the cache a moment before that check turns, so a week the cache no longer holds is not made
// again here: the next read brings it.

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { moreOffered, needsMoreConsent } from '../consent/health';
import { useMe } from '../onboarding/use-me';
import { liveNow, type Live } from '../session/generation';
import { deleteDinners, keepDinners, readDinners } from './api';
import type { Dinners } from './content';
import { NO_DINNERS, type KeptDinners } from './schemas';

/** Whether the server has the dinners, and whether the person is asked for the wording first. */
export function useDinnersOffer() {
  const consent = useMe().data?.consent;
  return {
    offered: consent !== undefined && moreOffered(consent),
    needsWording: consent !== undefined && needsMoreConsent(consent),
    agreed: consent?.version ?? null,
  };
}

export function useDinners(week: string) {
  const client = useApiClient();
  const { offered } = useDinnersOffer();
  return useQuery({
    queryKey: queryKeys.dinners(week),
    queryFn: () => readDinners(client, week),
    enabled: offered,
  });
}

/**
 * What a change does to the week's cached dinners: a read under way is stopped as it starts (what it
 * would answer is older than the change), and its answer is written only while the person who made it
 * is still on the phone.
 */
export function weekChangeOf(queryClient: QueryClient, week: string) {
  const queryKey = queryKeys.dinners(week);
  return {
    onMutate: async () => {
      const live = liveNow();
      await queryClient.cancelQueries({ queryKey });
      return live;
    },
    write: (live: Live, kept: KeptDinners) => {
      if (!live()) return;
      queryClient.setQueryData<KeptDinners>(queryKey, (was) => (was === undefined ? was : kept));
    },
    onError: (_error: Error, _asked: unknown, live: Live | undefined) =>
      live?.() === true ? queryClient.invalidateQueries({ queryKey }) : undefined,
  };
}

/** Keeps the week's dinners as Chef drafted them. */
export function useKeepDinners(week: string) {
  const client = useApiClient();
  const { onMutate, onError, write } = weekChangeOf(useQueryClient(), week);
  return useMutation({
    onMutate,
    mutationFn: (content: Dinners) => keepDinners(client, week, content),
    onSuccess: (kept, _content, live) => write(live, kept),
    onError,
  });
}

export function useDeleteDinners(week: string) {
  const client = useApiClient();
  const { onMutate, onError, write } = weekChangeOf(useQueryClient(), week);
  return useMutation({
    onMutate,
    mutationFn: () => deleteDinners(client, week),
    onSuccess: (_answer, _asked, live) => write(live, NO_DINNERS),
    onError,
  });
}
