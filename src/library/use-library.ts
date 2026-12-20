// The moves library through TanStack Query (api.ts): a search a page at a time, the filters, and one
// move. Kept in memory only (src/api/query-keys.ts, `library`). The search waits until the person
// has stopped typing (SEARCH_WAIT_MS), so a word typed is one call, not one a letter.

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { readFilters, readLibraryMove, searchLibrary, type SearchAsk } from './api';

/** How long the typing must stop before the search is asked. */
export const SEARCH_WAIT_MS = 350;

/** The value once it has stayed the same for `ms`. */
export function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/** The query key of a search: its words as the server reads them, and its filters. */
export const searchKey = (ask: SearchAsk) =>
  queryKeys.library(['search', ask.search.trim().toLowerCase(), ask.muscle ?? '', ask.kit ?? '']);

export function useLibrarySearch(ask: SearchAsk) {
  const client = useApiClient();
  return useInfiniteQuery({
    queryKey: searchKey(ask),
    queryFn: ({ pageParam }) => searchLibrary(client, ask, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) => last.next ?? undefined,
  });
}

export function useLibraryFilters() {
  const client = useApiClient();
  return useQuery({ queryKey: queryKeys.library(['filters']), queryFn: () => readFilters(client) });
}

export function useLibraryMove(id: number) {
  const client = useApiClient();
  return useQuery({
    queryKey: queryKeys.library(['move', String(id)]),
    queryFn: () => readLibraryMove(client, id),
  });
}
