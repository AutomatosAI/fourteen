// A recipe's figure (PRD-005 US-506; docs/api.md, "A recipe's figure"): the route, the foods' values
// kept and read again after 30 days, the null cases, and what never leaves or is logged. The catalogue
// is a fake at its port (Catalogue), so nothing here opens a socket.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Catalogue, FoodValues } from '../catalogue/client.js';
import { READ_AGAIN_MS } from '../catalogue/routes.js';
import { WgerError } from '../moves/transport.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { consented, signedUp, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

type FakeCatalogue = Catalogue & {
  asked: number[];
  foods: Map<number, FoodValues>;
  failing: WgerError | null;
  failingOn: ReadonlySet<number>;
};

function fakeCatalogue(): FakeCatalogue {
  const foods = new Map<number, FoodValues>([
    [12345, { energy: 165, protein: 31 }],
    [678, { energy: 343, protein: 22.9 }],
    [9, { energy: null, protein: 3 }],
  ]);
  const fake: FakeCatalogue = {
    asked: [],
    foods,
    failing: null,
    failingOn: new Set(),
    food: (id: number) => {
      fake.asked.push(id);
      if (fake.failing !== null) return Promise.reject(fake.failing);
      if (fake.failingOn.has(id)) return Promise.reject(new WgerError('timeout'));
      return Promise.resolve(foods.get(id) ?? null);
    },
  };
  return fake;
}

type World = Readonly<{ h: Harness; catalogue: FakeCatalogue; ana: Someone }>;

async function world(withCatalogue = true): Promise<World> {
  const catalogue = fakeCatalogue();
  const h = await harness(db, withCatalogue ? { catalogue } : {});
  return { h, catalogue, ana: await consented(h) };
}

const ask = (h: Harness, who: Someone, payload: object) => h.request({ method: 'POST', url: '/v1/recipe-figures', headers: who.headers, payload });
const figure = async (h: Harness, who: Someone, payload: object) => {
  const answer = await ask(h, who, payload);
  expect(answer.statusCode).toBe(200);
  return answer.json<{ figure: { kcal: number; protein: number } | null }>().figure;
};

const DINNER = { serves: 2, foods: [{ id: 12345, grams: 200 }, { id: 678, grams: 150 }] };

describe('POST /v1/recipe-figures', () => {
  it('answers the figure a portion, worked out from the catalogue’s values', async () => {
    const { h, ana } = await world();
    // (165 × 2 + 343 × 1.5) / 2 = 422.25 → 420 kcal; (31 × 2 + 22.9 × 1.5) / 2 = 48.175 → 48 g.
    expect(await figure(h, ana, DINNER)).toEqual({ kcal: 420, protein: 48 });
  });

  it('reads each food once, keeps it, and reads it again after 30 days', async () => {
    const { h, ana, catalogue } = await world();
    await figure(h, ana, { serves: 1, foods: [{ id: 12345, grams: 100 }, { id: 12345, grams: 50 }] });
    await figure(h, ana, DINNER);
    expect(catalogue.asked).toEqual([12345, 678]);
    catalogue.foods.set(12345, { energy: 100, protein: 10 });
    h.clock.now = new Date(h.clock.now.getTime() + READ_AGAIN_MS - 1000);
    expect(await figure(h, ana, { serves: 1, foods: [{ id: 12345, grams: 100 }] })).toEqual({ kcal: 170, protein: 31 });
    h.clock.now = new Date(h.clock.now.getTime() + 2000);
    expect(await figure(h, ana, { serves: 1, foods: [{ id: 12345, grams: 100 }] })).toEqual({ kcal: 100, protein: 10 });
    expect(catalogue.asked).toEqual([12345, 678, 12345]);
  });

  it('is null when a food is not in the catalogue or has no value; a food not there is asked again', async () => {
    const { h, ana, catalogue } = await world();
    expect(await figure(h, ana, { serves: 1, foods: [{ id: 12345, grams: 100 }, { id: 4242, grams: 10 }] })).toBeNull();
    expect(await figure(h, ana, { serves: 1, foods: [{ id: 12345, grams: 100 }, { id: 9, grams: 10 }] })).toBeNull();
    expect(await figure(h, ana, { serves: 1, foods: [{ id: 9, grams: 10 }] })).toBeNull();
    expect(catalogue.asked).toEqual([12345, 4242, 9]);
    // The copy's foods sync brings 4242: it is not hidden for 30 days.
    catalogue.foods.set(4242, { energy: 50, protein: 5 });
    expect(await figure(h, ana, { serves: 1, foods: [{ id: 4242, grams: 100 }] })).toEqual({ kcal: 50, protein: 5 });
    expect(catalogue.asked).toEqual([12345, 4242, 9, 4242]);
    const ids = (await db.query('SELECT id FROM catalogue_foods ORDER BY id')).rows.map((row) => row.id);
    expect(ids).toEqual([9, 4242, 12345]);
  });

  it('keeps the foods read before a failure, so a second ask reads only the rest', async () => {
    const { h, ana, catalogue } = await world();
    const six = [1, 2, 3, 4, 5, 6].map((id) => ({ id, grams: 100 }));
    [1, 2, 3, 4, 5, 6].forEach((id) => catalogue.foods.set(id, { energy: 100, protein: 1 }));
    catalogue.failingOn = new Set([6]);
    expect((await ask(h, ana, { serves: 1, foods: six })).statusCode).toBe(502);
    catalogue.failingOn = new Set();
    catalogue.asked.length = 0;
    expect(await figure(h, ana, { serves: 1, foods: six })).toEqual({ kcal: 600, protein: 6 });
    expect(catalogue.asked).toEqual([6]);
  });

  it('is always null with no catalogue set, and calls nothing', async () => {
    const { h, ana } = await world(false);
    expect(await figure(h, ana, DINNER)).toBeNull();
    expect((await db.query('SELECT 1 FROM catalogue_foods')).rows).toEqual([]);
  });

  it('is 502 when the catalogue does not answer, keeps nothing, and works once it does', async () => {
    const { h, ana, catalogue } = await world();
    catalogue.failing = new WgerError('timeout');
    const failed = await ask(h, ana, DINNER);
    expect(failed.statusCode).toBe(502);
    expect(errorOf(failed).code).toBe('server_error');
    expect((await db.query('SELECT 1 FROM catalogue_foods')).rows).toEqual([]);
    expect(h.logs.some((line) => line.includes('"catalogue.failed"') && line.includes('"timeout"'))).toBe(true);
    catalogue.failing = null;
    expect(await figure(h, ana, DINNER)).toEqual({ kcal: 420, protein: 48 });
  });

  it('takes 1 to 25 foods of 1 to 5000 grams, serves 1 to 12, and nothing else', async () => {
    const { h, ana } = await world();
    const foods = (count: number) => Array.from({ length: count }, () => ({ id: 12345, grams: 1 }));
    expect((await ask(h, ana, { serves: 12, foods: foods(25) })).statusCode).toBe(200);
    expect((await ask(h, ana, { serves: 1, foods: [{ id: 12345, grams: 5000 }] })).statusCode).toBe(200);
    const bad: object[] = [
      { serves: 1, foods: [] },
      { serves: 1, foods: foods(26) },
      { serves: 0, foods: foods(1) },
      { serves: 13, foods: foods(1) },
      { serves: 1.5, foods: foods(1) },
      { serves: 1, foods: [{ id: 12345, grams: 0 }] },
      { serves: 1, foods: [{ id: 12345, grams: 5001 }] },
      { serves: 1, foods: [{ id: 12345, grams: 2.5 }] },
      { serves: 1, foods: [{ id: 0, grams: 10 }] },
      { serves: 1, foods: [{ id: 2_147_483_648, grams: 10 }] },
      { serves: 1, foods: [{ id: '12345', grams: 10 }] },
      { serves: 1, foods: [{ id: 12345, grams: 10, name: 'chicken' }] },
      { serves: 1, foods: foods(1), title: 'Tray bake' },
      [DINNER],
    ];
    for (const body of bad) expect(errorOf(await ask(h, ana, body)).code).toBe('invalid_request');
  });

  it('is behind sign-in and consent', async () => {
    const { h } = await world();
    expect((await h.request({ method: 'POST', url: '/v1/recipe-figures', payload: DINNER })).statusCode).toBe(401);
    const sam = await signedUp(h);
    expect(errorOf(await ask(h, sam, DINNER)).code).toBe('consent_required');
  });

  it('keeps no person: the table holds numbers and when they were read', async () => {
    const { h, ana } = await world();
    await figure(h, ana, DINNER);
    const rows = await db.query('SELECT * FROM catalogue_foods ORDER BY id');
    expect(rows.rows.map((row) => Object.keys(row).sort())).toEqual([
      ['energy', 'id', 'protein', 'read_at'],
      ['energy', 'id', 'protein', 'read_at'],
    ]);
    expect(JSON.stringify(rows.rows)).not.toContain(ana.id);
  });
});
