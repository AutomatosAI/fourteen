// The person's programmes through TanStack Query (api.ts): one read, kept with the book so a session
// can be followed with no signal, and the two changes (changes.ts), each put in the list at once and
// read again after. They are the person's own, the same in every group, so no call names one. Not asked for
// from a server before them (no `consent.more`: src/consent/health.ts). The phone's own record of
// where the person is in each (steps/use-steps.ts) begins when one is kept and goes when it is
// deleted.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { moreOffered } from '../consent/health';
import { useMe } from '../onboarding/use-me';
import { readProgrammes } from './api';
import { deleteChange, keepChange, type ChangePorts } from './changes';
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

function useChangePorts(): ChangePorts {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return { client, queryClient, noteKept, forget: forgetProgramme };
}

export function useKeepProgramme() {
  return useMutation(keepChange(useChangePorts()));
}

export function useDeleteProgramme() {
  return useMutation(deleteChange(useChangePorts()));
}
