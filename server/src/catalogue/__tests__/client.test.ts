// The food catalogue's client: one GET a food, on the copy's own origin, read with zod, a 404 as "no
// such food" and anything else as the transport's own failure. No socket: the transport's port.

import { describe, expect, it } from 'vitest';

import { WgerError, type Get, type Got } from '../../moves/transport.js';
import { createCatalogue } from '../client.js';
import { figureOf } from '../figure.js';

const BASE = 'https://catalogue.example.test';
const json = (value: unknown, type = 'application/json'): Got => ({ type, bytes: Buffer.from(JSON.stringify(value)) });

function fake(answer: (url: URL) => Got | WgerError): Readonly<{ get: Get; asked: string[] }> {
  const asked: string[] = [];
  const get: Get = (url) => {
    asked.push(url.toString());
    const got = answer(url);
    return got instanceof WgerError ? Promise.reject(got) : Promise.resolve(got);
  };
  return { get, asked };
}

const lentils = { id: 219996, uuid: 'b1c04bab', name: 'Red Lentils', energy: 343, protein: '22.900', fat: '1.000' };

describe('createCatalogue', () => {
  it('reads one food by its number, energy as a number and protein as wger’s decimal text', async () => {
    const { get, asked } = fake(() => json(lentils));
    expect(await createCatalogue({ baseUrl: BASE, get }).food(219996)).toEqual({ energy: 343, protein: 22.9 });
    expect(asked).toEqual([`${BASE}/api/v2/ingredient/219996/`]);
  });

  it('answers null for a food the copy does not have', async () => {
    const { get } = fake(() => new WgerError('refused', 404));
    expect(await createCatalogue({ baseUrl: BASE, get }).food(1)).toBeNull();
  });

  it('throws every other failure, a 5xx, a timeout or another food’s answer', async () => {
    for (const failure of [new WgerError('refused', 503), new WgerError('timeout'), new WgerError('network')]) {
      const { get } = fake(() => failure);
      await expect(createCatalogue({ baseUrl: BASE, get }).food(1)).rejects.toBe(failure);
    }
    const { get } = fake(() => json({ ...lentils, id: 7 }));
    await expect(createCatalogue({ baseUrl: BASE, get }).food(219996)).rejects.toMatchObject({ kind: 'unreadable' });
    const { get: html } = fake(() => json(lentils, 'text/html'));
    await expect(createCatalogue({ baseUrl: BASE, get: html }).food(219996)).rejects.toMatchObject({ kind: 'unreadable' });
  });

  it('reads a value missing, null, out of range or not a number as no value, never a guess', async () => {
    const cases: readonly (readonly [Record<string, unknown>, unknown])[] = [
      [{ energy: null, protein: '1.0' }, { energy: null, protein: 1 }],
      [{ protein: '1.0' }, { energy: null, protein: 1 }],
      [{ energy: 5000, protein: '101.000' }, { energy: null, protein: null }],
      [{ energy: -1, protein: 'lots' }, { energy: null, protein: null }],
      [{ energy: '0', protein: 0 }, { energy: 0, protein: 0 }],
    ];
    for (const [values, read] of cases) {
      const { get } = fake(() => json({ id: 3, ...values }));
      expect(await createCatalogue({ baseUrl: BASE, get }).food(3)).toEqual(read);
    }
  });
});

describe('figureOf', () => {
  const values = new Map([
    [1, { energy: 343, protein: 22.9 }],
    [2, { energy: 165, protein: 31 }],
    [3, { energy: null, protein: 2 }],
  ]);

  it('is each food’s values per 100 g times its grams, summed, a portion', () => {
    // 343 × 3 + 165 × 2 = 1359 kcal; 22.9 × 3 + 31 × 2 = 130.7 g; for 2: 679.5 → 680, 65.35 → 65.
    expect(figureOf(2, [{ id: 1, grams: 300 }, { id: 2, grams: 200 }], values)).toEqual({ kcal: 680, protein: 65 });
  });

  it('rounds calories to the nearest 10 and protein to the nearest gram, a half going up', () => {
    const one = (energy: number, protein: number) => new Map([[9, { energy, protein }]]);
    expect(figureOf(1, [{ id: 9, grams: 100 }], one(514.9, 37.49))).toEqual({ kcal: 510, protein: 37 });
    expect(figureOf(1, [{ id: 9, grams: 100 }], one(515, 37.5))).toEqual({ kcal: 520, protein: 38 });
    // 64.6 × 250 / 100 is 161.5 exactly; floating point makes it 161.49999999999997.
    expect(figureOf(1, [{ id: 9, grams: 250 }], one(100, 64.6))).toEqual({ kcal: 250, protein: 162 });
  });

  it('is null when a portion comes to nothing, never "About 0 kcal"', () => {
    const one = (energy: number, protein: number) => new Map([[9, { energy, protein }]]);
    expect(figureOf(4, [{ id: 9, grams: 1 }], one(100, 1))).toBeNull();
    expect(figureOf(1, [{ id: 9, grams: 10 }], one(0, 0))).toBeNull();
  });

  it('counts a food twice when the recipe has it twice', () => {
    expect(figureOf(1, [{ id: 2, grams: 100 }, { id: 2, grams: 100 }], values)).toEqual({ kcal: 330, protein: 62 });
  });

  it('is null when any food is missing or has no value: never a part figure', () => {
    expect(figureOf(1, [{ id: 1, grams: 100 }, { id: 3, grams: 100 }], values)).toBeNull();
    expect(figureOf(1, [{ id: 1, grams: 100 }, { id: 4, grams: 100 }], values)).toBeNull();
    expect(figureOf(1, [{ id: 1, grams: 100 }], new Map([[1, null]]))).toBeNull();
  });
});
