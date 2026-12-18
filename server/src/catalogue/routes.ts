// A recipe's figure (PRD-005 US-506; docs/api.md, "A recipe's figure"), signed in and behind the
// consent gate. It is about no person and no group: the body is numbers only (how many the recipe
// serves, and each food's number in the catalogue and its grams), never the recipe's words.
//
// POST /v1/recipe-figures  { serves, foods: [{ id, grams }] } → { figure: { kcal, protein } | null }
//
// A food's values are read from the copy once (catalogue/client.ts) and kept (catalogue/store.ts),
// read again after 30 days. With CATALOGUE_URL unset every answer is null and nothing is called. A
// food the copy does not have, or one with no value, makes the figure null. A copy that does not
// answer is 502 server_error, with nothing kept, so the phone keeps no null and asks again later.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { FOOD_GRAMS_MAX, FOOD_ID_MAX } from '../book/content.js';
import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { Failure } from '../http/failure.js';
import { WgerError } from '../moves/transport.js';
import { MESSAGES } from '../strings.js';
import type { FoodValues } from './client.js';
import { figureOf } from './figure.js';
import type { ReadFood } from './store.js';

/** As many foods as a recipe has ingredients. */
export const FOODS_MAX = 25;
export const SERVES_MAX = 12;
/** A food is read from the copy again after this. */
export const READ_AGAIN_MS = 30 * 86_400_000;
/** Foods asked of the copy at once. */
const AT_ONCE = 5;

const whole = (max: number) => z.number().int().min(1).max(max);
const FiguresBody = z.strictObject({
  serves: whole(SERVES_MAX),
  foods: z
    .array(z.strictObject({ id: whole(FOOD_ID_MAX), grams: whole(FOOD_GRAMS_MAX) }))
    .min(1)
    .max(FOODS_MAX),
});

type Deps = Pick<AppDeps, 'catalogue' | 'log' | 'now'>;

const catalogueUnavailable = (): Failure => new Failure(502, 'server_error', MESSAGES.serverError);

/** The foods not kept, read from the copy a few at a time. */
async function readFoods(deps: Deps, ids: readonly number[]): Promise<ReadFood[]> {
  const { client } = deps.catalogue;
  if (client === null) return [];
  const read: ReadFood[] = [];
  for (let at = 0; at < ids.length; at += AT_ONCE) {
    const some = ids.slice(at, at + AT_ONCE);
    const values = await Promise.all(some.map((id) => client.food(id)));
    read.push(...some.map((id, index) => ({ id, values: values[index] ?? null })));
  }
  return read;
}

/** Every food's values, from what is kept and what is read now; a failed read throws. */
async function valuesOf(deps: Deps, ids: readonly number[]): Promise<ReadonlyMap<number, FoodValues | null>> {
  const now = deps.now();
  const kept = await deps.catalogue.store.kept(ids, new Date(now.getTime() - READ_AGAIN_MS));
  const missing = ids.filter((id) => !kept.has(id));
  if (missing.length === 0) return kept;
  let read: ReadFood[];
  try {
    read = await readFoods(deps, missing);
  } catch (error) {
    if (!(error instanceof WgerError)) throw error;
    deps.log.warn('catalogue.failed', { kind: error.kind, ...(error.status === null ? {} : { status: error.status }) });
    throw catalogueUnavailable();
  }
  await deps.catalogue.store.keep(read, now);
  return new Map([...kept, ...read.map(({ id, values }) => [id, values] as const)]);
}

export function postRecipeFigures(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { serves, foods } = bodyOf(FiguresBody, req);
    if (deps.catalogue.client === null) {
      res.status(200).json({ figure: null });
      return;
    }
    const values = await valuesOf(deps, [...new Set(foods.map((food) => food.id))]);
    res.status(200).json({ figure: figureOf(serves, foods, values) });
  };
}
