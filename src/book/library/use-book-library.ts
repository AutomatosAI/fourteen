// The recipes and workouts library through TanStack Query (api.ts): the list, and one item. Both are
// kept on the phone (src/api/query-keys.ts, `bookLibrary`), so a workout opened before can be followed
// with no signal. They are about no person and no group.

import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '../../api/query-keys';
import { useApiClient } from '../../app-state/session';
import { readBookLibrary, readLibraryItem } from './api';

/** The list; with `wanted` false, only what the phone already holds. */
export function useBookLibrary(wanted = true) {
  const client = useApiClient();
  return useQuery({
    queryKey: queryKeys.bookLibrary(['list']),
    queryFn: () => readBookLibrary(client),
    enabled: wanted,
  });
}

export function useLibraryItem(id: string) {
  const client = useApiClient();
  return useQuery({
    queryKey: queryKeys.bookLibrary(['item', id]),
    queryFn: () => readLibraryItem(client, id),
  });
}
