// A phone that one person has used, for the user-data tests (US-021j): the keychain (a fake
// expo-secure-store under the app's registry lists: the store's key, and Clerk's items written
// through it), the encrypted store and the install marker's own file (memory stores), and the
// query cache persisted into the store. The store holds the person's entries and the phone's own
// choices (Light / Dark / System, and the look). A test file that imports this mocks expo-secure-store first.

import { persistQueryClientSave } from '@tanstack/react-query-persist-client';

import {
  createQueryClient,
  createQueryPersister,
  persistOptions,
  QUERY_CACHE_STORAGE_KEY,
} from '../../../api/query-client';
import { queryKeys } from '../../../api/query-keys';
import { fakeSecureStore, KEYCHAIN_OPTIONS } from '../../../lib/__tests__/fake-secure-store';
import { createSecureKeyRegistry } from '../../../lib/secure-keys';
import { INSTALL_MARKER_KEY, INSTALL_MARKER_VALUE } from '../../../session/config';
import { memoryStorage } from '../../../storage/encrypted-storage';
import { CLERK_CLIENT_ITEM, LISTED_KEYS, STORAGE_KEY_ITEM } from '../../../storage/secure-registry';
import { LOOK_STORAGE_KEY } from '../../../styles/look-choice';
import { THEME_CHOICE_STORAGE_KEY } from '../../../styles/theme-choice';

/** A key Clerk might ask its token cache for besides its client item: known only to the index. */
export const CLERK_INDEXED_ITEM = '__clerk_db_jwt';
export const STORE_KEY = 'A'.repeat(32);

/** A person's entry in the encrypted store beside the query cache (a later wave's data). */
export const PERSON_ENTRY = 'fourteen.person-entry';

/** The phone's own choices: Light / Dark / System, and the look. */
export const PHONE_ENTRIES: readonly string[] = Object.freeze([
  THEME_CHOICE_STORAGE_KEY,
  LOOK_STORAGE_KEY,
]);

/** The keychain: the store's key, the registry over it. */
export function keychainOf(initial: Record<string, string> = {}) {
  const secure = fakeSecureStore({ [STORAGE_KEY_ITEM]: STORE_KEY, ...initial });
  const registry = createSecureKeyRegistry({
    store: secure,
    options: KEYCHAIN_OPTIONS,
    fixedKeys: LISTED_KEYS,
  });
  return { secure, registry };
}

async function storeOf(ownerId: string) {
  const storage = memoryStorage();
  [PERSON_ENTRY, ...PHONE_ENTRIES].forEach((key) => storage.setItem(key, 'kept'));
  const queryClient = createQueryClient();
  const persister = createQueryPersister(storage);
  queryClient.setQueryData(queryKeys.me(), { id: ownerId });
  await persistQueryClientSave({ queryClient, ...persistOptions(persister, ownerId) });
  return { storage, queryClient, persister };
}

/** A phone signed in: Clerk's items in the keychain, the cache saved, the marker written. */
export async function usedPhone(ownerId = 'user_1') {
  const { secure, registry } = keychainOf();
  await registry.write(CLERK_CLIENT_ITEM, 'client.jwt');
  await registry.write(CLERK_INDEXED_ITEM, 'db.jwt');
  const store = await storeOf(ownerId);
  const marker = memoryStorage();
  marker.setItem(INSTALL_MARKER_KEY, INSTALL_MARKER_VALUE);
  return { secure, registry, marker, ...store };
}

/** What the person's items left behind: their keys, and whether the cache is still saved. */
export function leftovers(phone: Awaited<ReturnType<typeof usedPhone>>) {
  return {
    keychain: [...phone.secure.items.keys()].sort(),
    store: [...phone.storage.keys()].sort(),
    cache: phone.storage.getItem(QUERY_CACHE_STORAGE_KEY) !== null,
    marker: phone.marker.getItem(INSTALL_MARKER_KEY),
  };
}
