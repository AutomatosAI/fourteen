// What the phone keeps for itself: read through a schema (a wrong or unreadable entry reads as the
// fallback), written and removed, and a store that refuses is answered, never thrown, and logged by
// the key alone.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { memoryStorage } from '../../storage/encrypted-storage';
import { dropKept, readKept, writeKept, type KeptStore } from '../kept';
import { logger } from '../logger';

const Schema = z.object({ on: z.boolean() });
const KEY = 'fourteen.test-entry';
const FALLBACK = Object.freeze({ on: false });

const refusing: KeptStore = {
  getItem: () => {
    throw new Error('locked 87.3');
  },
  setItem: () => {
    throw new Error('full 87.3');
  },
  removeItem: () => {
    throw new Error('locked 87.3');
  },
};

afterEach(() => vi.restoreAllMocks());

describe('kept entries', () => {
  it('writes, reads and removes one entry', () => {
    const store = memoryStorage();
    expect(writeKept(store, KEY, { on: true })).toBe(true);
    expect(readKept(store, KEY, Schema, FALLBACK)).toEqual({ on: true });
    expect(dropKept(store, KEY)).toBe(true);
    expect(readKept(store, KEY, Schema, FALLBACK)).toBe(FALLBACK);
  });

  it('reads a wrong or broken entry as the fallback', () => {
    const store = memoryStorage();
    store.setItem(KEY, '{not json');
    expect(readKept(store, KEY, Schema, FALLBACK)).toBe(FALLBACK);
    store.setItem(KEY, JSON.stringify({ on: 'yes' }));
    expect(readKept(store, KEY, Schema, FALLBACK)).toBe(FALLBACK);
  });

  it('a store that refuses is answered, and only the key is logged', () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    expect(readKept(refusing, KEY, Schema, FALLBACK)).toBe(FALLBACK);
    expect(writeKept(refusing, KEY, { on: true })).toBe(false);
    expect(dropKept(refusing, KEY)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(3);
    for (const call of warn.mock.calls) {
      expect(call.slice(1)).toEqual([KEY]);
      expect(JSON.stringify(call)).not.toContain('87.3');
    }
  });
});
