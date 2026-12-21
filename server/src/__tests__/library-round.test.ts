// The moves library's round when the copy goes wrong (PRD-006 US-602; library/job.ts, library/store.ts):
// a round that keeps nothing, or far less than before, empties nothing; a stalled server's late write
// changes nothing; and a workout's move is never linked to a kept move whose words may no longer be
// shown. The copy is a fake at the transport's port, so nothing here opens a socket.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createLibraryCopy, PAGE_SIZE } from '../library/client.js';
import { LIBRARY_CLAIM_MS, ROUND_EVERY_MS, refreshLibrary } from '../library/job.js';
import { KEPT_SHARE_MIN, mayPrune } from '../library/store.js';
import { BASE, fakeCopy, libraryExercise, type FakeCopyWorld } from '../library/__tests__/fake-copy.js';
import { english } from '../moves/__tests__/fake-wger.js';
import { harness, type Harness } from './support/harness.js';
import { consented, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const named = (id: number, name: string, over: Readonly<Record<string, unknown>> = {}) =>
  libraryExercise(id, { translations: [english({ name })], ...over });
/** A move the copy now gives under a licence that is not on the list. */
const unlicensed = (id: number) => named(id, `Move ${id}`, { translations: [english({ name: `Move ${id}`, license: 9 })] });

const FOUR = [named(3, 'Goblet squat'), named(5, 'Plank'), named(7, 'Bench press'), named(9, 'Deadlift')];

type World = Readonly<{ h: Harness; copy: FakeCopyWorld; ana: Someone }>;

async function world(): Promise<World> {
  const { world: copy, get } = fakeCopy();
  copy.exercises = [...FOUR];
  const h = await harness(db, { library: createLibraryCopy({ baseUrl: BASE, get }) });
  return { h, copy, ana: await consented(h) };
}

const later = (h: Harness, ms: number): void => {
  h.clock.now = new Date(h.clock.now.getTime() + ms);
};

async function minutes(h: Harness, count: number): Promise<void> {
  for (let at = 0; at < count; at += 1) {
    await refreshLibrary(h.deps, h.clock.now);
    later(h, 60_000);
  }
}

const pages = (copy: FakeCopyWorld): number => copy.asked.filter((url) => url.includes('exerciseinfo')).length;
const kept = async (): Promise<number> => (await db.query('SELECT wger_exercise FROM library_moves')).rows.length;
const pictures = async (): Promise<number> => (await db.query('SELECT id FROM library_pictures')).rows.length;
const open = (h: Harness, who: Someone, id: number) => h.request({ method: 'GET', url: `/v1/moves/library/${id}`, headers: who.headers });

/** A round read, then the copy changed, then the next round read. */
async function nextRound(h: Harness, copy: FakeCopyWorld, exercises: readonly unknown[]): Promise<void> {
  copy.exercises = [...exercises];
  later(h, ROUND_EVERY_MS);
  await minutes(h, 1);
}

describe('a round that keeps too few', () => {
  it('needs a move kept, and at least the named share of those held', () => {
    expect(KEPT_SHARE_MIN).toBe(0.5);
    expect([mayPrune(0, 0), mayPrune(0, 4), mayPrune(1, 4), mayPrune(2, 4), mayPrune(4, 4), mayPrune(5, 4)]).toEqual([false, false, false, true, true, true]);
  });

  it('deletes nothing, moves or pictures, when every exercise fails its checks, and says so', async () => {
    for (const broken of [FOUR.map((move) => unlicensed((move as { id: number }).id)), FOUR.map(() => ({ id: 'a change of shape' }))]) {
      const { h, copy, ana } = await world();
      await minutes(h, 1);
      expect((await open(h, ana, 3)).statusCode).toBe(200);
      await nextRound(h, copy, broken);
      expect([await kept(), await pictures()]).toEqual([4, 1]);
      expect(h.logs.join('\n')).toContain('"event":"library.read_short","count":0');
    }
  });

  it('deletes nothing when the round keeps under half the moves held', async () => {
    const { h, copy } = await world();
    await minutes(h, 1);
    await nextRound(h, copy, [FOUR[0]]);
    expect(await kept()).toBe(4);
    expect(h.logs.join('\n')).toContain('"event":"library.read_short","count":1');
  });

  it('takes a first page with no exercises as a failure: the library stays, and the page is read again', async () => {
    const { h, copy } = await world();
    await minutes(h, 1);
    await nextRound(h, copy, []);
    expect(await kept()).toBe(4);
    expect(h.logs.join('\n')).toContain('"event":"library.read_failed","count":0,"kind":"unreadable"');
    expect(h.logs.join('\n')).not.toContain('library.read_short');
  });
});

describe('a stalled server', () => {
  it('cannot move a round another server has finished, or start a new one, with a late write', async () => {
    const { h, copy } = await world();
    const { store } = h.deps.library;
    const stalled = await store.claim({ now: h.clock.now, holdUntil: new Date(h.clock.now.getTime() + LIBRARY_CLAIM_MS), roundDueBefore: new Date(0) });
    expect(stalled).not.toBeNull();
    if (stalled === null) return;
    later(h, LIBRARY_CLAIM_MS + 1);
    await minutes(h, 1);
    expect(pages(copy)).toBe(1);
    await store.advance(stalled, PAGE_SIZE, h.clock.now);
    await store.hold(stalled, new Date(h.clock.now.getTime() + ROUND_EVERY_MS * 4));
    expect(await store.finish(stalled, h.clock.now)).toMatchObject({ fenced: false, pruned: false });
    await minutes(h, 5);
    expect(pages(copy)).toBe(1);
    later(h, ROUND_EVERY_MS);
    await minutes(h, 1);
    expect(pages(copy)).toBe(2);
  });
});

describe('a workout’s move, looked up', () => {
  it('is never linked to a kept move whose words are under a licence no longer used', async () => {
    const { h, ana } = await world();
    await minutes(h, 1);
    await db.query("UPDATE library_moves SET words_licence = 'A licence no longer used' WHERE wger_exercise = 3");
    const answer = await h.request({ method: 'POST', url: '/v1/moves/lookup', headers: ana.headers, payload: { names: ['Goblet squat', 'Plank'] } });
    expect(answer.json<{ moves: { name: string; library: number | null }[] }>().moves.map((move) => [move.name, move.library])).toEqual([['Plank', 5]]);
    expect((await open(h, ana, 3)).statusCode).toBe(404);
  });
});
