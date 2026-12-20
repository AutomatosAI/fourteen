// Pictures of the moves (PRD-004 US-414; docs/api.md, "Pictures of the moves"): the copy the job
// keeps, the two routes, and the list Trainer is asked to use.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { firstWords } from '../drafts/asks.js';
import { BASE, LOOKED_AT, UPLOADED_LATER, exercise, fakeWger, image, type FakeWgerWorld } from '../moves/__tests__/fake-wger.js';
import { png } from '../moves/__tests__/pictures.js';
import { refreshMoves } from '../moves/job.js';
import { LISTED_MOVES, listOf, preferNamesWords } from '../moves/list.js';
import { moveView } from '../moves/routes.js';
import { WgerError } from '../moves/transport.js';
import { createWger } from '../moves/wger.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { consented, signedUp, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const LIST = listOf([
  { name: 'Goblet squat', wger: 203, picture: LOOKED_AT },
  { name: 'Plank', wger: 238, picture: LOOKED_AT },
  { name: 'Front plank', wger: 238, picture: LOOKED_AT },
]);
const DAY_MS = 86_400_000;

type World = Readonly<{ h: Harness; wger: FakeWgerWorld; ana: Someone }>;

async function world(list = LIST): Promise<World> {
  const { world: wger, get } = fakeWger();
  wger.exercises.set(203, exercise(203));
  wger.exercises.set(238, exercise(238, { images: [] }));
  const h = await harness(db, { moves: { list, wger: createWger({ baseUrl: BASE, get }) } });
  return { h, wger, ana: await consented(h) };
}

/** The job, at the clock's time, then a minute later. */
async function minutes(h: Harness, count: number): Promise<void> {
  for (let at = 0; at < count; at += 1) {
    await refreshMoves(h.deps, h.clock.now);
    h.clock.now = new Date(h.clock.now.getTime() + 60_000);
  }
}

const later = (h: Harness, ms: number): void => {
  h.clock.now = new Date(h.clock.now.getTime() + ms);
};

type Looked = Readonly<{
  moves: { name: string; picture: { id: string; width: number; height: number } | null; steps: string[] | null; credit: Record<string, unknown> }[];
}>;

const lookup = (h: Harness, who: Someone, names: unknown) =>
  h.request({ method: 'POST', url: '/v1/moves/lookup', headers: who.headers, payload: { names } });
const looked = async (h: Harness, who: Someone, names: readonly string[]) => (await lookup(h, who, names)).json<Looked>().moves;
const read = (h: Harness, who: Someone, id: string) => h.request({ method: 'GET', url: `/v1/moves/pictures/${id}`, headers: who.headers });

describe('POST /v1/moves/lookup', () => {
  it('answers a listed move with its picture, its steps and the credit of each, by the name asked', async () => {
    const { h, ana } = await world();
    await minutes(h, 2);
    const [move, ...rest] = await looked(h, ana, ['  goblet   SQUAT ', 'Handstand']);
    expect(rest).toEqual([]);
    expect(move).toEqual({
      name: '  goblet   SQUAT ',
      picture: { id: expect.any(String) as string, width: 40, height: 30 },
      steps: ['Hold it at your chest.', 'Sit down between your knees.', 'Stand up.'],
      credit: {
        picture: { author: 'Everkinetic', licence: 'CC-BY-SA 4', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/deed.en' },
        steps: { author: 'A Writer', licence: 'CC-BY-SA 3', licenceUrl: 'https://creativecommons.org/licenses/by-sa/3.0/deed.en' },
        source: `${BASE}/en/exercise/203/view`,
      },
      library: null,
    });
  });

  it('answers steps alone when there is no picture, under every name the list gives it', async () => {
    const { h, ana } = await world();
    await minutes(h, 2);
    const found = await looked(h, ana, ['Plank', 'Front plank', 'Plank']);
    expect(found.map((move) => [move.name, move.picture, move.steps?.length, move.credit.picture])).toEqual([
      ['Plank', null, 3, null],
      ['Front plank', null, 3, null],
    ]);
  });

  it('leaves out a listed move nothing is kept for, and never guesses a near name', async () => {
    const { h, ana } = await world();
    expect(await looked(h, ana, ['Goblet squat'])).toEqual([]);
    await minutes(h, 2);
    expect(await looked(h, ana, ['Goblet squats', 'Squat', 'constructor', '__proto__'])).toEqual([]);
  });

  it('asks wger for nothing, whatever is looked up', async () => {
    const { h, ana, wger } = await world();
    await looked(h, ana, ['Goblet squat', 'Handstand']);
    expect(wger.asked).toEqual([]);
  });

  it('takes 1 to 36 names of 1 to 60 characters and nothing else', async () => {
    const { h, ana } = await world();
    expect((await lookup(h, ana, Array.from({ length: 36 }, (_, at) => `Move ${at}`))).statusCode).toBe(200);
    expect((await lookup(h, ana, ['é'.repeat(60)])).statusCode).toBe(200);
    for (const names of [[], Array.from({ length: 37 }, (_, at) => `Move ${at}`), ['a'.repeat(61)], ['  '], [7], 'Plank', null]) {
      expect(errorOf(await lookup(h, ana, names)).code).toBe('invalid_request');
    }
    const extra = await h.request({ method: 'POST', url: '/v1/moves/lookup', headers: ana.headers, payload: { names: ['Plank'], group: 'x' } });
    expect(extra.statusCode).toBe(400);
  });

  it('logs no name that was asked for', async () => {
    const { h, ana } = await world();
    await looked(h, ana, ['MARK-NAME squat']);
    expect(h.logs.join('\n')).not.toContain('MARK-NAME');
  });
});

describe('GET /v1/moves/pictures/{id}', () => {
  it('serves the bytes as they came, with a photo’s headers', async () => {
    const { h, ana } = await world();
    await minutes(h, 1);
    const [move] = await looked(h, ana, ['Goblet squat']);
    const answer = await read(h, ana, move?.picture?.id ?? '');
    expect(answer.statusCode).toBe(200);
    expect(answer.rawPayload.equals(png(40, 30))).toBe(true);
    expect(answer.headers).toMatchObject({
      'content-type': 'image/png',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'",
      'content-disposition': 'inline',
    });
  });

  it('answers 404 picture_not_found for any other id', async () => {
    const { h, ana } = await world();
    for (const id of ['5b0c9a3e-1f2d-4c6b-9e8a-7d6c5b4a3f21', '203', 'x']) {
      const answer = await read(h, ana, id);
      expect([answer.statusCode, errorOf(answer).code]).toEqual([404, 'picture_not_found']);
    }
  });

  it('needs the person signed in and agreed', async () => {
    const { h } = await world();
    const someone = await signedUp(h);
    expect((await h.request({ method: 'GET', url: '/v1/moves/pictures/x' })).statusCode).toBe(401);
    expect(errorOf(await read(h, someone, 'x')).code).toBe('consent_required');
  });
});

describe('a credit', () => {
  const credit = { author: 'Everkinetic', licence: 'CC-BY-SA 4' };
  const picture = { id: 'p', width: 4, height: 3, source: 's', ...credit };
  const steps = { steps: ['Stand.'], source: 's', ...credit };

  it('is there for every picture and every steps text shown, with its licence and the licence’s address', () => {
    const view = moveView('Plank', { picture, steps });
    for (const one of [view?.credit.picture, view?.credit.steps]) {
      expect(one?.author).not.toBe('');
      expect(one?.licence).not.toBe('');
      expect(one?.licenceUrl).toMatch(/^https:\/\//);
    }
  });

  it('with no licence this server knows shows nothing at all', () => {
    for (const licence of ['', 'All rights reserved']) {
      expect(moveView('Plank', { picture: { ...picture, licence }, steps })).toMatchObject({ picture: null, credit: { picture: null } });
      expect(moveView('Plank', { picture, steps: { ...steps, licence } })).toMatchObject({ steps: null, credit: { steps: null } });
      expect(moveView('Plank', { picture: { ...picture, licence }, steps: null })).toBeNull();
    }
  });

  it('cannot be kept without a licence: the database refuses it', async () => {
    const { h } = await world();
    const what = { type: 'image/png' as const, width: 4, height: 3, bytes: png(4, 3), author: 'A', licence: '' };
    await expect(h.deps.moves.store.keepPicture({ exercise: 203, source: 's', at: h.clock.now, what })).rejects.toThrow();
    await expect(h.deps.moves.store.keepSteps({ exercise: 203, source: 's', at: h.clock.now, what: { steps: ['x'], author: 'A', licence: '' } })).rejects.toThrow();
  });
});

describe('the job', () => {
  it('asks for one exercise a run, each once a week', async () => {
    const { h, wger } = await world();
    await minutes(h, 1);
    expect(wger.asked.filter((url) => url.includes('exerciseinfo'))).toEqual([`${BASE}/api/v2/exerciseinfo/203/`]);
    await minutes(h, 30);
    expect(wger.asked.filter((url) => url.includes('exerciseinfo'))).toHaveLength(2);
    later(h, 7 * DAY_MS);
    await minutes(h, 5);
    expect(wger.asked.filter((url) => url.includes('exerciseinfo'))).toHaveLength(4);
  });

  it('runs on one server at a time: two at the same instant ask once', async () => {
    const { h, wger } = await world();
    await Promise.all([refreshMoves(h.deps, h.clock.now), refreshMoves(h.deps, h.clock.now), refreshMoves(h.deps, h.clock.now)]);
    expect(wger.asked.filter((url) => url.includes('exerciseinfo'))).toHaveLength(1);
    later(h, 30_000);
    await refreshMoves(h.deps, h.clock.now);
    expect(wger.asked.filter((url) => url.includes('exerciseinfo'))).toHaveLength(1);
  });

  it('sends wger an exercise’s number and nothing else', async () => {
    const { h, wger, ana } = await world();
    await looked(h, ana, ['MARK-NAME']);
    await minutes(h, 2);
    for (const url of wger.asked) expect(url).toMatch(/\/api\/v2\/(exerciseinfo\/(203|238)|license)\/$|\/media\//);
    expect(wger.asks.every((ask) => Object.keys(ask).sort().join() === 'accept,maxBytes')).toBe(true);
  });

  it('keeps the copy when a later fetch fails, and tries again the next week', async () => {
    const { h, wger, ana } = await world();
    await minutes(h, 2);
    const [before] = await looked(h, ana, ['Goblet squat']);
    for (const failing of [new WgerError('timeout'), new WgerError('network'), new WgerError('unreadable', 200), new WgerError('refused', 404), new WgerError('private_address')]) {
      later(h, 7 * DAY_MS);
      wger.failing = failing;
      await minutes(h, 3);
      expect((await looked(h, ana, ['Goblet squat']))[0]).toEqual(before);
    }
    later(h, 7 * DAY_MS);
    wger.failing = null;
    wger.picture = { type: 'image/png', bytes: png(40, 30, 90) };
    await minutes(h, 3);
    const [after] = await looked(h, ana, ['Goblet squat']);
    expect(after?.picture?.id).not.toBe(before?.picture?.id);
  });

  it('keeps the old picture when only the picture fails, and the steps are still brought up to date', async () => {
    const { h, wger, ana } = await world();
    await minutes(h, 2);
    const [before] = await looked(h, ana, ['Goblet squat']);
    later(h, 7 * DAY_MS);
    wger.exercises.set(203, exercise(203, { translations: [{ language: 2, description: '<p>New words.</p>', license: 2, license_author: 'B' }] }));
    wger.pictureFailing = new WgerError('not_a_picture', 200);
    await minutes(h, 2);
    const [after] = await looked(h, ana, ['Goblet squat']);
    expect([after?.picture, after?.steps]).toEqual([before?.picture, ['New words.']]);
    expect(h.logs.join('\n')).toContain('"event":"move.fetch_failed","count":203,"kind":"not_a_picture"');
  });

  it('keeps a picture’s id while its bytes are the same', async () => {
    const { h, ana } = await world();
    await minutes(h, 2);
    const [before] = await looked(h, ana, ['Goblet squat']);
    later(h, 7 * DAY_MS);
    await minutes(h, 2);
    expect((await looked(h, ana, ['Goblet squat']))[0]?.picture?.id).toBe(before?.picture?.id);
  });

  it('takes the picture away when wger now says a model made it', async () => {
    const { h, wger, ana } = await world();
    await minutes(h, 2);
    later(h, 7 * DAY_MS);
    wger.exercises.set(203, exercise(203, { images: [image({ is_ai_generated: true })] }));
    await minutes(h, 2);
    expect((await looked(h, ana, ['Goblet squat']))[0]).toMatchObject({ picture: null, credit: { picture: null } });
  });

  it('asks for nothing more for a day once wger turns a call away', async () => {
    for (const status of [401, 403, 429, 503]) {
      const { h, wger } = await world();
      wger.failing = new WgerError('refused', status);
      await minutes(h, 60);
      expect(wger.asked).toHaveLength(1);
      wger.failing = null;
      later(h, DAY_MS);
      await minutes(h, 1);
      expect(wger.asked.length).toBeGreaterThan(1);
    }
  });

  it('deletes what the list no longer names, and asks for nothing with an empty list', async () => {
    const { h, wger, ana } = await world();
    await minutes(h, 2);
    const [move] = await looked(h, ana, ['Goblet squat']);
    const before = wger.asked.length;
    await refreshMoves({ ...h.deps, moves: { ...h.deps.moves, list: [] } }, h.clock.now);
    later(h, 8 * DAY_MS);
    await refreshMoves({ ...h.deps, moves: { ...h.deps.moves, list: [] } }, h.clock.now);
    expect(wger.asked).toHaveLength(before);
    expect((await read(h, ana, move?.picture?.id ?? '')).statusCode).toBe(404);
    for (const table of ['move_pictures', 'move_steps', 'move_fetches']) expect((await db.query(`SELECT 1 FROM ${table}`)).rows).toEqual([]);
  });

  it('runs with the others, and its failure stops none of them', async () => {
    const { h, wger } = await world();
    await h.jobs();
    expect(wger.asked.length).toBeGreaterThan(0);
    expect(h.logs.join('\n')).not.toContain('job.failed');
  });
});

describe('the list', () => {
  it('is a list of names, each once with the picture looked at, and refuses anything else', () => {
    expect(Array.isArray(LISTED_MOVES)).toBe(true);
    for (const rows of [
      [{ name: 'Plank', wger: 1, picture: LOOKED_AT }, { name: ' plank', wger: 2, picture: LOOKED_AT }],
      [{ name: 'Plank', wger: 1, picture: LOOKED_AT }, { name: 'PLANK', wger: 2, picture: LOOKED_AT }],
      [{ name: '', wger: 1, picture: LOOKED_AT }],
      [{ name: 'Plank', wger: 0, picture: LOOKED_AT }],
      [{ name: 'Plank', wger: 1 }],
      [{ name: 'Plank', wger: 1, picture: 'x' }],
      [{ name: 'Plank', wger: 1, picture: LOOKED_AT, note: 'x' }],
      [{ name: 'Plank', wger: 1, picture: LOOKED_AT }, { name: 'Front plank', wger: 1, picture: UPLOADED_LATER }],
    ]) {
      expect(() => listOf(rows)).toThrow();
    }
  });

  it('asks Trainer for its names, the first of each exercise, and says nothing while empty', () => {
    expect(preferNamesWords(LIST)).toBe('Prefer these names for moves, whenever one is the move you mean: Goblet squat, Plank.');
    expect(preferNamesWords([])).toBe('');
  });

  it('is in the words of a workout’s draft, and never in a recipe’s', () => {
    const workout = firstWords({ kind: 'workout', ask: { minutes: 20, kit: 'none', focus: 'legs', note: null } });
    const recipe = firstWords({ kind: 'recipe', ask: { minutes: 30, serves: 2, have: null, avoid: null } });
    expect(workout).toContain(preferNamesWords());
    expect(workout).not.toContain('undefined');
    expect(recipe).not.toContain('Prefer these names');
  });
});
