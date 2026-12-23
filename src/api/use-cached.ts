// What the cache holds under a key, as it changes, and never a question to the server. It is read from
// the cache itself, not with a useQuery whose function is skipToken: that one becomes the query's own
// function as it draws, and the next refresh of the real one fails with "Missing queryFn" instead of
// asking the server (TanStack Query 5, held by __tests__/cached.test.ts). It holds nothing in the cache
// either: what no screen reads any more goes when its time is up.

import { notifyManager, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useMemo, useSyncExternalStore } from 'react';

export type Cached<T> = Readonly<{
  /** undefined until something has read it. */
  data: T | undefined;
  /** When the server gave it, by the phone's clock; 0 before that. */
  dataUpdatedAt: number;
}>;

export type CachedReader<T> = Readonly<{
  subscribe: (changed: () => void) => () => void;
  data: () => T | undefined;
  updatedAt: () => number;
}>;

export function cachedReader<T>(client: QueryClient, key: readonly unknown[]): CachedReader<T> {
  return Object.freeze({
    subscribe: (changed: () => void) =>
      client.getQueryCache().subscribe(notifyManager.batchCalls(changed)),
    data: () => client.getQueryData<T>(key),
    updatedAt: () => client.getQueryState(key)?.dataUpdatedAt ?? 0,
  });
}

export function useCached<T>(queryKey: readonly unknown[]): Cached<T> {
  const client = useQueryClient();
  // the keys are made afresh each time they are asked for (query-keys.ts)
  const name = JSON.stringify(queryKey);
  const reader = useMemo(
    () => cachedReader<T>(client, JSON.parse(name) as readonly unknown[]),
    [client, name],
  );
  const data = useSyncExternalStore(reader.subscribe, reader.data, reader.data);
  const at = useSyncExternalStore(reader.subscribe, reader.updatedAt, reader.updatedAt);
  return { data, dataUpdatedAt: at };
}
