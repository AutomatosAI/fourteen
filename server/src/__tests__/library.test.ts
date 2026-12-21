// The moves library (PRD-006; docs/api.md, "The moves library"): the job that reads the copy a page at
// a time, the three routes, a picture read when a move is first opened, and the lookup's link from a
// workout's move. The copy is a fake at the transport's port, so nothing here opens a socket.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createLibraryCopy, PAGE_SIZE } from '../library/client.js';
import { LIBRARY_TURNED_AWAY_MS, RETRY_MS, ROUND_EVERY_MS, refreshLibrary } from '../library/job.js';
import { SEARCH_PAGE } from '../library/routes.js';
import { BASE, fakeCopy, libraryExercise, type FakeCopyWorld } from '../library/__tests__/fake-copy.js';
import { listOf } from '../moves/list.js';
import { LOOKED_AT } from '../moves/__tests__/fake-wger.js';
import { png } from '../moves/__tests__/pictures.js';
import { WgerError } from '../moves/transport.js';
import { english } from '../moves/__tests__/fake-wger.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { consented, signedUp, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const named = (id: number, name: string, over: Readonly<Record<string, unknown>> = {}) =>
  libraryExercise(id, { translations: [english({ name })], ...over });

/** Four moves in the copy: two of one kit, one with no picture, one with other muscles. */
const FOUR = [
  named(3, 'Goblet squat'),
  named(5, 'Plank', { images: [], equipment: [{ name: 'Gym mat' }] }),
  named(7, 'Bench press', { equipment: [{ name: 'Barbell' }, { name: 'Bench' }], muscles: [{ name: 'Pectoralis major', name_en: 'Chest' }] }),
  named(9, 'Barbell 100% squat_', { equipment: [{ name: 'Barbell' }] }),
];

type World = Readonly<{ h: Harness; copy: FakeCopyWorld; ana: Someone }>;

async function world(exercises: readonly unknown[] = FOUR, options: Readonly<{ withCopy?: boolean; list?: ReturnType<typeof listOf> }> = {}): Promise<World> {
  const { world: copy, get } = fakeCopy();
  copy.exercises = [...exercises];
  const library = options.withCopy === false ? {} : { library: createLibraryCopy({ baseUrl: BASE, get }) };
  const h = await harness(db, { ...library, moves: { list: options.list ?? [] } });
  return { h, copy, ana: await consented(h) };
}

const later = (h: Harness, ms: number): void => {
  h.clock.now = new Date(h.clock.now.getTime() + ms);
};

/** The job, at the clock's time, then a minute later. */
async function minutes(h: Harness, count: number): Promise<void> {
  for (let at = 0; at < count; at += 1) {
    await refreshLibrary(h.deps, h.clock.now);
    later(h, 60_000);
  }
}

const pages = (copy: FakeCopyWorld): number => copy.asked.filter((url) => url.includes('exerciseinfo')).length;

type Summary = { id: number; name: string; muscles: string[]; kit: string[]; picture: boolean };
type Searched = { moves: Summary[]; next: number | null };
const searching = (h: Harness, who: Someone, payload: unknown) =>
  h.request({ method: 'POST', url: '/v1/moves/library/search', headers: who.headers, payload: payload as object });
const search = async (h: Harness, who: Someone, payload: object = {}): Promise<Searched> => {
  const answer = await searching(h, who, payload);
  expect(answer.statusCode).toBe(200);
  return answer.json<Searched>();
};
const names = async (h: Harness, who: Someone, payload: object = {}) => (await search(h, who, payload)).moves.map((move) => move.name);
const open = (h: Harness, who: Someone, id: number | string) => h.request({ method: 'GET', url: `/v1/moves/library/${id}`, headers: who.headers });

describe('the job', () => {
  it('reads the copy a page a run, then nothing more until the next round', async () => {
    const many = Array.from({ length: PAGE_SIZE * 2 + 1 }, (_, at) => named(at + 1, `Move ${at + 1}`));
    const { h, copy, ana } = await world(many);
    await minutes(h, 1);
    expect((await search(h, ana)).moves).toHaveLength(SEARCH_PAGE);
    await minutes(h, 10);
    expect(pages(copy)).toBe(3);
    expect(copy.asked.filter((url) => url.includes('exerciseinfo'))).toEqual([0, PAGE_SIZE, PAGE_SIZE * 2].map((offset) => `${BASE}/api/v2/exerciseinfo/?limit=${PAGE_SIZE}&offset=${offset}&ordering=id`));
    later(h, ROUND_EVERY_MS);
    await minutes(h, 1);
    expect(pages(copy)).toBe(4);
    expect(h.logs.join('\n')).toContain(`"event":"library.read","count":${PAGE_SIZE * 2 + 1}`);
  });

  it('runs on one server at a time: two at the same instant read once', async () => {
    const { h, copy } = await world();
    await Promise.all([refreshLibrary(h.deps, h.clock.now), refreshLibrary(h.deps, h.clock.now), refreshLibrary(h.deps, h.clock.now)]);
    expect(pages(copy)).toBe(1);
  });

  it('deletes at a round’s end a move the copy no longer gives, or no longer may be shown', async () => {
    const { h, copy, ana } = await world();
    await minutes(h, 1);
    copy.exercises = [FOUR[0], named(5, 'Plank', { translations: [english({ name: 'Plank', license: 9 })] }), FOUR[2]];
    later(h, ROUND_EVERY_MS);
    await minutes(h, 1);
    expect(await names(h, ana)).toEqual(['Bench press', 'Goblet squat']);
  });

  it('keeps what it has when a page fails, and reads that page again ten minutes later', async () => {
    const { h, copy, ana } = await world();
    await minutes(h, 1);
    later(h, ROUND_EVERY_MS);
    copy.failing = new WgerError('timeout');
    await minutes(h, 5);
    expect(pages(copy)).toBe(2);
    expect(await names(h, ana)).toHaveLength(4);
    expect(h.logs.join('\n')).toContain('"event":"library.read_failed","count":0,"kind":"timeout"');
    copy.failing = null;
    later(h, RETRY_MS);
    await minutes(h, 1);
    expect(pages(copy)).toBe(3);
  });

  it('reads nothing for a day once the copy turns a call away', async () => {
    for (const status of [401, 403, 429, 503]) {
      const { h, copy } = await world();
      copy.failing = new WgerError('refused', status);
      await minutes(h, 60);
      expect(pages(copy)).toBe(1);
      copy.failing = null;
      later(h, LIBRARY_TURNED_AWAY_MS);
      await minutes(h, 1);
      expect(pages(copy)).toBe(2);
    }
  });

  it('reads nothing while CATALOGUE_URL is not set, and the library is empty', async () => {
    const { h, copy, ana } = await world(FOUR, { withCopy: false });
    await h.jobs();
    expect(copy.asked).toEqual([]);
    expect(await search(h, ana)).toEqual({ moves: [], next: null });
  });

  it('runs with the others, and sends the copy an offset and nothing else', async () => {
    const { h, copy, ana } = await world();
    await search(h, ana, { search: 'MARK-NAME' });
    await h.jobs();
    expect(pages(copy)).toBe(1);
    expect(copy.asked.join('\n')).not.toContain('MARK-NAME');
    expect(h.logs.join('\n')).not.toContain('job.failed');
  });
});

describe('POST /v1/moves/library/search', () => {
  it('lists every move by name, each with its muscles, its kit and whether it has a picture', async () => {
    const { h, ana } = await world();
    await minutes(h, 1);
    const { moves, next } = await search(h, ana);
    expect(next).toBeNull();
    expect(moves.map((move) => move.name)).toEqual(['Barbell 100% squat_', 'Bench press', 'Goblet squat', 'Plank']);
    expect(moves.find((move) => move.name === 'Plank')).toEqual({ id: 5, name: 'Plank', muscles: ['Hamstrings'], kit: ['Gym mat'], picture: false });
  });

  it('finds words anywhere in a name, whatever their capitals and spaces, and as text only', async () => {
    const { h, ana } = await world();
    await minutes(h, 1);
    expect(await names(h, ana, { search: '  SQUAT ' })).toEqual(['Barbell 100% squat_', 'Goblet squat']);
    expect(await names(h, ana, { search: '%' })).toEqual(['Barbell 100% squat_']);
    expect(await names(h, ana, { search: '_' })).toEqual(['Barbell 100% squat_']);
    expect(await names(h, ana, { search: '\\' })).toEqual([]);
    expect(await names(h, ana, { search: '   ' })).toHaveLength(4);
  });

  it('filters by a muscle it works, mainly or besides, and by a kind of kit', async () => {
    const { h, ana } = await world();
    await minutes(h, 1);
    expect(await names(h, ana, { muscle: 'Chest' })).toEqual(['Bench press']);
    expect(await names(h, ana, { muscle: 'Glutes' })).toHaveLength(4);
    expect(await names(h, ana, { kit: 'Barbell' })).toEqual(['Barbell 100% squat_', 'Bench press']);
    expect(await names(h, ana, { kit: 'Barbell', muscle: 'Chest', search: 'bench' })).toEqual(['Bench press']);
    expect(await names(h, ana, { kit: 'barbell' })).toEqual([]);
  });

  it('pages through, with the next page’s place', async () => {
    const many = Array.from({ length: SEARCH_PAGE + 2 }, (_, at) => named(at + 1, `Move ${String(at + 1).padStart(3, '0')}`));
    const { h, ana } = await world(many);
    await minutes(h, 2);
    const first = await search(h, ana);
    expect([first.moves.length, first.next]).toEqual([SEARCH_PAGE, SEARCH_PAGE]);
    const last = await search(h, ana, { from: first.next });
    expect([last.moves.map((move) => move.name), last.next]).toEqual([['Move 041', 'Move 042'], null]);
  });

  it('takes nothing but its four fields, each in its bounds', async () => {
    const { h, ana } = await world();
    for (const payload of [{ search: 'a'.repeat(61) }, { muscle: '' }, { kit: 'x'.repeat(61) }, { from: -1 }, { from: 1.5 }, { from: 5001 }, { search: 7 }, { group: 'x' }]) {
      expect(errorOf(await searching(h, ana, payload)).code).toBe('invalid_request');
    }
    expect((await searching(h, ana, { search: null, muscle: null, kit: null, from: 0 })).statusCode).toBe(200);
  });

  it('logs no words that were searched for', async () => {
    const { h, ana } = await world();
    await search(h, ana, { search: 'MARK-NAME squat', muscle: 'MARK-MUSCLE' });
    expect(h.logs.join('\n')).not.toMatch(/MARK-/);
  });
});

describe('GET /v1/moves/library/filters', () => {
  it('gives every muscle and kind of kit there is, each once, in order', async () => {
    const { h, ana } = await world();
    await minutes(h, 1);
    const answer = await h.request({ method: 'GET', url: '/v1/moves/library/filters', headers: ana.headers });
    expect(answer.json()).toEqual({ muscles: ['Chest', 'Glutes', 'Hamstrings'], kit: ['Barbell', 'Bench', 'Gym mat', 'Kettlebell'] });
  });
});

describe('GET /v1/moves/library/{id}', () => {
  it('is the move, its picture read from the copy the first time and kept, each with its credit', async () => {
    const { h, copy, ana } = await world();
    await minutes(h, 1);
    const answer = await open(h, ana, 3);
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toEqual({
      move: {
        id: 3,
        name: 'Goblet squat',
        muscles: ['Hamstrings'],
        also: ['Glutes'],
        kit: ['Kettlebell'],
        picture: { id: expect.any(String) as string, width: 40, height: 30 },
        steps: ['Hold it at your chest.', 'Sit down between your knees.', 'Stand up.'],
        credit: {
          picture: { author: 'Everkinetic', licence: 'CC-BY-SA 4', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/deed.en' },
          words: { author: 'A Writer', licence: 'CC-BY-SA 3', licenceUrl: 'https://creativecommons.org/licenses/by-sa/3.0/deed.en' },
          source: `${BASE}/en/exercise/3/view`,
        },
      },
    });
    const asked = copy.asked.length;
    expect(copy.asked.at(-1)).toBe(`${BASE}/media/exercise-images/3/one.400.png`);
    const again = await open(h, ana, 3);
    expect(copy.asked).toHaveLength(asked);
    const id = again.json<{ move: { picture: { id: string } } }>().move.picture.id;
    const bytes = await h.request({ method: 'GET', url: `/v1/moves/pictures/${id}`, headers: ana.headers });
    expect([bytes.statusCode, bytes.headers['content-type'], bytes.rawPayload.equals(png(40, 30))]).toEqual([200, 'image/png', true]);
  });

  it('has no picture when the copy cannot give it, and asks again the next time', async () => {
    const { h, copy, ana } = await world();
    await minutes(h, 1);
    copy.pictureFailing = new WgerError('not_a_picture', 200);
    const first = await open(h, ana, 3);
    expect(first.json()).toMatchObject({ move: { picture: null, credit: { picture: null }, steps: expect.any(Array) as unknown[] } });
    expect(h.logs.join('\n')).toContain('"event":"library.picture_failed","count":3,"kind":"not_a_picture"');
    copy.pictureFailing = null;
    expect((await open(h, ana, 3)).json()).toMatchObject({ move: { picture: { width: 40 } } });
  });

  it('shows a move with no picture, and deletes a picture no move uses at a round’s end', async () => {
    const { h, copy, ana } = await world();
    await minutes(h, 1);
    expect((await open(h, ana, 5)).json()).toMatchObject({ move: { name: 'Plank', picture: null, credit: { picture: null } } });
    const id = (await open(h, ana, 3)).json<{ move: { picture: { id: string } } }>().move.picture.id;
    copy.exercises = [named(3, 'Goblet squat', { images: [] }), FOUR[1], FOUR[2]];
    later(h, ROUND_EVERY_MS);
    await minutes(h, 1);
    expect((await h.request({ method: 'GET', url: `/v1/moves/pictures/${id}`, headers: ana.headers })).statusCode).toBe(404);
    expect((await db.query('SELECT 1 FROM library_pictures')).rows).toEqual([]);
  });

  it('answers 404 not_found for a move it does not have', async () => {
    const { h, ana } = await world();
    await minutes(h, 1);
    for (const id of [4, 0, -3, 'x', '3.0', '99999999999']) {
      const answer = await open(h, ana, id);
      expect([answer.statusCode, errorOf(answer).code]).toEqual([404, 'not_found']);
    }
  });

  it('needs the person signed in and agreed, as the library’s other routes do', async () => {
    const { h } = await world();
    const someone = await signedUp(h);
    expect((await h.request({ method: 'GET', url: '/v1/moves/library/3' })).statusCode).toBe(401);
    expect(errorOf(await open(h, someone, 3)).code).toBe('consent_required');
    expect(errorOf(await searching(h, someone, {})).code).toBe('consent_required');
    expect(errorOf(await h.request({ method: 'GET', url: '/v1/moves/library/filters', headers: someone.headers })).code).toBe('consent_required');
  });
});

describe('a workout’s move, looked up', () => {
  type Looked = { moves: { name: string; picture: unknown; library: number | null; credit: { source: string } }[] };
  const lookup = async (h: Harness, who: Someone, asked: readonly string[]) =>
    (await h.request({ method: 'POST', url: '/v1/moves/lookup', headers: who.headers, payload: { names: asked } })).json<Looked>().moves;

  it('names the library’s move of the same name, and never one that is only near', async () => {
    const { h, ana } = await world();
    await minutes(h, 1);
    const found = await lookup(h, ana, ['  goblet  SQUAT', 'Planks', 'Bench']);
    expect(found).toEqual([
      { name: '  goblet  SQUAT', picture: null, steps: null, credit: { picture: null, steps: null, source: `${BASE}/en/exercise/3/view` }, library: 3 },
    ]);
  });

  it('names the exercise the checked list gives a name, and of two of one name, the one with a picture', async () => {
    const list = listOf([{ name: 'Front plank', wger: 5, picture: LOOKED_AT }]);
    const twins = [...FOUR, named(1, 'Plank', { images: [] }), named(11, 'Bench press')];
    const { h, ana } = await world(twins, { list });
    await minutes(h, 1);
    const found = await lookup(h, ana, ['Front plank', 'Plank', 'Bench press']);
    expect(found.map((move) => [move.name, move.library])).toEqual([
      ['Front plank', 5],
      ['Plank', 1],
      ['Bench press', 7],
    ]);
  });

  it('names the move the list of other names gives it, before one of its own name, or that one when the library lacks it', async () => {
    const moves = [named(615, 'Squats'), named(1951, 'Slow Squat'), named(1002, "Child's pose")];
    const both = await world(moves);
    await minutes(both.h, 1);
    const found = await lookup(both.h, both.ana, ['squats', 'Child’s pose', 'Slow Squat', 'Hopping']);
    expect(found.map((move) => [move.name, move.library])).toEqual([
      ['squats', 1951],
      ['Child’s pose', 1002],
      ['Slow Squat', 1951],
    ]);
    const without = await world(moves.slice(0, 1));
    await minutes(without.h, 1);
    expect((await lookup(without.h, without.ana, ['Squats', 'Child’s pose'])).map((move) => [move.name, move.library])).toEqual([['Squats', 615]]);
  });
});
