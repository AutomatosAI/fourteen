// Today's reads and changes through TanStack Query (api.ts): GET /v1/today, a check-in by hand and
// taking it back, and the phone's clock as it ticks. Every change reads Today and the boards again,
// so each screen shows the server's numbers, never one worked out here.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { checkInByHand, readToday, takeBackCheckIn, type ManualCheckIn } from './api';

/** The phone's clock is read again this often, so "Dry today?" shows at 18:00 on an open screen. */
export const CLOCK_TICK_MS = 30_000;

export function useToday() {
  const client = useApiClient();
  return useQuery({ queryKey: queryKeys.today(), queryFn: () => readToday(client) });
}

/** Reads Today, the boards and the person's days again after a change. */
export function useRefreshDays(): () => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.today() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.boards() }),
      queryClient.invalidateQueries({ queryKey: ['days'] }),
    ]);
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
