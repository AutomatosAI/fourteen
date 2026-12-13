import { describe, expect, it } from 'vitest';

import { SECURE_KEY_INDEX } from '../../lib/secure-keys';
import { memoryStorage, STORAGE_KEY_ITEM } from '../../storage/encrypted-storage';
import { INSTALL_MARKER_KEY, INSTALL_MARKER_VALUE } from '../config';
import { checkInstall } from '../install-marker';
import { CLERK_CLIENT_ITEM, keychainWith } from './keychain';

const CLERK_SESSION_ITEM = '__clerk_session_cache';

/** The keychain an earlier install left behind: iOS keeps it after the app is deleted. */
function leftovers() {
  return keychainWith({
    [SECURE_KEY_INDEX]: JSON.stringify([CLERK_SESSION_ITEM]),
    [CLERK_CLIENT_ITEM]: 'old.clerk.jwt',
    [CLERK_SESSION_ITEM]: 'old.session',
    [STORAGE_KEY_ITEM]: 'A'.repeat(32),
  });
}

describe('the reinstall wipe (KC9)', () => {
  it('a new install deletes every registered item, then marks itself', async () => {
    const { store, registry } = leftovers();
    const marker = memoryStorage();
    expect(await checkInstall({ openMarker: () => marker, keys: registry })).toBe('wiped');
    expect([...store.items.keys()]).toEqual([]);
    expect(marker.getItem(INSTALL_MARKER_KEY)).toBe(INSTALL_MARKER_VALUE);
  });

  it('the marker is written only after the last delete', async () => {
    const { store, registry } = leftovers();
    const order: string[] = [];
    const marker = {
      getItem: () => null,
      setItem: () => {
        order.push(`marker after ${store.calls.filter((call) => call.op === 'delete').length}`);
      },
    };
    await checkInstall({ openMarker: () => marker, keys: registry });
    // three items (two fixed, one indexed), then the index itself
    expect(order).toEqual(['marker after 4']);
  });

  it('an unreadable key index still loses the fixed items (deleted by name)', async () => {
    const { store, registry } = keychainWith({
      [SECURE_KEY_INDEX]: '{not json',
      [CLERK_CLIENT_ITEM]: 'old.clerk.jwt',
    });
    const marker = memoryStorage();
    expect(await checkInstall({ openMarker: () => marker, keys: registry })).toBe('wiped');
    expect([...store.items.keys()]).toEqual([]);
  });

  it('an install that has run before deletes nothing', async () => {
    const { store, registry } = leftovers();
    const marker = memoryStorage();
    marker.setItem(INSTALL_MARKER_KEY, INSTALL_MARKER_VALUE);
    expect(await checkInstall({ openMarker: () => marker, keys: registry })).toBe('known');
    expect(store.calls).toEqual([]);
  });

  it('a keychain locked before the first unlock deletes nothing and writes no marker', async () => {
    const { store, registry } = leftovers();
    store.failOn('get', SECURE_KEY_INDEX);
    const marker = memoryStorage();
    expect(await checkInstall({ openMarker: () => marker, keys: registry })).toBe('unchecked');
    expect(store.calls.filter((call) => call.op === 'delete')).toEqual([]);
    expect(marker.getItem(INSTALL_MARKER_KEY)).toBeNull();
  });

  it('a delete that fails writes no marker, so the next launch wipes again', async () => {
    const { store, registry } = leftovers();
    store.failOn('delete', CLERK_SESSION_ITEM);
    const marker = memoryStorage();
    expect(await checkInstall({ openMarker: () => marker, keys: registry })).toBe('unchecked');
    expect(marker.getItem(INSTALL_MARKER_KEY)).toBeNull();
  });

  it('a marker file that cannot be opened deletes nothing', async () => {
    const { store, registry } = leftovers();
    const openMarker = () => {
      throw new Error('mmkv failed');
    };
    expect(await checkInstall({ openMarker, keys: registry })).toBe('unchecked');
    expect(store.calls).toEqual([]);
  });

  it('the next launch is known, though the wipe deleted the encrypted store key', async () => {
    const marker = memoryStorage();
    await checkInstall({ openMarker: () => marker, keys: leftovers().registry });
    const { store, registry } = keychainWith();
    expect(await checkInstall({ openMarker: () => marker, keys: registry })).toBe('known');
    expect(store.calls).toEqual([]);
  });
});
