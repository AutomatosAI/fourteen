// The group calls through TanStack Query (api.ts): the person's group (GET /v1/groups/current),
// an invite's preview, and the changes. Every change puts the server's answer in the cache, or
// reads the group again, so each screen shows what the server holds; a change that moves the
// person in or out of a group reads the person too, so the onboarding gate moves with it; a season
// added or moved reads Today, the boards and the month again. The group is the one on screen
// (src/group/use-on-screen.ts), and every call about it names it; a group started or joined is
// kept under its own id and put on screen, so coming back from start or join lands in it.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { groupOfKey, matchesFamily, queryKeys, type KeyFamilyName } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import type { Me } from '../onboarding/me';
import { useRefreshPerson } from '../onboarding/use-me';
import {
  addSeason,
  cancelInvite,
  changeGroup,
  currentGroup,
  joinGroup,
  moveSeason,
  newInvite,
  previewInvite,
  startGroup,
  type GroupChange,
  type NewGroup,
} from './api';
import { withNewGroup, type MyGroup } from './on-screen';
import type { Group, Invite } from './schemas';
import type { SeasonDates } from './season';
import { useGroupClient, usePickGroup } from './use-on-screen';
import { readSeasonsAgain } from './season-refresh';

export function useGroup() {
  const { client, groupId } = useGroupClient();
  return useQuery({ queryKey: queryKeys.group(groupId), queryFn: () => currentGroup(client) });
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

/** Puts the group the server answered in the cache, under its own id. */
function useKeepGroup(): (group: Group) => void {
  const queryClient = useQueryClient();
  return (group) => queryClient.setQueryData(queryKeys.group(group.id), group);
}

/** A group the person is now in: kept, listed on the person until they are read again, on screen. */
function useKeepNewGroup(role: MyGroup['role']): (group: Group) => void {
  const queryClient = useQueryClient();
  const keep = useKeepGroup();
  const pick = usePickGroup();
  return (group) => {
    keep(group);
    const listed: MyGroup = { id: group.id, name: group.name, role, mark: null };
    queryClient.setQueryData<Me>(queryKeys.me(), (me) => (me ? withNewGroup(me, listed) : me));
    pick(group.id);
  };
}

/** Starts the group. The person is read again by the caller once the invite is ready (step 3). */
export function useStartGroup() {
  const client = useApiClient();
  const keep = useKeepNewGroup('owner');
  return useMutation({
    mutationFn: (group: NewGroup) => startGroup(client, group),
    onSuccess: keep,
  });
}

export function useJoinGroup() {
  const client = useApiClient();
  const keep = useKeepNewGroup('member');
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
  const { client } = useGroupClient();
  const keep = useKeepGroup();
  return useMutation({
    mutationFn: (change: GroupChange) => changeGroup(client, change),
    onSuccess: keep,
  });
}

/** What a season added or moved changes: the group's Today, boards and month. */
const SEASON_FAMILIES: readonly KeyFamilyName[] = ['today', 'boards', 'days'];

/** A season change moves what Today, the boards and the month read: the group is kept from the
 * answer, and the three are read again. */
function useKeepSeasons(): (group: Group) => Promise<void> {
  const queryClient = useQueryClient();
  const keep = useKeepGroup();
  return async (group) => {
    keep(group);
    await queryClient.invalidateQueries({
      predicate: ({ queryKey }) =>
        SEASON_FAMILIES.some((name) => matchesFamily(name, queryKey)) &&
        groupOfKey(queryKey) === group.id,
    });
  };
}

/** After a refused add or move, the group and Today are read again (season-refresh.ts). */
function useReadSeasonsAgain(): () => Promise<void> {
  const queryClient = useQueryClient();
  return () => readSeasonsAgain(queryClient);
}

/** The owner adds a season: the warm-up, or the next one. */
export function useAddSeason() {
  const { client } = useGroupClient();
  const keep = useKeepSeasons();
  const readAgain = useReadSeasonsAgain();
  return useMutation({
    mutationFn: (dates: SeasonDates) => addSeason(client, dates),
    onSuccess: keep,
    onError: readAgain,
  });
}

export type SeasonMove = Readonly<{ seasonId: string; dates: SeasonDates }>;

/** The owner moves a season that has not started. */
export function useMoveSeason() {
  const { client } = useGroupClient();
  const keep = useKeepSeasons();
  const readAgain = useReadSeasonsAgain();
  return useMutation({
    mutationFn: (move: SeasonMove) => moveSeason(client, move.seasonId, move.dates),
    onSuccess: keep,
    onError: readAgain,
  });
}

/** Puts a new invite, or none, on the cached group. */
function useKeepInvite(groupId: string): (invite: Invite | null) => void {
  const queryClient = useQueryClient();
  return (invite) =>
    queryClient.setQueryData<Group>(queryKeys.group(groupId), (group) =>
      group === undefined ? group : { ...group, invite },
    );
}

/** A new invite, for the group on screen or the one named (a group just started). */
export function useNewInvite(named?: string) {
  const { client, groupId } = useGroupClient(named);
  const keepInvite = useKeepInvite(groupId);
  return useMutation({ mutationFn: () => newInvite(client), onSuccess: keepInvite });
}

export function useCancelInvite() {
  const { client, groupId } = useGroupClient();
  const keepInvite = useKeepInvite(groupId);
  return useMutation({
    mutationFn: () => cancelInvite(client),
    onSuccess: () => keepInvite(null),
  });
}
