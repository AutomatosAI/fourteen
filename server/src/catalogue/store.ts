// The values of the foods the server has read from the catalogue (catalogue_foods;
// migrations/1797811200000_fourteen-catalogue-foods.sql), by the catalogue's number. Every row read
// is checked with zod; every statement is parameterised. Nothing here is about a person, so delete
// all and leaving a group have nothing to remove here.

import { z } from 'zod';

import type { Db } from '../people/db.js';
import type { FoodValues } from './client.js';

/** What was read for a food: its values, or null when the catalogue does not have it. */
export type ReadFood = Readonly<{ id: number; values: FoodValues | null }>;

export interface FoodStore {
  /** The foods read since `since`, by number: null for one the catalogue did not have. A food not read
   * since then is left out, to be read again. */
  kept(ids: readonly number[], since: Date): Promise<ReadonlyMap<number, FoodValues | null>>;
  /** Keeps what was read, in place of what was kept for those foods. */
  keep(read: readonly ReadFood[], at: Date): Promise<void>;
}

/** Postgres's numeric comes back as text: read as a number, null kept as null. */
const Value = z.union([z.number(), z.string().transform(Number), z.null()]).pipe(z.number().finite().nullable());
const Row = z.object({ id: z.number().int(), energy: Value, protein: Value, missing: z.boolean() });

async function kept(db: Db, ids: readonly number[], since: Date): Promise<ReadonlyMap<number, FoodValues | null>> {
  if (ids.length === 0) return new Map();
  const result = await db.query(
    `SELECT id, energy, protein, (energy IS NULL AND protein IS NULL) AS missing
       FROM catalogue_foods WHERE id = ANY($1::int[]) AND read_at >= $2`,
    [[...ids], since],
  );
  const rows = result.rows.map((row) => Row.parse(row));
  return new Map(rows.map((row) => [row.id, row.missing ? null : { energy: row.energy, protein: row.protein }]));
}

async function keep(db: Db, read: readonly ReadFood[], at: Date): Promise<void> {
  for (const { id, values } of read) {
    await db.query(
      `INSERT INTO catalogue_foods (id, energy, protein, read_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET energy = EXCLUDED.energy, protein = EXCLUDED.protein, read_at = EXCLUDED.read_at`,
      [id, values?.energy ?? null, values?.protein ?? null, at],
    );
  }
}

export function createFoodStore(db: Db): FoodStore {
  return Object.freeze({
    kept: (ids: readonly number[], since: Date) => kept(db, ids, since),
    keep: (read: readonly ReadFood[], at: Date) => keep(db, read, at),
  });
}
