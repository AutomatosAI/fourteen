// The week's dinners through TanStack Query (api.ts): the read, kept on the phone for a shop with no
// signal, and the two changes, each putting what the server now holds in the cache. They are the
// person's own, so the key names the week and no group. A read under way when a change starts is
// stopped, so its older answer never lands over the change's.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { moreOffered, needsMoreConsent } from '../consent/health';
import { useMe } from '../onboarding/use-me';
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

/** Stops a read of the week under way: what it would answer is older than the change. */
function useStopRead(week: string) {
  const queryClient = useQueryClient();
  return () => queryClient.cancelQueries({ queryKey: queryKeys.dinners(week) });
}

/** Keeps the week's dinners as Chef drafted them. */
export function useKeepDinners(week: string) {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const stopRead = useStopRead(week);
  return useMutation({
    onMutate: stopRead,
    mutationFn: (content: Dinners) => keepDinners(client, week, content),
    onSuccess: (kept) => queryClient.setQueryData<KeptDinners>(queryKeys.dinners(week), kept),
    onError: () => queryClient.invalidateQueries({ queryKey: queryKeys.dinners(week) }),
  });
}

export function useDeleteDinners(week: string) {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const stopRead = useStopRead(week);
  return useMutation({
    onMutate: stopRead,
    mutationFn: () => deleteDinners(client, week),
    onSuccess: () => queryClient.setQueryData<KeptDinners>(queryKeys.dinners(week), NO_DINNERS),
    onError: () => queryClient.invalidateQueries({ queryKey: queryKeys.dinners(week) }),
  });
}
