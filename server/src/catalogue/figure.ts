// A dish's figure a portion (PRD-005 US-506), worked out by the server from the catalogue's values,
// never written by a model (R6): the sum of each food's values per 100 g times its grams, divided by
// the portions the recipe serves. Calories are rounded to the nearest 10 and protein to the nearest
// gram (a half goes up). One food with no value, or none found, means no figure at all: never a part
// figure (PRD-005 section 11, 4). Pure.

import type { FoodValues } from './client.js';

export type FoodAmount = Readonly<{ id: number; grams: number }>;
export type Figure = Readonly<{ kcal: number; protein: number }>;

const PER = 100;
const KCAL_STEP = 10;

/** `value` rounded to the nearest `step`; a half goes up. */
const nearest = (value: number, step: number): number => Math.round(value / step) * step;

/** The figure a portion, or null when any food is missing or has no value. `values` holds a food's
 * values by its number; a number it does not hold is a food not found. */
export function figureOf(serves: number, foods: readonly FoodAmount[], values: ReadonlyMap<number, FoodValues | null>): Figure | null {
  let kcal = 0;
  let protein = 0;
  for (const { id, grams } of foods) {
    const found = values.get(id) ?? null;
    if (found === null || found.energy === null || found.protein === null) return null;
    kcal += (found.energy * grams) / PER;
    protein += (found.protein * grams) / PER;
  }
  return { kcal: nearest(kcal / serves, KCAL_STEP), protein: nearest(protein / serves, 1) };
}
