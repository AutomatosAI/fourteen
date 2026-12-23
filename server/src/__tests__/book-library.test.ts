// The recipes and workouts library (PRD-007; docs/api.md, "The recipes and workouts library"): what the
// migration put there, held to the book's own rules, its two routes, the figure on each recipe's row
// and the job that keeps its foods ready, saving an item with who wrote it, and reporting one. The
// catalogue is a fake at its port, so nothing here opens a socket.

import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bookContent } from '../book/content.js';
import { COURSES, createBookLibraryStore, libraryId, type LibraryItem } from '../book/library-store.js';
import { foodIdsOf, foodsOf, type LibraryItemView, type LibraryView } from '../book/library-view.js';
import type { Catalogue, FoodValues } from '../catalogue/client.js';
import { FOODS_EVERY_MINUTES } from '../catalogue/library-foods.js';
import { READ_AGAIN_MS } from '../catalogue/read.js';
import { KITS } from '../drafts/asks.js';
import { WgerError } from '../moves/transport.js';
import { report } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { consented, signedUp, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const MINUTE_MS = 60_000;
const VALUES: FoodValues = { energy: 100, protein: 10 };

type FakeCatalogue = Catalogue & { asked: number[]; missing: ReadonlySet<number>; broken: ReadonlySet<number>; failingFrom: number };

/** Every food the same, but the ones it does not have; it fails for the `broken` ones, and for every one
 * after its `failingFrom`th read. */
function fakeCatalogue(): FakeCatalogue {
  const fake: FakeCatalogue = {
    asked: [],
    missing: new Set(),
    broken: new Set(),
    failingFrom: Infinity,
    food: (id: number) => {
      fake.asked.push(id);
      if (fake.broken.has(id) || fake.asked.length > fake.failingFrom) return Promise.reject(new WgerError('timeout'));
      return Promise.resolve(fake.missing.has(id) ? null : VALUES);
    },
  };
  return fake;
}

type World = Readonly<{ h: Harness; catalogue: FakeCatalogue; ana: Someone; items: readonly LibraryItem[] }>;

async function world(withCatalogue = true): Promise<World> {
  const catalogue = fakeCatalogue();
  const h = await harness(db, withCatalogue ? { catalogue } : {});
  return { h, catalogue, ana: await consented(h, 'Ana'), items: await h.deps.chat.bookLibrary.all() };
}

const later = (h: Harness, ms: number): void => {
  h.clock.now = new Date(h.clock.now.getTime() + ms);
};
const get = (h: Harness, who: Someone, path = '') => h.request({ method: 'GET', url: `/v1/book/library${path}`, headers: who.headers });
const list = async (h: Harness, who: Someone): Promise<LibraryView> => {
  const answer = await get(h, who);
  expect(answer.statusCode).toBe(200);
  return answer.json<LibraryView>();
};
const open = async (h: Harness, who: Someone, id: string): Promise<LibraryItemView> => {
  const answer = await get(h, who, `/${id}`);
  expect(answer.statusCode).toBe(200);
  return answer.json<{ item: LibraryItemView }>().item;
};

const CHEFS = 'chef-red-lentil-and-carrot-soup';
const TRAINERS = 'trainer-fifteen-minute-easy-mobility';
const APPS = 'app-legs-and-core';

describe('what is in it', () => {
  it('is 40 recipes of Chef’s and 20 workouts of Trainer’s, with the six and the eight that came with the app', async () => {
    const { items } = await world();
    const count = (kind: string, by: string): number => items.filter((item) => item.kind === kind && item.by === by).length;
    expect([count('recipe', 'chef'), count('recipe', 'app'), count('workout', 'trainer'), count('workout', 'app')]).toEqual([40, 6, 20, 8]);
    expect(items).toHaveLength(74);
  });

  it('leaves no row out: each is content the book takes as it stands, under an id no book item can have', async () => {
    const { items } = await world();
    const rows = (await db.query('SELECT id, content FROM book_library ORDER BY id')).rows as { id: string; content: unknown }[];
    expect(rows.map((row) => row.id)).toEqual(items.map((item) => item.id).sort());
    for (const { id, content } of rows) {
      expect([id, bookContent.parse(content)]).toEqual([id, content]);
      expect(libraryId.safeParse(id).success).toBe(true);
    }
    expect([randomUUID(), 'deadbeef-cafe-4abc-9def-abcdefabcdef'].filter((id) => libraryId.safeParse(id).success)).toEqual([]);
  });

  it('names no title twice, so a saved copy is told by its title', async () => {
    const { items } = await world();
    const titles = items.map((item) => item.content.title.toLowerCase());
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('gives every ingredient with an amount its food, so every recipe can show a figure', async () => {
    const { items } = await world();
    const without = items.filter((item) => item.kind === 'recipe' && foodsOf(item.content) === null);
    expect(without.map((item) => item.id)).toEqual([]);
  });

  it('is read without a row that cannot be, whichever part of it is wrong, and with the rest', async () => {
    const sql = 'SELECT id, written_by, course, kit, focus, check_in, content FROM book_library WHERE id = $1';
    const good = (await db.query(sql, [CHEFS])).rows[0] as Record<string, unknown>;
    const bad = [{ course: 'supper' }, { course: null }, { written_by: 'auto' }, { content: { kind: 'recipe' } }].map((part) => ({ ...good, ...part }));
    const holding = (rows: Record<string, unknown>[]) => createBookLibraryStore({ ...db, query: () => Promise.resolve({ rows }) });
    expect((await holding([...bad, good]).all()).map((item) => item.id)).toEqual([CHEFS]);
    for (const row of bad) expect(await holding([row]).one(CHEFS)).toBeNull();
  });
});

describe('GET /v1/book/library', () => {
  it('lists every item as a row, with no step, move or ingredient in it', async () => {
    const { h, ana, items } = await world();
    const { recipes, workouts } = await list(h, ana);
    expect([recipes.length, workouts.length]).toEqual([46, 28]);
    expect(recipes.find((row) => row.id === CHEFS)).toEqual({
      id: CHEFS, title: 'Red lentil and carrot soup', by: 'chef', minutes: 30, serves: 4, course: 'lunch', figure: null, picture: null,
    });
    expect(workouts.find((row) => row.id === TRAINERS)).toEqual({
      id: TRAINERS, title: 'Fifteen-minute easy mobility', by: 'trainer', minutes: 15, kit: 'none', focus: 'mobility', checkIn: 'yoga', picture: null,
    });
    expect([...recipes, ...workouts].map((row) => row.id).sort()).toEqual(items.map((item) => item.id).sort());
  });

  it('is in order: recipes by what they are for, then title; workouts by kit, then length, then title', async () => {
    const { h, ana } = await world();
    const { recipes, workouts } = await list(h, ana);
    const courses = recipes.map((row) => COURSES.indexOf(row.course));
    expect(courses).toEqual([...courses].sort((one, other) => one - other));
    const breakfasts = recipes.filter((row) => row.course === 'breakfast').map((row) => row.title);
    expect(breakfasts).toEqual([...breakfasts].sort((one, other) => one.localeCompare(other, 'en')));
    const places = workouts.map((row) => KITS.indexOf(row.kit) * 1000 + row.minutes);
    expect(places).toEqual([...places].sort((one, other) => one - other));
  });

  it('needs the person signed in and agreed, as an item does, and no group', async () => {
    const { h } = await world();
    const stranger = await signedUp(h);
    for (const path of ['', `/${CHEFS}`]) {
      expect((await h.request({ method: 'GET', url: `/v1/book/library${path}` })).statusCode).toBe(401);
      expect(errorOf(await get(h, stranger, path)).code).toBe('consent_required');
    }
  });
});

describe('GET /v1/book/library/{id}', () => {
  it('is one item whole: who wrote it, its content, and a workout’s kind of check-in', async () => {
    const { h, ana, items } = await world();
    const contentOf = (id: string) => items.find((item) => item.id === id)?.content;
    expect(await open(h, ana, CHEFS)).toEqual({ id: CHEFS, by: 'chef', content: contentOf(CHEFS), checkIn: null, picture: null });
    expect(await open(h, ana, APPS)).toEqual({ id: APPS, by: 'app', content: contentOf(APPS), checkIn: 'strength', picture: null });
  });

  it('answers 404 item_not_found for any other id, whatever it holds', async () => {
    const { h, ana } = await world();
    for (const id of ['chef-nothing', CHEFS.toUpperCase(), '0e2f4e8e-6c36-4d0e-9d3e-1f1f5b1a2c3d', '%00', 'a'.repeat(200), "x'--"]) {
      const answer = await get(h, ana, `/${id}`);
      expect([id, answer.statusCode, errorOf(answer).code]).toEqual([id, 404, 'item_not_found']);
    }
  });
});

describe('a recipe’s figure in the list', () => {
  it('is worked out as a recipe’s own, once the job has read its foods', async () => {
    const { h, ana, catalogue, items } = await world();
    expect((await list(h, ana)).recipes.every((row) => row.figure === null)).toBe(true);
    await h.jobs();
    const { recipes } = await list(h, ana);
    expect(recipes.every((row) => row.figure !== null)).toBe(true);
    const soup = items.find((item) => item.id === CHEFS)?.content;
    if (soup?.kind !== 'recipe') throw new Error('No soup.');
    const foods = (foodsOf(soup) ?? []).map(({ id, grams }) => ({ id, grams }));
    const own = await h.request({ method: 'POST', url: '/v1/recipe-figures', headers: ana.headers, payload: { serves: soup.serves, foods } });
    expect(recipes.find((row) => row.id === CHEFS)?.figure).toEqual(own.json<{ figure: unknown }>().figure);
    expect([...catalogue.asked].sort()).toEqual([...foodIdsOf(items)].sort());
  });

  it('stays when its foods are old, and is none while a food has no value or no catalogue is set', async () => {
    const { h, ana, catalogue, items } = await world();
    const [missing = 0] = foodIdsOf(items);
    catalogue.missing = new Set([missing]);
    await h.jobs();
    later(h, READ_AGAIN_MS * 2);
    const rows = (await list(h, ana)).recipes;
    const naming = items.filter((item) => item.kind === 'recipe' && (foodsOf(item.content) ?? []).some((food) => food.id === missing));
    expect(rows.filter((row) => row.figure === null).map((row) => row.id).sort()).toEqual(naming.map((item) => item.id).sort());
    const bare = await world(false);
    expect((await list(bare.h, bare.ana)).recipes.every((row) => row.figure === null)).toBe(true);
  });
});

describe('the job that keeps the foods ready', () => {
  const keptFoods = async (): Promise<number> => (await db.query('SELECT id FROM catalogue_foods')).rows.length;

  it('reads each food once, in one minute of ten, and again after 30 days', async () => {
    const { h, catalogue, items } = await world();
    const all = foodIdsOf(items).length;
    later(h, MINUTE_MS);
    await h.jobs();
    expect(catalogue.asked).toEqual([]);
    later(h, (FOODS_EVERY_MINUTES - 1) * MINUTE_MS);
    await h.jobs();
    expect(catalogue.asked).toHaveLength(all);
    later(h, FOODS_EVERY_MINUTES * MINUTE_MS);
    await h.jobs();
    expect(catalogue.asked).toHaveLength(all);
    later(h, READ_AGAIN_MS);
    await h.jobs();
    expect(catalogue.asked).toHaveLength(all * 2);
  });

  it('ends its run when the copy stops answering, keeps what it read, and reads the rest next time', async () => {
    const { h, catalogue, items } = await world();
    const all = foodIdsOf(items).length;
    catalogue.failingFrom = 12;
    await h.jobs();
    expect(catalogue.asked).toHaveLength(20);
    expect(await keptFoods()).toBe(12);
    const failures = h.logs.filter((line) => line.includes('catalogue.failed'));
    expect(failures).toHaveLength(8);
    expect(failures.every((line) => line.includes('"kind":"timeout"'))).toBe(true);
    catalogue.failingFrom = Infinity;
    catalogue.asked.length = 0;
    later(h, FOODS_EVERY_MINUTES * MINUTE_MS);
    await h.jobs();
    expect(catalogue.asked).toHaveLength(all - 12);
  });

  it('goes on past a food the copy never gives, so it holds up no other', async () => {
    const { h, catalogue, items } = await world();
    const all = foodIdsOf(items);
    catalogue.broken = new Set(all.slice(0, 1));
    await h.jobs();
    expect(catalogue.asked).toHaveLength(all.length);
    expect(await keptFoods()).toBe(all.length - 1);
  });

  it('comes to every other food within a few runs, though the first five always fail', async () => {
    const { h, catalogue, items } = await world();
    const all = foodIdsOf(items);
    catalogue.broken = new Set(all.slice(0, 5));
    for (let run = 0; run < 6; run += 1) {
      await h.jobs();
      later(h, FOODS_EVERY_MINUTES * MINUTE_MS);
    }
    expect(await keptFoods()).toBe(all.length - 5);
  });
});

describe('an item kept in a person’s book', () => {
  const keep = async (h: Harness, who: Someone, content: object, by: string | null) => {
    const answer = await h.request({ method: 'POST', url: '/v1/book', headers: who.headers, payload: { content, by } });
    expect(answer.statusCode).toBe(201);
    return answer.json<{ item: { by: string | null } }>().item.by;
  };

  it('keeps who wrote it, with no draft of theirs behind it; an edited one, or another’s name on it, does not', async () => {
    const { h, ana } = await world();
    const soup = await open(h, ana, CHEFS);
    const mobility = await open(h, ana, TRAINERS);
    const legs = await open(h, ana, APPS);
    expect(await keep(h, ana, soup.content, 'chef')).toBe('chef');
    expect(await keep(h, ana, mobility.content, 'trainer')).toBe('trainer');
    expect(await keep(h, ana, legs.content, 'app')).toBe('app');
    expect(await keep(h, ana, { ...soup.content, title: 'My soup' }, 'chef')).toBeNull();
    expect(await keep(h, ana, soup.content, 'trainer')).toBeNull();
    expect(await keep(h, ana, legs.content, 'trainer')).toBeNull();
    expect(await keep(h, ana, soup.content, null)).toBeNull();
  });
});

describe('a report of an item', () => {
  const reported = async (id: string) =>
    (await db.query('SELECT target, target_id, group_id, author_person_id, author_coach, words FROM reports WHERE id = $1', [id])).rows[0];

  it('keeps its words and the coach who wrote it, with no group and no person, once a person', async () => {
    const { h, ana } = await world();
    const about = (id: string) => ({ target: { type: 'library', id }, reason: 'inaccurate' });
    const made = await report(h, ana, about(CHEFS));
    expect(made.statusCode).toBe(201);
    const { reportId } = made.json<{ reportId: string }>();
    expect(await reported(reportId)).toEqual({
      target: 'library', target_id: CHEFS, group_id: null, author_person_id: null, author_coach: 'chef',
      words: expect.stringMatching(/^Red lentil and carrot soup\n/) as unknown,
    });
    const again = await report(h, ana, about(CHEFS));
    expect([again.statusCode, again.json<{ reportId: string }>().reportId]).toEqual([200, reportId]);
    await h.idle();
    expect(h.webhook.posted).toEqual([expect.objectContaining({ reportId, kind: 'library', reason: 'inaccurate' })]);
    const apps = (await report(h, ana, about(APPS))).json<{ reportId: string }>().reportId;
    expect(await reported(apps)).toMatchObject({ target_id: APPS, author_coach: null });
  });

  it('is 404 for an id the library does not have, and 400 for one no item could have', async () => {
    const { h, ana } = await world();
    expect(errorOf(await report(h, ana, { target: { type: 'library', id: 'chef-nothing' }, reason: 'other' })).code).toBe('item_not_found');
    for (const target of [{ type: 'library', id: 'Chef' }, { type: 'library', id: '' }, { type: 'library', id: randomUUID() }, { type: 'library', id: CHEFS, by: 'chef' }, { type: 'book', id: CHEFS }]) {
      expect(errorOf(await report(h, ana, { target, reason: 'other' })).code).toBe('invalid_request');
    }
  });
});
