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
import { moreOffered } from '../consent/health';
import { useGroupClient } from '../group/use-on-screen';
import { useMe } from '../onboarding/use-me';
import { useRefreshDays } from '../today/use-today';
import { addDay, askProposal, dropDays, keepWeekPlan, readWeekPlan } from './api';
import type { PlannedDay, WeekPlan } from './schemas';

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

function useStopReads(): () => Promise<void> {
  const queryClient = useQueryClient();
  return () => queryClient.cancelQueries({ queryKey: KEY_FAMILIES.weekPlan.pattern });
}

/** The person's own days as the server kept them; the group's week comes with the next read. */
function useShowKept(week: string) {
  const queryClient = useQueryClient();
  const { groupId } = useGroupClient();
  return (days: readonly PlannedDay[]) =>
    queryClient.setQueryData<WeekPlan>(queryKeys.weekPlan(week, groupId), (plan) =>
      plan === undefined ? plan : { ...plan, days },
    );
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
  const refresh = useRefreshDays();
  const stopReads = useStopReads();
  const show = useShowKept(week);
  return useMutation({
    onMutate: stopReads,
    mutationFn: (change: WeekChange) => saveWeek(client, week, change),
    onSuccess: (kept) => show(kept.days),
    onSettled: () => void refresh(),
  });
}

/**
 * One day put in beside what the server holds now: the week is read again first, so a plan made on
 * another phone since this screen's read is sent back with it, never taken away.
 */
export function useAddDay(week: string) {
  const { client } = useGroupClient();
  const refresh = useRefreshDays();
  const stopReads = useStopReads();
  const show = useShowKept(week);
  return useMutation({
    onMutate: stopReads,
    mutationFn: (day: PlannedDay) => addDay(client, week, day),
    onSuccess: (kept) => show(kept.days),
    onSettled: () => void refresh(),
  });
}
