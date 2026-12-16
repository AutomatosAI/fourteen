// Me's month through TanStack Query: the person's days (src/me/api.ts) in the group on screen
// (src/group/use-on-screen.ts), keyed by that group so a switch never shows another group's month.
// Its own file so src/me/api.ts stays free of the session and can be read in node tests.

import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { useGroupClient } from '../group/use-on-screen';
import { readMyDays, type DayRange } from './api';

/** The person's days in a range; nothing is asked until there is a range. */
export function useMyDays(range: DayRange | null) {
  const { client, groupId } = useGroupClient();
  return useQuery({
    queryKey: queryKeys.days(range?.from ?? '', range?.to ?? '', groupId),
    queryFn: () => readMyDays(client, range ?? { from: '', to: '' }),
    enabled: range !== null,
  });
}
