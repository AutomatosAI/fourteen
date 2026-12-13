// R10 / KR9 as tests that keep running in CI: a deleted-and-reinstalled app starts signed out, and
// leaving a session leaves nothing of the person's on the phone. Over a fake expo-secure-store under
// the app's registry lists (src/storage/secure-registry.ts) and memory stores for the encrypted
// store and the install marker's file. (a) The first launch after a reinstall
// (src/session/install-marker.ts) deletes every item, by name even when the index is lost, before
// Clerk's token cache reads one. (b) Sign out and an ended session run ONE clearUserData
// (src/session/leave.ts): the cache, Clerk while its items are still there, then every store entry
// but the phone's own choice and every keychain item of the person's; the store's key and the
// marker stay. src/release/__tests__/secure-store-audit.test.ts keeps every key in the registry.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { QUERY_CACHE_STORAGE_KEY } from '../../api/query-client';
import { createClerkProvider } from '../../auth/providers/clerk';
import { createExpirySignal } from '../../auth/providers/expiry';
import { createTokenCache } from '../../auth/token-cache';
import { KEYCHAIN_OPTIONS } from '../../lib/__tests__/fake-secure-store';
import type { AsyncSecureStore, SecureStoreOptions } from '../../lib/secure-keys';
import { INSTALL_MARKER_KEY, INSTALL_MARKER_VALUE } from '../../session/config';
import { checkInstall } from '../../session/install-marker';
import { createLeave, type ClearUserDataDeps } from '../../session/leave';
import { memoryStorage } from '../../storage/encrypted-storage';
import {
  CLERK_CLIENT_ITEM,
  LISTED_KEYS,
  SECURE_KEY_INDEX,
  STORAGE_KEY_ITEM,
} from '../../storage/secure-registry';
import {
  CLERK_INDEXED_ITEM,
  PERSON_ENTRY,
  PHONE_ENTRIES,
  keychainOf,
  leftovers,
  usedPhone,
} from './support/phone';

const native = vi.hoisted(() => ({
  store: null as AsyncSecureStore | null,
  order: [] as string[],
}));

// the app's wiring (src/lib/secure-store.ts) over whichever fake keychain a test sets
vi.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 7,
  getItemAsync: (key: string, options?: SecureStoreOptions) =>
    native.store?.getItemAsync(key, options),
  setItemAsync: (key: string, value: string, options?: SecureStoreOptions) =>
    native.store?.setItemAsync(key, value, options),
  deleteItemAsync: (key: string, options?: SecureStoreOptions) =>
    native.store?.deleteItemAsync(key, options),
}));

const KEPT_KEYCHAIN = [SECURE_KEY_INDEX, STORAGE_KEY_ITEM].sort();
const ROOT = path.resolve(__dirname, '../../..');
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');

afterEach(() => {
  native.order.length = 0;
});

/** A last install's keychain: every registry item, Clerk's indexed one too. */
function lastInstall(index: string) {
  return keychainOf({
    [SECURE_KEY_INDEX]: index,
    [CLERK_CLIENT_ITEM]: 'old.client.jwt',
    [CLERK_INDEXED_ITEM]: 'old.db.jwt',
  });
}

describe('(a) the first launch after a reinstall', () => {
  it("the app's registry lists every item but the index, written this phone only", async () => {
    native.store = (await import('../../lib/__tests__/fake-secure-store')).fakeSecureStore();
    const { KEYCHAIN_OPTIONS: options, secureKeys } = await import('../../lib/secure-store');
    expect(await secureKeys.keys()).toEqual(LISTED_KEYS);
    expect(LISTED_KEYS).not.toContain(SECURE_KEY_INDEX);
    expect(options).toEqual({ keychainAccessible: 7 });
  });

  it('deletes every item, the indexed ones too, then writes the marker', async () => {
    const { secure, registry } = lastInstall(JSON.stringify([CLERK_INDEXED_ITEM]));
    const marker = memoryStorage();
    expect(await checkInstall({ openMarker: () => marker, keys: registry })).toBe('wiped');
    expect([...secure.items.keys()]).toEqual([]);
    expect(marker.getItem(INSTALL_MARKER_KEY)).toBe(INSTALL_MARKER_VALUE);
  });

  it('an unreadable index still loses every registry item, by name', async () => {
    const { secure, registry } = lastInstall('{not json');
    secure.items.delete(CLERK_INDEXED_ITEM);
    expect(await checkInstall({ openMarker: memoryStorage, keys: registry })).toBe('wiped');
    expect([...secure.items.keys()]).toEqual([]);
  });

  it("runs before the first read: Clerk's token cache reads only after the last delete", async () => {
    const { secure, registry } = lastInstall(JSON.stringify([CLERK_INDEXED_ITEM]));
    await checkInstall({ openMarker: memoryStorage, keys: registry });
    const lastDelete = secure.calls.map((call) => call.op).lastIndexOf('delete');
    expect(await createTokenCache(registry).getToken(CLERK_CLIENT_ITEM)).toBeNull();
    const reads = secure.calls
      .map((call, position) => ({ ...call, position }))
      .filter((call) => call.op === 'get' && call.key === CLERK_CLIENT_ITEM);
    expect(reads).toHaveLength(1);
    expect(reads[0].position).toBeGreaterThan(lastDelete);
  });

  it('the root layout mounts the sign-in root inside the gate', () => {
    const root = read('app/_layout.tsx');
    expect(root.indexOf('<AuthRoot>')).toBeGreaterThan(root.indexOf('<InstallGate>'));
    expect(root.indexOf('<Stack')).toBeLessThan(root.indexOf('</InstallGate>'));
  });
});

type Phone = Awaited<ReturnType<typeof usedPhone>>;
type StoreOptions = Partial<Pick<ClearUserDataDeps, 'storage' | 'storagePersistent'>>;

/** Clerk's port: its sign-out notes whether its client item was still there. */
function clerkProvider(phone: Phone, signOut?: () => Promise<void>) {
  const clerkSignOut = async () => {
    native.order.push(`clerk (item there: ${phone.secure.items.has(CLERK_CLIENT_ITEM)})`);
    await signOut?.();
  };
  return createClerkProvider(
    { getToken: async () => 'session.jwt', signOut: clerkSignOut },
    { expiry: createExpirySignal(), secureKeys: phone.registry },
  );
}

/** The app's leaving over the phone. */
function leaveOver(
  phone: Phone,
  provider: ClearUserDataDeps['provider'],
  { storage = () => phone.storage, storagePersistent = () => true }: StoreOptions = {},
) {
  return createLeave({
    queryClient: phone.queryClient,
    persister: phone.persister,
    provider,
    keys: phone.registry,
    storage,
    storagePersistent,
  });
}

const SIGNED_OUT = {
  keychain: KEPT_KEYCHAIN,
  store: [...PHONE_ENTRIES].sort(),
  cache: false,
  marker: INSTALL_MARKER_VALUE,
};

describe('(b) leaving: one clearUserData', () => {
  it("Sign out: Clerk with its item, then every item of the person's goes", async () => {
    const phone = await usedPhone();
    await leaveOver(phone, clerkProvider(phone)).signOut();
    expect(native.order).toEqual(['clerk (item there: true)']);
    expect(leftovers(phone)).toEqual(SIGNED_OUT);
    expect(phone.secure.items.get(SECURE_KEY_INDEX)).toBe('[]');
    expect(phone.queryClient.getQueryCache().getAll()).toEqual([]);
  });

  it('a session the server ended: the same clearing', async () => {
    const phone = await usedPhone();
    await leaveOver(phone, clerkProvider(phone)).endSession();
    expect(native.order).toEqual(['clerk (item there: true)']);
    expect(leftovers(phone)).toEqual(SIGNED_OUT);
  });

  it("writes every item this phone only, and never deletes the store's key", async () => {
    const phone = await usedPhone();
    await leaveOver(phone, clerkProvider(phone)).signOut();
    const sets = phone.secure.calls.filter((call) => call.op === 'set');
    sets.forEach((call) => expect(call.options, call.key).toBe(KEYCHAIN_OPTIONS));
    const deleted = phone.secure.calls
      .filter((call) => call.op === 'delete')
      .map((call) => call.key);
    expect(deleted).not.toContain(STORAGE_KEY_ITEM);
  });

  it("a sign-out Clerk refuses (offline) deletes nothing of the person's but the cache", async () => {
    const phone = await usedPhone();
    const before = leftovers(phone);
    const offline = clerkProvider(phone, async () => Promise.reject(new Error('offline')));
    await expect(leaveOver(phone, offline).signOut()).rejects.toThrow();
    expect(native.order).toEqual(['clerk (item there: true)']);
    const store = before.store.filter((key) => key !== QUERY_CACHE_STORAGE_KEY);
    expect(leftovers(phone)).toEqual({ ...before, store, cache: false });
  });

  it('an ended session Clerk cannot sign out (offline, revoked elsewhere) still clears the phone', async () => {
    const phone = await usedPhone();
    const offline = clerkProvider(phone, async () => Promise.reject(new Error('offline')));
    await expect(leaveOver(phone, offline).endSession()).resolves.toBeUndefined();
    expect(native.order).toEqual(['clerk (item there: true)']);
    expect(leftovers(phone)).toEqual(SIGNED_OUT);
  });

  it('a store entry that will not delete costs the store its key, and still fails the sign-out', async () => {
    const phone = await usedPhone();
    const storage = () => ({
      keys: phone.storage.keys,
      removeItem: (key: string) => {
        if (key === PERSON_ENTRY) throw new Error('mmkv');
        phone.storage.removeItem(key);
      },
    });
    const leave = leaveOver(phone, clerkProvider(phone), { storage });
    await expect(leave.signOut()).rejects.toThrow('could not delete 1 encrypted store');
    expect(leftovers(phone).keychain).toEqual([SECURE_KEY_INDEX]);
    expect(leftovers(phone).store).toEqual([PERSON_ENTRY, ...PHONE_ENTRIES].sort());
  });

  it('a launch whose store fell back to memory deletes the key of the file it never opened', async () => {
    const phone = await usedPhone();
    await leaveOver(phone, clerkProvider(phone), { storagePersistent: () => false }).signOut();
    expect(phone.secure.items.has(STORAGE_KEY_ITEM)).toBe(false);
  });

  it('fails the sign-out when the store was not emptied and its key would not delete', async () => {
    const phone = await usedPhone();
    phone.secure.failOn('delete', STORAGE_KEY_ITEM);
    const leave = leaveOver(phone, clerkProvider(phone), { storagePersistent: () => false });
    await expect(leave.signOut()).rejects.toThrow('could not delete the encrypted store key');
    expect(leftovers(phone).keychain).toEqual(KEPT_KEYCHAIN);
  });

  it('every way out runs it: Sign out and an ended session, never the provider alone', () => {
    const signOut = read('src/app-state/use-sign-out.ts');
    expect(signOut).toContain('const { signOut: leave } = useLeave();');
    expect(signOut).toContain('endSession().catch(');
    expect(signOut).not.toContain('provider.signOut()');
    const wiring = read('src/session/use-leave.ts');
    expect(wiring).toContain('keys: secureKeys,');
    expect(wiring).toContain('storage: appStorage,');
  });
});
