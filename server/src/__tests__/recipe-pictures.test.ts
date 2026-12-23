// The pictures on recipes and workouts as the app reads them (PRD-009 US-901 and US-902; docs/api.md,
// "A recipe's picture", "A workout's picture"): the picture's own route, `picture` on the library's
// rows and items and on the book's, and the workout's picture from the moves' copy kept here.

import { readFileSync } from 'node:fs';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadRecipePictures, type RecipePictures } from '../book/pictures.js';
import type { LibraryItem } from '../book/library-store.js';
import type { LibraryItemView, LibraryView } from '../book/library-view.js';
import { recipePicture, workoutPicture } from '../book/picture-schemas.js';
import type { BookItemView } from '../book/view.js';
import { goodFolder, hashOf, largeOf, smallOf } from '../book/__tests__/support/recipe-pictures.js';
import { createLogger } from '../logger.js';
import { png } from '../moves/__tests__/pictures.js';
import type { ListedMove } from '../moves/list.js';
import { PICTURES_BURST } from '../routes/recipe-pictures.js';
import { errorOf, harness, type Harness, type HarnessOptions } from './support/harness.js';
import { consented, signedUp, startGroup, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';

const SOUP = 'chef-red-lentil-and-carrot-soup';

let db: TestDb;
let pictures: RecipePictures;

beforeAll(async () => {
  db = await testDb();
  const folder = goodFolder([SOUP]);
  pictures = loadRecipePictures(folder.dir, createLogger(() => undefined));
  folder.remove();
});
afterAll(() => db.close());

const move = (name: string) => ({ name, reps: 10, seconds: null, rest: 30, note: null });
const workout = (main: readonly string[], warmUp: readonly string[] = []) => ({
  kind: 'workout',
  title: 'Legs',
  minutes: 20,
  kit: [],
  parts: [
    ...(warmUp.length === 0 ? [] : [{ part: 'warm_up', rounds: 1, moves: warmUp.map(move) }]),
    { part: 'main', rounds: 3, moves: main.map(move) },
  ],
});

/** Moves the list names, each with a picture kept unless `kept` is false. */
const LIST: readonly ListedMove[] = [
  ['Goblet squat', 100],
  ['Plank', 200],
  ['Marked one', 984],
  ['Marked two', 1230],
  ['Marked three', 1231],
  ['Unfetched', 300],
].map(([name, wger], at) => ({ name: name as string, wger: wger as number, picture: `5b0f2c1e-0000-4000-8000-00000000000${at}` }));

async function world(options: HarnessOptions = {}): Promise<Readonly<{ h: Harness; ana: Someone }>> {
  const h = await harness(db, { recipePictures: pictures, moves: { list: LIST }, ...options });
  for (const { wger } of LIST.filter((row) => row.name !== 'Unfetched')) {
    const what = { author: 'A person', licence: 'CC-BY-SA 3', type: 'image/png' as const, width: 4, height: 3, bytes: png(4, 3, wger % 250) };
    await h.deps.moves.store.keepPicture({ exercise: wger, source: 'https://wger.test/x', at: h.clock.now, what });
  }
  return { h, ana: await consented(h, 'Ana') };
}

const get = (h: Harness, who: Someone, url: string) => h.request({ method: 'GET', url, headers: who.headers });
const save = async (h: Harness, who: Someone, content: unknown, by: string | null = null): Promise<BookItemView> => {
  const answer = await h.request({ method: 'POST', url: '/v1/book', headers: who.headers, payload: { content, by } });
  expect(answer.statusCode).toBe(201);
  return answer.json<{ item: BookItemView }>().item;
};
const mine = async (h: Harness, who: Someone): Promise<readonly BookItemView[]> =>
  (await get(h, who, '/v1/book')).json<{ mine: BookItemView[] }>().mine;
const soupOf = async (h: Harness): Promise<LibraryItem> => (await h.deps.chat.bookLibrary.one(SOUP)) as LibraryItem;
const libraryOf = async (h: Harness, who: Someone): Promise<LibraryView> => (await get(h, who, '/v1/book/library')).json<LibraryView>();

describe('the image the server runs from', () => {
  it('carries the pictures and their list', () => {
    const here = (name: string): string => readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8');
    expect(here('Dockerfile')).toContain('COPY assets ./assets\n');
    expect(here('.dockerignore')).not.toMatch(/assets|\.jpg|\.json/u);
  });
});

describe('GET /v1/book/library/pictures/{id}', () => {
  it('sends the large and the small picture, to be kept, as a JPEG and nothing else', async () => {
    const { h, ana } = await world();
    for (const bytes of [largeOf(SOUP), smallOf(SOUP)]) {
      const answer = await get(h, ana, `/v1/book/library/pictures/${hashOf(bytes)}`);
      expect(answer.statusCode).toBe(200);
      expect(answer.rawPayload).toEqual(bytes);
      expect(answer.headers).toMatchObject({
        'content-type': 'image/jpeg',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'",
        'cache-control': 'private, max-age=31536000, immutable',
      });
    }
  });

  it('is 404 picture_not_found for any other id, whatever its shape, and is not to be kept', async () => {
    const { h, ana } = await world();
    for (const id of ['0'.repeat(32), hashOf(largeOf(SOUP)).toUpperCase(), 'x', SOUP, '..%2Fpictures.json']) {
      const answer = await get(h, ana, `/v1/book/library/pictures/${id}`);
      expect([id, answer.statusCode, errorOf(answer).code]).toEqual([id, 404, 'picture_not_found']);
      expect(answer.headers['cache-control'] ?? '').not.toContain('immutable');
    }
  });

  it('has a limit of its own: a list of them leaves the person’s other calls alone, and past it is 429', async () => {
    const { h, ana } = await world({ tuning: { personBurst: 8 } });
    const url = `/v1/book/library/pictures/${hashOf(smallOf(SOUP))}`;
    const asked = async (count: number) => {
      const answers = [];
      for (let one = 0; one < count; one += 1) answers.push((await get(h, ana, url)).statusCode);
      return [...new Set(answers)];
    };
    expect(await asked(46)).toEqual([200]);
    expect((await get(h, ana, '/v1/me')).statusCode).toBe(200);
    expect(await asked(PICTURES_BURST - 46)).toEqual([200]);
    const over = await get(h, ana, url);
    expect([over.statusCode, errorOf(over).code, over.headers['retry-after']]).toEqual([429, 'limit_reached', '1']);
    expect((await get(h, ana, '/v1/me')).statusCode).toBe(200);
  });

  it('needs the person signed in and agreed, and no group', async () => {
    const { h } = await world();
    const url = `/v1/book/library/pictures/${hashOf(largeOf(SOUP))}`;
    expect((await h.request({ method: 'GET', url })).statusCode).toBe(401);
    expect(errorOf(await get(h, await signedUp(h), url)).code).toBe('consent_required');
  });
});

describe('a recipe’s picture', () => {
  it('is on its row and its item, and null where there is none', async () => {
    const { h, ana } = await world();
    const { recipes } = await libraryOf(h, ana);
    const row = recipes.find((one) => one.id === SOUP);
    expect(recipePicture.parse(row?.picture)).toEqual(pictures.of(SOUP));
    expect(recipes.filter((one) => one.picture !== null)).toHaveLength(1);
    const item = (await get(h, ana, `/v1/book/library/${SOUP}`)).json<{ item: LibraryItemView }>().item;
    expect(item.picture).toEqual(row?.picture);
  });

  it('stays with a saved copy while its content is the same, whoever it says wrote it', async () => {
    const { h, ana } = await world();
    await startGroup(h, ana);
    const soup = (await soupOf(h)).content;
    const kept = await save(h, ana, soup, 'chef');
    const unclaimed = await save(h, ana, soup);
    expect([kept.picture, unclaimed.picture]).toEqual([pictures.of(SOUP), pictures.of(SOUP)]);
    expect((await mine(h, ana)).map((item) => item.picture)).toEqual([pictures.of(SOUP), pictures.of(SOUP)]);
    expect((await h.request({ method: 'PUT', url: `/v1/book/${kept.id}/share`, headers: ana.headers })).statusCode).toBe(204);
    const book = (await get(h, ana, '/v1/book')).json<{ group: BookItemView[] }>();
    expect(book.group.map((item) => item.picture)).toEqual([pictures.of(SOUP)]);
    const copy = await h.request({ method: 'POST', url: `/v1/book/${kept.id}/copy`, headers: ana.headers });
    expect(copy.json<{ item: BookItemView }>().item.picture).toEqual(pictures.of(SOUP));
  });

  it('goes with any edit', async () => {
    const { h, ana } = await world();
    const soup = (await soupOf(h)).content;
    const edited = await save(h, ana, { ...soup, title: 'My soup' });
    expect(edited.picture).toBeNull();
  });
});

describe('a workout’s picture', () => {
  const pictureOf = async (main: readonly string[], warmUp: readonly string[] = []) => {
    const { h, ana } = await world();
    return (await save(h, ana, workout(main, warmUp))).picture;
  };

  it('is the first move of the main part that has one, named as the workout names it', async () => {
    const picture = workoutPicture.parse(await pictureOf(['No such move', 'Unfetched', '  goblet   SQUAT ', 'Plank'], ['Plank']));
    expect(picture).toMatchObject({ move: 'goblet SQUAT', width: 4, height: 3 });
  });

  it('is what POST /v1/moves/lookup answers for that move', async () => {
    const { h, ana } = await world();
    const item = await save(h, ana, workout(['Plank']));
    const lookup = await h.request({ method: 'POST', url: '/v1/moves/lookup', headers: ana.headers, payload: { names: ['Plank'] } });
    const [found] = lookup.json<{ moves: { picture: object }[] }>().moves;
    expect(item.picture).toEqual({ ...found?.picture, move: 'Plank' });
  });

  it('passes over wger’s 984, 1230 and 1231', async () => {
    expect(await pictureOf(['Marked one', 'Marked two', 'Marked three', 'Plank'])).toMatchObject({ move: 'Plank' });
    expect(await pictureOf(['Marked one', 'Marked two', 'Marked three'])).toBeNull();
  });

  it('is null with no move of the main part that has one, whatever the warm-up holds', async () => {
    expect(await pictureOf(['Unfetched', 'No such move'], ['Plank'])).toBeNull();
  });

  it('is looked for before a save or a copy is written, so a lookup that fails keeps nothing', async () => {
    let down = false;
    const breaking = (deps: Parameters<NonNullable<HarnessOptions['around']>>[0]) => {
      const kept = (ids: readonly number[]) => (down ? Promise.reject(new Error('down')) : deps.moves.store.kept(ids));
      return { ...deps, moves: { ...deps.moves, store: { ...deps.moves.store, kept } } };
    };
    const { h, ana } = await world({ around: breaking });
    await startGroup(h, ana);
    const shared = await save(h, ana, workout(['Plank']));
    await h.request({ method: 'PUT', url: `/v1/book/${shared.id}/share`, headers: ana.headers });
    down = true;
    const added = await h.request({ method: 'POST', url: '/v1/book', headers: ana.headers, payload: { content: workout(['Goblet squat']), by: null } });
    const copied = await h.request({ method: 'POST', url: `/v1/book/${shared.id}/copy`, headers: ana.headers });
    expect([added.statusCode, copied.statusCode]).toEqual([500, 500]);
    down = false;
    expect((await mine(h, ana)).map((item) => item.id)).toEqual([shared.id]);
  });

  it('is on the library’s rows and items, the kept copy read once for the whole list', async () => {
    let reads = 0;
    const counted = (deps: Parameters<NonNullable<HarnessOptions['around']>>[0]) => ({
      ...deps,
      moves: { ...deps.moves, store: { ...deps.moves.store, kept: (ids: readonly number[]) => ((reads += 1), deps.moves.store.kept(ids)) } },
    });
    const real = JSON.parse(readFileSync(new URL('../moves/wger-moves.json', import.meta.url), 'utf8')) as ListedMove[];
    const { h, ana } = await world({ moves: { list: real }, around: counted });
    for (const { wger } of real) {
      const what = { author: 'A person', licence: 'CC0', type: 'image/png' as const, width: 4, height: 3, bytes: png(4, 3) };
      await h.deps.moves.store.keepPicture({ exercise: wger, source: 'https://wger.test/x', at: h.clock.now, what });
    }
    const { workouts } = await libraryOf(h, ana);
    expect(reads).toBe(1);
    const shown = workouts.filter((row) => row.picture !== null);
    expect(shown.length).toBeGreaterThan(0);
    const first = shown[0]!;
    const item = (await get(h, ana, `/v1/book/library/${first.id}`)).json<{ item: LibraryItemView }>().item;
    expect(item.picture).toEqual(first.picture);
  });
});
