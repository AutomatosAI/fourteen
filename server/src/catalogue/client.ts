// What Fourteen reads from its own copy of wger's catalogue (PRD-005 US-506), and nothing else:
//
//   GET {CATALOGUE_URL}/api/v2/ingredient/{id}/   one food: `energy` (kcal per 100 g, a whole number)
//                                                 and `protein` (g per 100 g, a decimal as text)
//
// The same bounded GET the pictures of the moves use (moves/transport.ts: https only, public addresses
// only, a time limit and a size cap, no redirect), held to the copy's own origin. Only a food's number
// is ever sent: never a recipe's words, a person or anything about them. The answer is untrusted and
// read with zod; a value that is missing, null or not a number is "no value", never a guess.

import { z } from 'zod';

import { WgerError, type Get } from '../moves/transport.js';
import { json, onlyFrom } from '../moves/wger.js';

/** A food's values per 100 g; null where the catalogue has none. */
export type FoodValues = Readonly<{ energy: number | null; protein: number | null }>;

export interface Catalogue {
  /** The food's values, or null when the catalogue has no such food (its 404). Any other failure is a
   * WgerError: the caller keeps nothing and answers that the catalogue could not be read. */
  food(id: number): Promise<FoodValues | null>;
}

/** The most a value per 100 g can be: 900 kcal is pure fat; 100 g of protein is all of it. */
const ENERGY_MAX = 1000;
const PROTEIN_MAX = 100;

/** wger answers a decimal field as text ("22.900") and an integer as a number: both are read. */
const valueUpTo = (max: number) =>
  z
    .union([z.number(), z.string().regex(/^\d{1,4}(\.\d{1,6})?$/u).transform(Number), z.null()])
    .optional()
    .catch(null)
    .transform((value) => (value === undefined || value === null || !Number.isFinite(value) || value < 0 || value > max ? null : value));

const Ingredient = z.object({ id: z.number().int(), energy: valueUpTo(ENERGY_MAX), protein: valueUpTo(PROTEIN_MAX) });

const isNotFound = (error: unknown): boolean => error instanceof WgerError && error.kind === 'refused' && error.status === 404;

export function createCatalogue(options: Readonly<{ baseUrl: string; get: Get }>): Catalogue {
  const get = onlyFrom(options.baseUrl, options.get);
  const food = async (id: number): Promise<FoodValues | null> => {
    try {
      const found = await json(get, new URL(`${options.baseUrl}/api/v2/ingredient/${id}/`), Ingredient);
      if (found.id !== id) throw new WgerError('unreadable', 200);
      return { energy: found.energy, protein: found.protein };
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  };
  return Object.freeze({ food });
}
