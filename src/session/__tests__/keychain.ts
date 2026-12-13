// The app's key registry over a fake keychain, with the app's fixed keys, for the session tests.
import { fakeSecureStore, KEYCHAIN_OPTIONS } from '../../lib/__tests__/fake-secure-store';
import { createSecureKeyRegistry } from '../../lib/secure-keys';
import { STORAGE_KEY_ITEM } from '../../storage/encrypted-storage';
import { CLERK_CLIENT_ITEM } from '../../storage/secure-registry';

export { CLERK_CLIENT_ITEM };

export function keychainWith(initial: Record<string, string> = {}) {
  const store = fakeSecureStore(initial);
  const registry = createSecureKeyRegistry({
    store,
    options: KEYCHAIN_OPTIONS,
    fixedKeys: [STORAGE_KEY_ITEM, CLERK_CLIENT_ITEM],
  });
  return { store, registry };
}
