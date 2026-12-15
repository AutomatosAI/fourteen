// After a refused season add or move (PRD-002 US-201), the group and Today are read again: the
// season may already be there (its first answer was lost on the way), or the group's date may have
// moved on since the sheet opened (409 season_date_passed). The sheets work their dates out again
// from what comes back (season-actions.ts).

import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';

export async function readSeasonsAgain(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.group() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.today() }),
  ]);
}
