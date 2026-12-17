// The kilos lifted never leave the phone (PRD-002 US-204), as weight's never do (US-109): no query
// key names them, the persisted cache never holds them, no log line carries them, and nothing under
// src/lifted reaches the API, the query cache or the network. The request bodies themselves are
// held by src/api/__tests__/request-bodies.test.ts (no key of kilos, at any depth). The same for what
// PRD-004 US-412 keeps beside them: whether every rep was done, and where the person is in each
// programme (src/programmes/steps): the step, the week it moved up in and when each was done.

import { describe, expect, it } from 'vitest';

import { writeKept } from '../../lib/kept';
import {
  cacheTextWith,
  keySegments,
  loggedWith,
  reachingFiles,
} from '../../lib/__tests__/phone-only';
import { memoryStorage } from '../../storage/encrypted-storage';
import { NO_STEPS, STEPS_STORAGE_KEY, withFinished, withKept } from '../../programmes/steps/record';
import { programmeItem } from '../../programmes/__tests__/fixtures';
import { LIFTED_STORAGE_KEY, NOTHING_LIFTED, withEveryRep, withLifted } from '../lifted';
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

describe('every rep done, and the steps of a programme, stay on the phone', () => {
  /** The names they are kept by, as they would read in the cache's text. */
  const KEPT_NAMES = /"(full|upIn|doneAt|following|startedOn|touchedAt|step)"/;
  const DONE_AT = 1_797_000_047_251;
  const { id } = programmeItem();
  const steps = withFinished(
    withKept(NO_STEPS, id, { type: 'strength', replyId: 'r-phone-only', now: 1 }),
    { id, session: 0, weeks: 4, hit: true, day: '2026-12-17', now: DONE_AT },
  );

  it('no query key, of any family, names them', () => {
    expect(keySegments().filter((each) => /step|hit|rep\b|skip/i.test(each))).toEqual([]);
  });

  it('the persisted cache never holds them, even when a programme’s answer carries them', async () => {
    const storage = memoryStorage();
    const lifted = withLifted(NOTHING_LIFTED, 'Goblet squat', KG, { now: 2, startedAt: 1 });
    const results = [{ name: 'Goblet squat', full: true }];
    writeKept(storage, LIFTED_STORAGE_KEY, withEveryRep(lifted, results, 1));
    writeKept(storage, STEPS_STORAGE_KEY, steps);
    const cache = await cacheTextWith(storage, {
      full: true,
      step: 3,
      upIn: '2026-12-14',
      doneAt: DONE_AT,
      following: id,
    });
    expect(cache).toContain(id);
    expect(cache).not.toMatch(KEPT_NAMES);
    expect(cache).not.toContain(String(DONE_AT));
    expect(cache).not.toContain('r-phone-only');
  });

  it('no log line anywhere in the app passes them', () => {
    expect(loggedWith(/\bsteps?\b|\bhit\b|skipped|\bfull\b|doneAt|upIn/)).toEqual([]);
  });

  it('nothing under src/programmes/steps reaches the API, the query cache or the network', () => {
    expect(reachingFiles('programmes/steps')).toEqual([]);
  });
});
