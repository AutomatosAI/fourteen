import { dehydrate, onlineManager, type QueryClient } from '@tanstack/react-query';
import {
  persistQueryClientRestore,
  persistQueryClientSave,
  persistQueryClientSubscribe,
} from '@tanstack/react-query-persist-client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { memoryStorage, type KeyValueStorage } from '../../storage/encrypted-storage';
import { ApiError } from '../errors';
import {
  PERSIST_MAX_AGE_MS,
  PERSIST_THROTTLE_MS,
  QUERY_CACHE_BUSTER,
  QUERY_CACHE_STORAGE_KEY,
  QUERY_GC_TIME_MS,
  QUERY_MAX_RETRIES,
  cacheBuster,
  clearQueryCache,
  createQueryClient,
  createQueryPersister,
  isRetryable,
  persistOptions,
  shouldRetryQuery,
} from '../query-client';
import { queryKeys } from '../query-keys';

// No family is persisted yet (query-keys.ts), so the persister's rules are proved over a stand-in
// family the test marks as persistable: keys that start with 'saved'. Every real key keeps the
// real rule (me is never persisted).
const SAVED_A = ['saved', 'list', 'a'] as const;
const SAVED_B = ['saved', 'list', 'b'] as const;

vi.mock('../query-keys', async (importActual) => {
  const actual = await importActual<typeof import('../query-keys')>();
  return {
    ...actual,
    isPersistableKey: (key: readonly unknown[]) =>
      key[0] === 'saved' || actual.isPersistableKey(key),
  };
});

/** Fills the cache with two keeps and the person's own record, as the screens will. */
function seed(queryClient: QueryClient): void {
  queryClient.setQueryData(SAVED_A, { items: ['first'] });
  queryClient.setQueryData(SAVED_B, { items: [] });
  queryClient.setQueryData(queryKeys.me(), { id: 'u-1', email: 'private@example.test' });
  queryClient.setQueryData(['unclaimed'], { text: 'private line' });
}

const OWNER = 'user_2abcOwnerA';
const NEXT_OWNER = 'user_2abcOwnerB';

function setup(ownerId = OWNER, storage = memoryStorage()) {
  const persister = createQueryPersister(storage);
  const queryClient = createQueryClient();
  const options = { queryClient, ...persistOptions(persister, ownerId) };
  return { storage, persister, queryClient, options };
}

function persistedKeys(storage: KeyValueStorage): unknown[] {
  const raw = storage.getItem(QUERY_CACHE_STORAGE_KEY);
  if (!raw) return [];
  const client = JSON.parse(raw) as { clientState: { queries: { queryKey: unknown }[] } };
  return client.clientState.queries.map((query) => query.queryKey);
}

afterEach(() => {
  onlineManager.setOnline(true);
});

describe('the persister', () => {
  it('writes only the persistable families', async () => {
    const { storage, queryClient, options } = setup();
    seed(queryClient);
    await persistQueryClientSave(options);
    expect(persistedKeys(storage)).toEqual([SAVED_A, SAVED_B]);
  });

  it("never writes the person's own record or a key no family claims", async () => {
    const { storage, queryClient, options } = setup();
    seed(queryClient);
    await persistQueryClientSave(options);
    const raw = storage.getItem(QUERY_CACHE_STORAGE_KEY) ?? '';
    for (const secret of ['private@example.test', 'private line']) {
      expect(raw).not.toContain(secret);
    }
  });

  it('writes only successful queries', async () => {
    const { storage, queryClient, options } = setup();
    await queryClient
      .fetchQuery({
        queryKey: SAVED_A,
        queryFn: () => Promise.reject(new ApiError('forbidden', { status: 403 })),
        retry: false,
      })
      .catch(() => undefined);
    await persistQueryClientSave(options);
    expect(persistedKeys(storage)).toEqual([]);
  });

  it('never persists a mutation, even one paused offline', async () => {
    const { storage, queryClient, options } = setup();
    onlineManager.setOnline(false);
    const mutation = queryClient.getMutationCache().build(queryClient, {
      mutationKey: ['answer'],
      mutationFn: async () => 'answered',
      networkMode: 'online', // a caller that overrode the default: it pauses offline
    });
    void mutation.execute(undefined).catch(() => undefined);
    await Promise.resolve();
    expect(mutation.state.isPaused).toBe(true);

    expect(dehydrate(queryClient).mutations).toHaveLength(1); // the library's default would keep it
    expect(dehydrate(queryClient, options.dehydrateOptions).mutations).toHaveLength(0);
    await persistQueryClientSave(options);
    const raw = JSON.parse(storage.getItem(QUERY_CACHE_STORAGE_KEY) ?? '{}');
    expect(raw.clientState.mutations).toEqual([]);
  });

  it('restores what it wrote, and drops a cache saved under another buster', async () => {
    const first = setup();
    seed(first.queryClient);
    await persistQueryClientSave(first.options);

    const restored = createQueryClient();
    await persistQueryClientRestore({ ...first.options, queryClient: restored });
    expect(restored.getQueryData(SAVED_A)).toEqual({ items: ['first'] });
    expect(restored.getQueryData(queryKeys.me())).toBeUndefined();

    const busted = createQueryClient();
    await persistQueryClientRestore({ ...first.options, queryClient: busted, buster: 'older' });
    expect(busted.getQueryData(SAVED_A)).toBeUndefined();
    expect(first.storage.getItem(QUERY_CACHE_STORAGE_KEY)).toBeNull();
  });

  it("never restores one person's cache for the next, even when sign-out never cleaned up", async () => {
    const first = setup(OWNER);
    seed(first.queryClient);
    await persistQueryClientSave(first.options); // and then the app is killed before clearing

    const next = setup(NEXT_OWNER, first.storage);
    await persistQueryClientRestore(next.options);
    expect(next.queryClient.getQueryCache().getAll()).toEqual([]);
    expect(first.storage.getItem(QUERY_CACHE_STORAGE_KEY)).toBeNull();
  });

  it('is keyed, busted and aged by the named constants', () => {
    const { options } = setup();
    expect(options.buster).toBe(`${QUERY_CACHE_BUSTER}:${OWNER}`);
    expect(options.buster).toBe(cacheBuster(OWNER));
    expect(options.maxAge).toBe(PERSIST_MAX_AGE_MS);
    expect(QUERY_GC_TIME_MS).toBeGreaterThanOrEqual(PERSIST_MAX_AGE_MS);
  });

  it('refuses to persist without an owner', () => {
    expect(() => cacheBuster('')).toThrow(TypeError);
  });
});

describe('clearQueryCache', () => {
  it('forgets everything, in memory and on the phone, and a pending write cannot bring it back', async () => {
    vi.useFakeTimers();
    try {
      const { storage, persister, queryClient, options } = setup();
      const unsubscribe = persistQueryClientSubscribe(options);
      seed(queryClient); // many cache events: one write now, the latest state after the throttle
      await vi.advanceTimersByTimeAsync(PERSIST_THROTTLE_MS);
      expect(persistedKeys(storage)).toHaveLength(2);

      queryClient.setQueryData(SAVED_A, { items: [] }); // a write now waits its turn
      await clearQueryCache(queryClient, persister);
      expect(storage.getItem(QUERY_CACHE_STORAGE_KEY)).toBeNull(); // gone at once, not at the next write
      await vi.advanceTimersByTimeAsync(PERSIST_THROTTLE_MS * 2); // the waiting write runs (not gc)
      unsubscribe();

      expect(queryClient.getQueryCache().getAll()).toEqual([]);
      expect(persistedKeys(storage)).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the QueryClient defaults', () => {
  it('sends mutations at once, offline or not, and never retries them', async () => {
    const queryClient = createQueryClient();
    const mutations = queryClient.getDefaultOptions().mutations;
    expect(mutations?.networkMode).toBe('always');
    expect(mutations?.retry).toBe(false);

    onlineManager.setOnline(false);
    const mutationFn = vi.fn(async () => {
      throw new ApiError('network');
    });
    const mutation = queryClient.getMutationCache().build(queryClient, { mutationFn });
    await expect(mutation.execute(undefined)).rejects.toBeInstanceOf(ApiError);
    expect(mutationFn).toHaveBeenCalledTimes(1);
    expect(mutation.state.isPaused).toBe(false);
  });

  it('retries only what trying again can fix', () => {
    expect(isRetryable(new ApiError('network'))).toBe(true);
    expect(isRetryable(new ApiError('stream'))).toBe(true);
    expect(isRetryable(new ApiError('server', { status: 503 }))).toBe(true);
    expect(isRetryable(new ApiError('server', { status: 429 }))).toBe(false);
    expect(isRetryable(new ApiError('limit', { status: 429, retryAfterSeconds: 5 }))).toBe(false);
    expect(isRetryable(new ApiError('server'))).toBe(false);
    for (const kind of [
      'auth',
      'forbidden',
      'not_found',
      'conflict',
      'invalid_response',
    ] as const) {
      expect(isRetryable(new ApiError(kind))).toBe(false);
    }
    expect(isRetryable(new Error('not an ApiError'))).toBe(false);
  });

  it('stops after the named number of retries', () => {
    const network = new ApiError('network');
    expect(shouldRetryQuery(0, network)).toBe(true);
    expect(shouldRetryQuery(QUERY_MAX_RETRIES - 1, network)).toBe(true);
    expect(shouldRetryQuery(QUERY_MAX_RETRIES, network)).toBe(false);
  });
});
