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
/** Values are counted in thousandths, so the sums are whole numbers and a half is exactly a half. */
const MILLI = 1000;

/** `top / bottom` (both whole, `bottom` above 0) rounded to the nearest whole number; a half goes up. */
const nearest = (top: number, bottom: number): number => Math.floor((2 * top + bottom) / (2 * bottom));

const milli = (value: number): number => Math.round(value * MILLI);

/** The figure a portion, or null when any food is missing or has no value, or when the portion comes
 * to nothing ("About 0 kcal" says nothing true). `values` holds a food's values by its number; a
 * number it does not hold is a food not found. */
export function figureOf(serves: number, foods: readonly FoodAmount[], values: ReadonlyMap<number, FoodValues | null>): Figure | null {
  let kcal = 0;
  let protein = 0;
  for (const { id, grams } of foods) {
    const found = values.get(id) ?? null;
    if (found === null || found.energy === null || found.protein === null) return null;
    kcal += milli(found.energy) * grams;
    protein += milli(found.protein) * grams;
  }
  const bottom = MILLI * PER * serves;
  const figure = { kcal: nearest(kcal, bottom * KCAL_STEP) * KCAL_STEP, protein: nearest(protein, bottom) };
  return figure.kcal === 0 && figure.protein === 0 ? null : figure;
}
