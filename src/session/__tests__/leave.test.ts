// Leaving the session (release KR9, app standard 8.4): Sign out and an ended session clear the query
// cache and its persisted copy, sign the provider out, then empty the encrypted store of everything
// but the phone's own choices and delete the person's keychain items, in that order. Over the real
// QueryClient, persister and a memory store; the provider and keychain are fakes that log.

import { persistQueryClientSave } from '@tanstack/react-query-persist-client';
import { describe, expect, it, vi } from 'vitest';

import {
  createQueryClient,
  createQueryPersister,
  persistOptions,
  QUERY_CACHE_STORAGE_KEY,
} from '../../api/query-client';
import { queryKeys } from '../../api/query-keys';
import { keepInvite, pendingInvite, takeInvite } from '../../navigation/pending-invite';
import { draftOf, keepDraft } from '../../chat/drafts';
import { memoryStorage, type ListableStorage } from '../../storage/encrypted-storage';
import { STORAGE_KEY_ITEM } from '../../storage/secure-registry';
import { LOOK_STORAGE_KEY } from '../../styles/look-choice';
import { THEME_CHOICE_STORAGE_KEY } from '../../styles/theme-choice';
import { advanceGeneration, ALWAYS_LIVE, currentGeneration, liveNow } from '../generation';
import {
  clearUserData,
  createLeave,
  endUserSession,
  PHONE_CHOICES,
  type ClearUserDataDeps,
} from '../leave';

/** The phone's own choices, as the store lists its keys. */
const KEPT = [THEME_CHOICE_STORAGE_KEY, LOOK_STORAGE_KEY].sort();

const OTHER_ENTRY = 'automatos.some-person-entry';

type Options = {
  readonly signOutFails?: boolean;
  readonly persistent?: boolean;
  readonly failingEntry?: string;
  readonly failingKey?: boolean;
};

function withFailingEntry(store: ListableStorage, key: string | undefined): ListableStorage {
  if (key === undefined) return store;
  return {
    ...store,
    removeItem: (name: string) => {
      if (name === key) throw new Error('disk');
      store.removeItem(name);
    },
  };
}

async function setup(options: Options = {}) {
  const log: string[] = [];
  const storage = memoryStorage();
  storage.setItem(THEME_CHOICE_STORAGE_KEY, 'dark');
  storage.setItem(LOOK_STORAGE_KEY, 'racing-green');
  storage.setItem(OTHER_ENTRY, 'theirs');
  const persister = createQueryPersister(storage);
  const queryClient = createQueryClient();
  queryClient.setQueryData(queryKeys.me(), { id: 'person-1' });
  await persistQueryClientSave({ queryClient, ...persistOptions(persister, 'person-1') });
  const removedKeys: string[] = [];
  const deps: ClearUserDataDeps = {
    queryClient,
    persister: {
      ...persister,
      removeClient: async () => {
        log.push('cache');
        await persister.removeClient();
      },
    },
    provider: {
      signOut: async () => {
        log.push('provider');
        if (options.signOutFails) throw new Error('clerk offline');
      },
    },
    storage: () => {
      log.push('store');
      return withFailingEntry(storage, options.failingEntry);
    },
    storagePersistent: () => options.persistent ?? true,
    keys: {
      keys: async () => {
        log.push('user-keys');
        return ['__clerk_client_jwt'];
      },
      remove: async (key: string) => {
        if (key === STORAGE_KEY_ITEM && options.failingKey) throw new Error('locked');
        removedKeys.push(key);
      },
    },
  };
  return { log, storage, queryClient, removedKeys, deps };
}

describe('clearUserData', () => {
  it('clears the cache, the provider, the store and the keychain, in that order', async () => {
    const { log, deps } = await setup();
    await clearUserData(deps);
    expect(log).toEqual(['cache', 'provider', 'store', 'user-keys']);
  });

  it("keeps only the phone's own choices in the store, and empties the cache", async () => {
    const { storage, queryClient, deps } = await setup();
    expect(storage.getItem(QUERY_CACHE_STORAGE_KEY)).not.toBeNull();
    await clearUserData(deps);
    expect([...storage.keys()].sort()).toEqual(KEPT);
    expect(PHONE_CHOICES).toEqual([THEME_CHOICE_STORAGE_KEY, LOOK_STORAGE_KEY]);
    expect(storage.getItem(LOOK_STORAGE_KEY)).toBe('racing-green');
    expect(queryClient.getQueryData(queryKeys.me())).toBeUndefined();
  });

  it("deletes the person's keychain items, never the store's key when the store was emptied", async () => {
    const { removedKeys, deps } = await setup();
    await clearUserData(deps);
    expect(removedKeys).toEqual(['__clerk_client_jwt']);
  });

  it('stops when the provider cannot sign out: nothing of the person gone but the cache', async () => {
    const { log, storage, deps } = await setup({ signOutFails: true });
    await expect(clearUserData(deps)).rejects.toThrow('clerk offline');
    expect(log).toEqual(['cache', 'provider']);
    expect(storage.getItem(OTHER_ENTRY)).toBe('theirs');
  });

  it("an entry that would not delete costs the store its key, and rejects after the keychain's turn", async () => {
    const { log, removedKeys, deps } = await setup({ failingEntry: OTHER_ENTRY });
    await expect(clearUserData(deps)).rejects.toThrow('could not delete 1 encrypted store entries');
    expect(removedKeys).toEqual([STORAGE_KEY_ITEM, '__clerk_client_jwt']);
    expect(log.at(-1)).toBe('user-keys');
  });

  it('a store kept in memory loses its key too; a key that stays fails the leaving', async () => {
    const shredded = await setup({ persistent: false });
    await clearUserData(shredded.deps);
    expect(shredded.removedKeys).toContain(STORAGE_KEY_ITEM);
    const stuck = await setup({ persistent: false, failingKey: true });
    await expect(clearUserData(stuck.deps)).rejects.toThrow(
      'could not delete the encrypted store key',
    );
  });

  it('a store that cannot be opened fails the leaving and costs it its key', async () => {
    const { removedKeys, deps } = await setup();
    const broken: ClearUserDataDeps = {
      ...deps,
      storage: () => {
        throw new Error('mmkv');
      },
    };
    await expect(clearUserData(broken)).rejects.toThrow('could not clear the encrypted store');
    expect(removedKeys).toContain(STORAGE_KEY_ITEM);
  });
});

describe('endUserSession: an ended session always leaves', () => {
  it('clears the whole phone though the provider cannot sign out, and resolves', async () => {
    const { log, storage, removedKeys, queryClient, deps } = await setup({ signOutFails: true });
    await expect(endUserSession(deps)).resolves.toBeUndefined();
    expect(log).toEqual(['cache', 'provider', 'store', 'user-keys']);
    expect([...storage.keys()].sort()).toEqual(KEPT);
    expect(removedKeys).toEqual(['__clerk_client_jwt']);
    expect(queryClient.getQueryData(queryKeys.me())).toBeUndefined();
  });

  it("still rejects when the store is left readable, after the keychain's turn", async () => {
    const { log, deps } = await setup({ signOutFails: true, failingEntry: OTHER_ENTRY });
    await expect(endUserSession(deps)).rejects.toThrow('could not delete 1 encrypted store');
    expect(log).toEqual(['cache', 'provider', 'store', 'user-keys']);
  });
});

describe('createLeave', () => {
  it('Sign out and an ended session run the same clearing', async () => {
    const first = await setup();
    await createLeave(first.deps).signOut();
    const second = await setup();
    await createLeave(second.deps).endSession();
    expect(first.log).toEqual(second.log);
  });

  it('Sign out stops when the provider refuses; an ended session goes on', async () => {
    const own = await setup({ signOutFails: true });
    await expect(createLeave(own.deps).signOut()).rejects.toThrow('clerk offline');
    expect(own.storage.getItem(OTHER_ENTRY)).toBe('theirs');
    const ended = await setup({ signOutFails: true });
    await expect(createLeave(ended.deps).endSession()).resolves.toBeUndefined();
    expect(ended.storage.getItem(OTHER_ENTRY)).toBeNull();
  });

  it('ends a session once at a time: a second request while one runs joins it', async () => {
    const { deps } = await setup();
    let release = () => undefined as void;
    const signOut = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const leave = createLeave({ ...deps, provider: { signOut } });
    const first = leave.endSession();
    const second = leave.endSession();
    expect(second).toBe(first);
    await vi.waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    release();
    await Promise.all([first, second]);
    expect(signOut).toHaveBeenCalledTimes(1);
    const later = leave.endSession();
    await vi.waitFor(() => expect(signOut).toHaveBeenCalledTimes(2));
    release();
    await later;
  });

  it('an ended session waits for a Sign out that is running, then runs whole', async () => {
    const { deps } = await setup();
    const order: string[] = [];
    let release = () => undefined as void;
    const signOut = vi.fn(async () => {
      order.push('provider');
      if (order.length === 1) {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        throw new Error('clerk offline');
      }
    });
    const leave = createLeave({ ...deps, provider: { signOut } });
    const own = leave.signOut();
    const ended = leave.endSession();
    await vi.waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    release();
    await expect(own).rejects.toThrow('clerk offline');
    await ended;
    expect(signOut).toHaveBeenCalledTimes(2);
  });
});

describe('an invite kept from a link goes with the person', () => {
  it('Sign out forgets it', async () => {
    const { deps } = await setup();
    keepInvite('K7M2QX');
    await createLeave(deps).signOut();
    expect(pendingInvite()).toBeNull();
  });

  it('an ended session forgets it, even when the provider cannot sign out', async () => {
    const { deps } = await setup({ signOutFails: true });
    keepInvite('K7M2QX');
    await createLeave(deps).endSession();
    expect(pendingInvite()).toBeNull();
  });

  it('a Sign out the provider refuses keeps it: the person is still signed in', async () => {
    const { deps } = await setup({ signOutFails: true });
    keepInvite('K7M2QX');
    await expect(createLeave(deps).signOut()).rejects.toThrow('clerk offline');
    expect(pendingInvite()).toBe('K7M2QX');
    takeInvite();
  });
});

describe('words typed and not sent go with the person (src/chat/drafts.ts)', () => {
  it('Sign out and an ended session forget every draft', async () => {
    const { deps } = await setup();
    keepDraft('coach:auto', 'half a message');
    await createLeave(deps).signOut();
    expect(draftOf('coach:auto')).toBe('');
    const ended = await setup({ signOutFails: true });
    keepDraft('group:g1', 'another');
    await createLeave(ended.deps).endSession();
    expect(draftOf('group:g1')).toBe('');
  });
});

describe('what the phone scheduled goes with the person', () => {
  it('Sign out and an ended session cancel the daily question before the store goes', async () => {
    const { log, deps } = await setup();
    const withSchedule: ClearUserDataDeps = {
      ...deps,
      cancelScheduled: async () => {
        log.push('scheduled');
      },
    };
    await clearUserData(withSchedule);
    expect(log).toEqual(['cache', 'provider', 'scheduled', 'store', 'user-keys']);
    const ended = await setup({ signOutFails: true });
    await endUserSession({
      ...ended.deps,
      cancelScheduled: async () => void ended.log.push('scheduled'),
    });
    expect(ended.log).toContain('scheduled');
  });

  it('a notification that will not cancel never stops the clearing', async () => {
    const { storage, deps } = await setup();
    const failing: ClearUserDataDeps = {
      ...deps,
      cancelScheduled: async () => {
        throw new Error('notifications');
      },
    };
    await clearUserData(failing);
    expect([...storage.keys()].sort()).toEqual(KEPT);
  });

  it('Sign out and an ended session delete the photos still waiting in the phone’s cache', async () => {
    const { deps } = await setup();
    const deleteFiles = vi.fn();
    await clearUserData({ ...deps, deleteFiles });
    expect(deleteFiles).toHaveBeenCalledTimes(1);
    const ended = await setup({ signOutFails: true });
    const deleteEnded = vi.fn();
    await endUserSession({ ...ended.deps, deleteFiles: deleteEnded });
    expect(deleteEnded).toHaveBeenCalledTimes(1);
  });
});

describe('the session generation (review: work after a leave writes nothing)', () => {
  it('Sign out and an ended session advance it before the store is cleared', async () => {
    const { deps } = await setup();
    const signingOut = liveNow();
    await clearUserData(deps);
    expect(signingOut()).toBe(false);
    const ending = liveNow();
    await endUserSession((await setup({ signOutFails: true })).deps);
    expect(ending()).toBe(false);
    expect(liveNow()()).toBe(true);
  });

  it('a Sign out the provider refuses leaves the session live', async () => {
    const { deps } = await setup({ signOutFails: true });
    const live = liveNow();
    await expect(clearUserData(deps)).rejects.toThrow('clerk offline');
    expect(live()).toBe(true);
  });

  it('counts each leave once, and a check made after a leave answers for its own start', () => {
    const before = currentGeneration();
    const old = liveNow();
    advanceGeneration();
    const now = liveNow();
    expect(currentGeneration()).toBe(before + 1);
    expect([old(), now(), ALWAYS_LIVE()]).toEqual([false, true, true]);
  });
});
