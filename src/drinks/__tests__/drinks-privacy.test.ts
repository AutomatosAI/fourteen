// The drinks a week and what one costs never leave the phone (PRD-002 US-208): no query key names
// them, the persisted cache never holds them, no log line carries them, and nothing under
// src/drinks reaches the API, the query cache or the network, so no request can carry them.

import { describe, expect, it } from 'vitest';

import { QUERY_CACHE_STORAGE_KEY } from '../../api/query-client';
import { writeKept } from '../../lib/kept';
import {
  cacheTextWith,
  keySegments,
  loggedWith,
  reachingFiles,
} from '../../lib/__tests__/phone-only';
import { memoryStorage } from '../../storage/encrypted-storage';
import { DRINKS_STORAGE_KEY } from '../drinks';

const DRINKS_WORDS = /drinks?|cost|money|currenc|perWeek|kept/i;
/** Distinctive values: found in the cache text, they could only have come from the answers. */
const PER_WEEK = 37;
const COST = 6.85;

describe('the drinks answers stay on the phone', () => {
  it('no query key, of any family, names them', () => {
    expect(keySegments().filter((segment) => DRINKS_WORDS.test(segment))).toEqual([]);
  });

  it('the persisted cache never holds them, even when an answer carries them', async () => {
    const storage = memoryStorage();
    writeKept(storage, DRINKS_STORAGE_KEY, { perWeek: PER_WEEK, cost: COST, currency: '€' });
    expect(DRINKS_STORAGE_KEY).not.toBe(QUERY_CACHE_STORAGE_KEY);
    const cache = await cacheTextWith(storage, { drinksPerWeek: PER_WEEK, costEach: COST });
    expect(cache.length).toBeGreaterThan(0);
    expect(cache).not.toMatch(/perWeek|costEach|drinksPerWeek/);
    expect(cache).not.toContain(String(COST));
    expect(cache).not.toContain(`:${PER_WEEK}`);
  });

  it('no log line anywhere in the app passes them', () => {
    expect(loggedWith(/drinks?\b|perWeek|\bcost|money|usual/i)).toEqual([]);
  });

  it('nothing under src/drinks reaches the API, the query cache or the network', () => {
    expect(reachingFiles('drinks')).toEqual([]);
  });
});
