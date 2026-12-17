// Today's reads and changes through TanStack Query (api.ts): GET /v1/today, a check-in by hand and
// taking it back, and the phone's clock as it ticks. Every change reads Today and the boards again,
// so each screen shows the server's numbers, never one worked out here. Today is the group on
// screen's (src/group/use-on-screen.ts); a check-in goes to every group of the person's, so every
// group's Today, boards and days are made stale after one, not only the one on screen.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { KEY_FAMILIES, queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { useGroupClient } from '../group/use-on-screen';
import { checkInByHand, readToday, takeBackCheckIn, type ManualCheckIn } from './api';

/** What a write to every group (a check-in, a dry answer, a plan, the targets) makes stale. */
export const PERSON_WIDE_STALE = Object.freeze([
  queryKeys.today(),
  queryKeys.boards(),
  KEY_FAMILIES.days.pattern,
  // a plan made by a tap on Today is a day of the week plan too (PRD-004 US-401)
  KEY_FAMILIES.weekPlan.pattern,
]);

/** The phone's clock is read again this often, so "Dry today?" shows at 18:00 on an open screen. */
export const CLOCK_TICK_MS = 30_000;

export function useToday() {
  const { client, groupId } = useGroupClient();
  return useQuery({ queryKey: queryKeys.today(groupId), queryFn: () => readToday(client) });
}

/**
 * Reads Today, the boards and the person's days again after a change, in every group: the keys
 * name no group, so each group's copy is made stale (query-keys.ts).
 */
export function useRefreshDays(): () => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await Promise.all(
      PERSON_WIDE_STALE.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
  }, [queryClient]);
}

export function useCheckIn() {
  const client = useApiClient();
  const refresh = useRefreshDays();
  return useMutation({
    mutationFn: (session: ManualCheckIn) => checkInByHand(client, session),
    onSuccess: () => refresh(),
  });
}

export function useTakeBack() {
  const client = useApiClient();
  const refresh = useRefreshDays();
  return useMutation({
    mutationFn: (date: string) => takeBackCheckIn(client, date),
    onSuccess: () => refresh(),
  });
}

/** The phone's clock, read again every CLOCK_TICK_MS. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}
