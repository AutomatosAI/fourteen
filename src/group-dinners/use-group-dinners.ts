// A group's dinners through TanStack Query (api.ts; PRD-009 US-904): the read, kept on the phone for
// a shop with no signal, and the changes, each putting what the server now holds in the cache. A read
// under way when a change lands is stopped, so its older answer never lands over the change's, and an
// answer that comes after the person has left writes nothing. A server without them (no
// `consent.shared`) is never asked.

import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import type { ApiClient } from '../api/client';
import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { sharedOffered } from '../consent/health';
import { weeksFrom, dinnersToday, type Weeks } from '../dinners/week';
import { scopedClient } from '../group/scoped-client';
import { NO_GROUP_KEY, useGroupClient, useMyGroups } from '../group/use-on-screen';
import { useMe } from '../onboarding/use-me';
import { liveNow, type Live } from '../session/generation';
import { readGroupDinners } from './api';
import { changeCached, type Place } from './cache';
import type { GroupDinners } from './schemas';

/** Whether the server has a group's dinners. */
export function useGroupDinnersOffered(): boolean {
  const consent = useMe().data?.consent;
  return consent !== undefined && sharedOffered(consent);
}

/** This week's and next week's Mondays, on the group's clock (near enough: the phone's). */
export function useGroupWeeks(): Weeks & Readonly<{ today: string }> {
  const today = dinnersToday(new Date(), true);
  return { ...weeksFrom(today), today };
}

/** The one client aimed at any of the person's groups. */
export function useClientFor(): (groupId: string) => ApiClient {
  const client = useApiClient();
  const send = useMyGroups().scope?.send ?? true;
  return useCallback(
    (groupId: string) => scopedClient(client, { id: groupId, send }),
    [client, send],
  );
}

/** The group on screen's dinners for a week. `every` reads again on a timer, false for never. */
export function useGroupDinners(week: string, every: number | false = false) {
  const { client, groupId } = useGroupClient();
  const offered = useGroupDinnersOffered();
  return useQuery({
    queryKey: queryKeys.groupDinners(week, groupId),
    queryFn: () => readGroupDinners(client, week),
    enabled: offered && groupId !== NO_GROUP_KEY,
    refetchInterval: every,
  });
}

/** Each of the person's groups' dinners for the week, by group id; what is not read yet is absent. */
export function useEveryGroupDinners(week: string): ReadonlyMap<string, GroupDinners> {
  const { groups } = useMyGroups();
  const clientFor = useClientFor();
  const offered = useGroupDinnersOffered();
  const reads = useQueries({
    queries: groups.map((group) => ({
      queryKey: queryKeys.groupDinners(week, group.id),
      queryFn: () => readGroupDinners(clientFor(group.id), week),
      enabled: offered,
    })),
  });
  return new Map(
    groups.flatMap((group, at) => {
      const data = reads[at]?.data;
      return data === undefined ? [] : [[group.id, data] as const];
    }),
  );
}

export type Changes = Readonly<{
  /** Puts the change on the cached week. */
  apply: (
    place: Place,
    change: (was: GroupDinners | undefined) => GroupDinners | undefined,
    live?: Live,
  ) => Promise<void>;
  /** The week and Today's tonight are read again. */
  reread: (place: Place) => Promise<void>;
}>;

export function useGroupDinnerChanges(): Changes {
  const queryClient = useQueryClient();
  return useMemo(
    () => ({
      apply: (place, change, live = liveNow()) => changeCached(queryClient, place, change, live),
      reread: async ({ week, groupId }) => {
        await Promise.all(
          [queryKeys.groupDinners(week, groupId), queryKeys.today(groupId)].map((queryKey) =>
            queryClient.invalidateQueries({ queryKey }),
          ),
        );
      },
    }),
    [queryClient],
  );
}
