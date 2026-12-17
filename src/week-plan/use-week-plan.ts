// The week plan through TanStack Query (api.ts): the read, kept on the phone so who is in is there
// with no signal, the suggestion, and the changes. The read is one group's (its week beside the
// person's own), so its key names the week and the group; a change goes to every group of the
// person's, so it makes every group's copy stale, Today's and the boards' with it
// (src/today/use-today.ts). A read under way when a change starts is stopped, so its older answer
// never lands over the change's.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ApiClient } from '../api/client';
import { KEY_FAMILIES, queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { useAuthSession } from '../auth/AuthRoot';
import { moreOffered } from '../consent/health';
import { useGroupClient } from '../group/use-on-screen';
import { useMe } from '../onboarding/use-me';
import { liveInSession, type Live } from '../session/generation';
import { useRefreshDays } from '../today/use-today';
import { addDay, askProposal, dropDays, keepWeekPlan, readWeekPlan } from './api';
import type { PlannedDay } from './schemas';
import { showKept } from './show-kept';

/** Whether the server has the week ahead: one before it sends no `consent.more`. */
export function useWeekOffered(): boolean {
  const consent = useMe().data?.consent;
  return consent !== undefined && moreOffered(consent);
}

export function useWeekPlan(week: string) {
  const { client, groupId } = useGroupClient();
  const offered = useWeekOffered();
  return useQuery({
    queryKey: queryKeys.weekPlan(week, groupId),
    queryFn: () => readWeekPlan(client, week),
    enabled: offered,
  });
}

/** The week suggested, for the group on screen. Nothing is kept by asking. */
export function useProposal(week: string) {
  const { client } = useGroupClient();
  return useMutation({
    mutationFn: (avoid: readonly string[]) => askProposal(client, week, avoid),
  });
}

type Changing = Readonly<{ live: Live }>;

/**
 * What every change of the week does round its call: the reads stopped as it starts, the days kept
 * shown as it answers, then the week, Today and the boards read again; only while the session it
 * started in is still the phone's.
 */
function useWeekChange(week: string) {
  const queryClient = useQueryClient();
  const { groupId } = useGroupClient();
  const { currentSession } = useAuthSession();
  const refresh = useRefreshDays();
  return {
    onMutate: async (): Promise<Changing> => {
      const live = liveInSession(currentSession);
      await queryClient.cancelQueries({ queryKey: KEY_FAMILIES.weekPlan.pattern });
      return { live };
    },
    onSuccess: (kept: Readonly<{ days: readonly PlannedDay[] }>, _: unknown, { live }: Changing) =>
      showKept(queryClient, queryKeys.weekPlan(week, groupId), kept.days, live),
    onSettled: (_: unknown, __: unknown, ___: unknown, changing: Changing | undefined) => {
      if (changing?.live() === true) void refresh();
    },
  };
}

/** The week to keep; `drops`, when taking those days out is all that is asked (plan-draft.ts dropsOnly). */
export type WeekChange = Readonly<{ days: readonly PlannedDay[]; drops: readonly string[] | null }>;

async function saveWeek(client: ApiClient, week: string, change: WeekChange) {
  if (change.drops === null) return keepWeekPlan(client, week, change.days);
  await dropDays(client, change.drops);
  return { week, days: change.days };
}

/** Keeps the whole week from today on, in every group of the person's. */
export function useKeepWeek(week: string) {
  const client = useApiClient();
  const round = useWeekChange(week);
  return useMutation({
    ...round,
    mutationFn: (change: WeekChange) => saveWeek(client, week, change),
  });
}

/**
 * One day put in beside what the server holds now: the week is read again first, so a plan made on
 * another phone since this screen's read is sent back with it, never taken away.
 */
export function useAddDay(week: string) {
  const { client } = useGroupClient();
  const round = useWeekChange(week);
  return useMutation({
    ...round,
    mutationFn: (day: PlannedDay) => addDay(client, week, day),
  });
}
