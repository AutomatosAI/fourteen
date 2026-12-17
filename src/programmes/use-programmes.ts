// The person's programmes through TanStack Query (api.ts): one read, kept with the book so a session
// can be followed with no signal, and the two changes, each put in the list at once and read again
// after. They are the person's own, the same in every group, so no call names one. Not asked for
// from a server before them (no `consent.more`: src/consent/health.ts). The phone's own record of
// where the person is in each (steps/use-steps.ts) begins when one is kept and goes when it is
// deleted.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { moreOffered } from '../consent/health';
import { useMe } from '../onboarding/use-me';
import { liveNow } from '../session/generation';
import type { CheckInType } from '../today/schemas';
import { deleteProgramme, keepProgramme, readProgrammes } from './api';
import type { ProgrammeDraft, ProgrammeItem } from './schemas';
import { forgetProgramme, noteKept } from './steps/use-steps';

/** Whether the server has programmes at all. */
export function useProgrammesOffered(): boolean {
  const consent = useMe().data?.consent;
  return consent !== undefined && moreOffered(consent);
}

export function useProgrammes() {
  const client = useApiClient();
  const enabled = useProgrammesOffered();
  return useQuery({
    queryKey: queryKeys.programmes(),
    queryFn: () => readProgrammes(client),
    enabled,
  });
}

function useListChange() {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.programmes();
  return {
    change: (next: (was: readonly ProgrammeItem[]) => readonly ProgrammeItem[]) =>
      queryClient.setQueryData<readonly ProgrammeItem[]>(queryKey, (was) => next(was ?? [])),
    again: () => queryClient.invalidateQueries({ queryKey }),
  };
}

export type KeepInput = Readonly<{ draft: ProgrammeDraft; type: CheckInType }>;

export function useKeepProgramme() {
  const client = useApiClient();
  const list = useListChange();
  return useMutation({
    mutationFn: async ({ draft, type }: KeepInput) => {
      const live = liveNow();
      const item = await keepProgramme(client, draft.programme);
      // nothing is written on the phone once the person has left it
      if (live()) noteKept(item.id, { type, replyId: draft.replyId });
      return item;
    },
    onSuccess: (item) => list.change((was) => [item, ...was.filter((each) => each.id !== item.id)]),
    onSettled: list.again,
  });
}

export function useDeleteProgramme() {
  const client = useApiClient();
  const list = useListChange();
  return useMutation({
    mutationFn: async (id: string) => {
      const live = liveNow();
      await deleteProgramme(client, id);
      if (live()) forgetProgramme(id);
      return id;
    },
    onSuccess: (id) => list.change((was) => was.filter((each) => each.id !== id)),
    onSettled: list.again,
  });
}
