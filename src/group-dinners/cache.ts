// A change to the week a phone holds (use-group-dinners.ts): what the server now says is put over it.
// A read under way is stopped first, so its older answer never lands over the change's, and is then
// made again, so what others changed meanwhile is not lost. An answer that comes after the person
// has left writes nothing. Pure over the query client.

import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import type { Live } from '../session/generation';
import type { GroupDinners } from './schemas';

export type Place = Readonly<{ week: string; groupId: string }>;

export async function changeCached(
  queryClient: QueryClient,
  { week, groupId }: Place,
  change: (was: GroupDinners | undefined) => GroupDinners | undefined,
  live: Live,
): Promise<void> {
  const queryKey = queryKeys.groupDinners(week, groupId);
  const wasReading = queryClient.isFetching({ queryKey }) > 0;
  await queryClient.cancelQueries({ queryKey });
  if (!live()) return;
  queryClient.setQueryData<GroupDinners>(queryKey, change);
  if (wasReading) void queryClient.invalidateQueries({ queryKey });
}
