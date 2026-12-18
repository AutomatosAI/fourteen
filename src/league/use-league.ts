// The league through TanStack Query (api.ts): the read, for the group on screen, kept on the phone
// as the boards are, and the owner's changes. Each change puts what the server now holds in the
// cache and reads the rest again: the person's switches, for a new league asks afresh and leaving
// one stops their counting. Taking a team out changes the code, so the old one goes at once and the
// league is read again. A change refused because the league has moved on reads it again too. Asked
// only of a server that has the week ahead (`consent.more`), and one with no such route shows
// nothing. An answer that comes after the person has left writes nothing into the cleared cache.
// Tests never import this file: they test api.ts, view.ts and refusals.ts.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { moreOffered } from '../consent/health';
import { useGroupClient } from '../group/use-on-screen';
import { useMe } from '../onboarding/use-me';
import { liveNow, type Live } from '../session/generation';
import type { Sharing } from '../sharing/schemas';
import {
  joinLeague,
  leaveLeague,
  readLeague,
  startLeague,
  takeTeamOut,
  type NewLeague,
} from './api';
import { leagueMovedOn, leaguesMissing } from './refusals';
import type { League } from './schemas';
import { withoutTeam } from './view';

/** When this launch began: an answer older than it came from the phone's kept cache. */
const OPENED_AT = Date.now();

/** The league of the group on screen, and whether there is anything of leagues to show at all. */
export function useLeague() {
  const { client, groupId } = useGroupClient();
  const consent = useMe().data?.consent;
  const query = useQuery({
    queryKey: queryKeys.league(groupId),
    queryFn: () => readLeague(client),
    enabled: consent !== undefined && moreOffered(consent),
  });
  // known to be there: an answer, or a failure that is not "no such route"
  const answered = query.data !== undefined || query.isError;
  return {
    query,
    offered: answered && !leaguesMissing(query.error),
    /** Read since the app opened, and no refresh has failed since: the code may be shown. */
    fresh: query.dataUpdatedAt >= OPENED_AT && !query.isRefetchError,
  };
}

export type LeagueRead = ReturnType<typeof useLeague>;

type Changing = Readonly<{ live: Live }>;

/** What every change shares: the cache under this group, and the two reads that follow. */
function useLeagueCache() {
  const { client, groupId } = useGroupClient();
  const queryClient = useQueryClient();
  const key = queryKeys.league(groupId);
  const readAgain = () => queryClient.invalidateQueries({ queryKey: key });
  /** Not counted: what a league just begun, joined or left always starts from. */
  const notCounted = () => {
    const sharing = queryKeys.sharing(groupId);
    queryClient.setQueryData<Sharing>(sharing, (now) =>
      now === undefined ? now : { ...now, league: false },
    );
    return queryClient.invalidateQueries({ queryKey: sharing });
  };
  return {
    client,
    /** A read under way would answer what was so before the change. */
    begin: async (): Promise<Changing> => {
      const live = liveNow();
      await queryClient.cancelQueries({ queryKey: key });
      return { live };
    },
    /** The group's league now, which nobody in it is counted in yet. */
    keep: (league: League | null, { live }: Changing) => {
      if (!live()) return;
      queryClient.setQueryData<League | null>(key, league);
      void notCounted();
    },
    change: (with_: (league: League) => League) =>
      queryClient.setQueryData<League | null>(key, (now) => (now == null ? now : with_(now))),
    readAgain,
    onError: (error: unknown) => (leagueMovedOn(error) ? readAgain() : undefined),
  };
}

export function useStartLeague() {
  const cache = useLeagueCache();
  return useMutation({
    onMutate: cache.begin,
    mutationFn: (league: NewLeague) => startLeague(cache.client, league),
    onSuccess: (league, _asked, changing) => cache.keep(league, changing),
    onError: cache.onError,
  });
}

export function useJoinLeague() {
  const cache = useLeagueCache();
  return useMutation({
    onMutate: cache.begin,
    mutationFn: (code: string) => joinLeague(cache.client, code),
    onSuccess: (league, _asked, changing) => cache.keep(league, changing),
    onError: cache.onError,
  });
}

export function useLeaveLeague() {
  const cache = useLeagueCache();
  return useMutation({
    onMutate: cache.begin,
    mutationFn: () => leaveLeague(cache.client),
    onSuccess: (_done, _asked, changing) => cache.keep(null, changing),
    onError: cache.onError,
  });
}

export function useTakeTeamOut() {
  const cache = useLeagueCache();
  return useMutation({
    onMutate: cache.begin,
    mutationFn: (teamId: string) => takeTeamOut(cache.client, teamId),
    onSuccess: (_done, teamId) => {
      cache.change((league) => withoutTeam(league, teamId));
      void cache.readAgain();
    },
    onError: cache.onError,
  });
}
