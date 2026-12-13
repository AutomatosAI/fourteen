// What the shell does to the query cache when a session ends (session-cache.ts): the phone forgets
// every cached query, in memory and the saved copy on disk, so the next person to sign in on this
// phone starts from nothing. The template's workspace seeding and dropping went with the workspace.

import { persistQueryClientSave } from '@tanstack/react-query-persist-client';
import { describe, expect, it } from 'vitest';

import {
  QUERY_CACHE_STORAGE_KEY,
  createQueryClient,
  createQueryPersister,
  persistOptions,
} from '../../api/query-client';
import { queryKeys } from '../../api/query-keys';
import { memoryStorage } from '../../storage/encrypted-storage';
import { forgetSession } from '../session-cache';

describe('forgetSession', () => {
  it('forgets every cached query and the saved copy', async () => {
    const queryClient = createQueryClient();
    queryClient.setQueryData(queryKeys.me(), { id: 'user_2abc' });
    queryClient.setQueryData(['another'], { rows: [1] });
    const storage = memoryStorage();
    const persister = createQueryPersister(storage);
    await persistQueryClientSave({ queryClient, ...persistOptions(persister, 'user_2abc') });
    expect(storage.getItem(QUERY_CACHE_STORAGE_KEY)).not.toBeNull();

    await forgetSession(queryClient, persister);

    expect(queryClient.getQueryCache().getAll()).toEqual([]);
    expect(storage.getItem(QUERY_CACHE_STORAGE_KEY)).toBeNull();
  });
});
