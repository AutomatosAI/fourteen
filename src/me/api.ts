// The person's own days (docs/api.md GET /v1/me/days) through the one client, parsed by zod, and
// through TanStack Query for Me's month. Only the person's days come back: a date outside the season
// or before they joined is left out. The month is the group on screen's (src/group/use-on-screen.ts).

import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import type { ApiClient } from '../api/client';
import { queryKeys } from '../api/query-keys';
import { useGroupClient } from '../group/use-on-screen';
import { CheckInTypeSchema, DayDrySchema, DaySchema } from '../today/schemas';
import { meRoutes } from './routes';

/** The most days one call may ask for (docs/api.md: at most 92, both ends counted). */
export const DAYS_MOST = 92;

export const MyDaySchema = z.object({
  date: DaySchema,
  dry: DayDrySchema,
  session: z
    .object({
      type: CheckInTypeSchema,
      minutes: z.number().int().positive(),
      source: z.enum(['health', 'manual']),
    })
    .nullable(),
});
export type MyDay = z.infer<typeof MyDaySchema>;

export const MyDaysSchema = z.object({ days: z.array(MyDaySchema).max(DAYS_MOST) });

export type DayRange = Readonly<{ from: string; to: string }>;

export async function readMyDays(client: ApiClient, range: DayRange): Promise<readonly MyDay[]> {
  const answer = await client.request(meRoutes.days, {
    query: { from: range.from, to: range.to },
    schema: MyDaysSchema,
  });
  return answer.days;
}

/** The person's days in a range; nothing is asked until there is a range. */
export function useMyDays(range: DayRange | null) {
  const { client, groupId } = useGroupClient();
  return useQuery({
    queryKey: queryKeys.days(range?.from ?? '', range?.to ?? '', groupId),
    queryFn: () => readMyDays(client, range ?? { from: '', to: '' }),
    enabled: range !== null,
  });
}
