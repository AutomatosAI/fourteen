// The week as the server kept it, put on screen before the next read (PRD-004 US-401): the person's own
// days alone, in the answer the phone already holds. An answer that comes after the session it was
// asked in is over (src/session/generation.ts) writes nothing into the next person's. Pure over the
// query client.

import type { QueryClient, QueryKey } from '@tanstack/react-query';

import type { Live } from '../session/generation';
import type { PlannedDay, WeekPlan } from './schemas';

export function showKept(
  queryClient: Pick<QueryClient, 'setQueryData'>,
  key: QueryKey,
  days: readonly PlannedDay[],
  live: Live,
): void {
  if (!live()) return;
  queryClient.setQueryData<WeekPlan>(key, (plan) =>
    plan === undefined ? plan : { ...plan, days: [...days] },
  );
}
