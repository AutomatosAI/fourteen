// The look on the phone (look-choice.ts): Night match for a phone with nothing stored or a value
// this app does not know, each look read back as saved under its own key beside the theme
// choice's, and a store that fails logged without stopping the app. That the look stays through a
// sign-out is src/session/__tests__/leave.test.ts.

import { afterEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../lib/logger';
import { memoryStorage, type KeyValueStorage } from '../../storage/encrypted-storage';
import { LOOK_STORAGE_KEY, parseLook, readLook, saveLook } from '../look-choice';
import { THEME_CHOICE_STORAGE_KEY } from '../theme-choice';
import { LOOK_IDS } from '../tokens';

function failingStorage(): KeyValueStorage {
  const fail = () => {
    throw new Error('mmkv unavailable');
  };
  return { getItem: fail, setItem: fail, removeItem: fail };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the look, parsed', () => {
  it('reads each look by its id', () => {
    for (const look of LOOK_IDS) expect(parseLook(look)).toBe(look);
  });

  it('reads nothing, or anything it does not know, as Night match', () => {
    for (const raw of [null, undefined, '', 'Classic', 'night', 'dark', 42, {}, ['classic']]) {
      expect(parseLook(raw)).toBe('night-match');
    }
  });
});

describe('the look on the phone (MMKV)', () => {
  it('starts on Night match, saves under its own key and reads back', () => {
    const storage = memoryStorage();
    expect(readLook(storage)).toBe('night-match');
    expect(saveLook(storage, 'late-licence')).toBe(true);
    expect(storage.getItem(LOOK_STORAGE_KEY)).toBe('late-licence');
    expect(readLook(storage)).toBe('late-licence');
  });

  it("is its own key, beside the theme choice's, never the same one", () => {
    expect(LOOK_STORAGE_KEY).toBe('automatos.look');
    expect(LOOK_STORAGE_KEY).not.toBe(THEME_CHOICE_STORAGE_KEY);
    const storage = memoryStorage();
    saveLook(storage, 'classic');
    expect(storage.getItem(THEME_CHOICE_STORAGE_KEY)).toBeNull();
  });

  it('reads a stored value it does not know as Night match', () => {
    const storage = memoryStorage();
    storage.setItem(LOOK_STORAGE_KEY, 'neon');
    expect(readLook(storage)).toBe('night-match');
  });

  it('logs a store that fails and carries on: Night match on read, false on save', () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    expect(readLook(failingStorage())).toBe('night-match');
    expect(saveLook(failingStorage(), 'classic')).toBe(false);
    expect(warn.mock.calls.map(([message]) => message)).toEqual([
      expect.stringContaining('could not read the look'),
      expect.stringContaining('could not save the look'),
    ]);
  });
});
