// The group calls through TanStack Query (api.ts): the person's group (GET /v1/groups/current),
// an invite's preview, and the changes. Every change puts the server's answer in the cache, or
// reads the group again, so each screen shows what the server holds; a change that moves the
// person in or out of a group reads the person too, so the onboarding gate moves with it.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { useRefreshPerson } from '../onboarding/use-me';
import {
  cancelInvite,
  changeGroup,
  currentGroup,
  joinGroup,
  newInvite,
  previewInvite,
  startGroup,
  type GroupChange,
  type NewGroup,
} from './api';
import type { Group, Invite } from './schemas';

export function useGroup() {
  const client = useApiClient();
  return useQuery({ queryKey: queryKeys.group(), queryFn: () => currentGroup(client) });
}

/** An invite's preview; nothing is asked until there is a code to look up. */
export function useInvitePreview(code: string | null) {
  const client = useApiClient();
  return useQuery({
    queryKey: queryKeys.invite(code ?? ''),
    queryFn: () => previewInvite(client, code ?? ''),
    enabled: code !== null,
  });
}

/** Puts the group the server answered in the cache. */
function useKeepGroup(): (group: Group) => void {
  const queryClient = useQueryClient();
  return (group) => queryClient.setQueryData(queryKeys.group(), group);
}

/** Starts the group. The person is read again by the caller once the invite is ready (step 3). */
export function useStartGroup() {
  const client = useApiClient();
  const keep = useKeepGroup();
  return useMutation({
    mutationFn: (group: NewGroup) => startGroup(client, group),
    onSuccess: keep,
  });
}

export function useJoinGroup() {
  const client = useApiClient();
  const keep = useKeepGroup();
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: (code: string) => joinGroup(client, code),
    onSuccess: async (group) => {
      keep(group);
      await refresh();
    },
  });
}

export function useChangeGroup() {
  const client = useApiClient();
  const keep = useKeepGroup();
  return useMutation({
    mutationFn: (change: GroupChange) => changeGroup(client, change),
    onSuccess: keep,
  });
}

/** Puts a new invite, or none, on the cached group. */
function useKeepInvite(): (invite: Invite | null) => void {
  const queryClient = useQueryClient();
  return (invite) =>
    queryClient.setQueryData<Group>(queryKeys.group(), (group) =>
      group === undefined ? group : { ...group, invite },
    );
}

export function useNewInvite() {
  const client = useApiClient();
  const keepInvite = useKeepInvite();
  return useMutation({ mutationFn: () => newInvite(client), onSuccess: keepInvite });
}

export function useCancelInvite() {
  const client = useApiClient();
  const keepInvite = useKeepInvite();
  return useMutation({
    mutationFn: () => cancelInvite(client),
    onSuccess: () => keepInvite(null),
  });
}
