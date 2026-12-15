// The kilos lifted never leave the phone (PRD-002 US-204), as weight's never do (US-109): no query
// key names them, the persisted cache never holds them, no log line carries them, and nothing under
// src/lifted reaches the API, the query cache or the network. The request bodies themselves are
// held by src/api/__tests__/request-bodies.test.ts (no key of kilos, at any depth).

import { describe, expect, it } from 'vitest';

import { writeKept } from '../../lib/kept';
import {
  cacheTextWith,
  keySegments,
  loggedWith,
  reachingFiles,
} from '../../lib/__tests__/phone-only';
import { memoryStorage } from '../../storage/encrypted-storage';
import { LIFTED_STORAGE_KEY, NOTHING_LIFTED, withLifted } from '../lifted';
import { QUERY_CACHE_STORAGE_KEY } from '../../api/query-client';

const LIFTED_WORDS = /lift|kilo|\bkgs?\b/i;
/** A distinctive value: found in the cache text, it could only have come from the kilos. */
const KG = 47.25;

describe('the kilos lifted stay on the phone', () => {
  it('no query key, of any family, names them', () => {
    expect(keySegments().filter((segment) => LIFTED_WORDS.test(segment))).toEqual([]);
  });

  it('the persisted cache never holds them, even when an answer carries them', async () => {
    const storage = memoryStorage();
    const lifted = withLifted(NOTHING_LIFTED, 'Goblet squat', KG, { now: 2, startedAt: 1 });
    writeKept(storage, LIFTED_STORAGE_KEY, lifted);
    expect(LIFTED_STORAGE_KEY).not.toBe(QUERY_CACHE_STORAGE_KEY);
    const cache = await cacheTextWith(storage, { liftedKg: KG, kilos: { squat: KG } });
    expect(cache.length).toBeGreaterThan(0);
    expect(cache).not.toMatch(LIFTED_WORDS);
    expect(cache).not.toContain(String(KG));
  });

  it('no log line anywhere in the app passes them', () => {
    expect(loggedWith(/lift|kilo|\bkgs?\b|typed/i)).toEqual([]);
  });

  it('nothing under src/lifted reaches the API, the query cache or the network', () => {
    expect(reachingFiles('lifted')).toEqual([]);
  });
});
