// Drinks wired to the phone (drinks.ts): one entry in the encrypted store, read by Me and Your
// targets. Nothing here talks to the server or goes through TanStack Query, and nothing is logged.

import { keptEntry, useKept } from '../lib/use-kept';
import {
  DRINKS_OFF,
  DRINKS_STORAGE_KEY,
  DrinksSchema,
  type Drinks,
  type UsualWeek,
} from './drinks';

export const drinksEntry = keptEntry(DRINKS_STORAGE_KEY, DrinksSchema, DRINKS_OFF);

export function useDrinks(): Drinks {
  return useKept(drinksEntry);
}

export function keepUsualWeek(usual: UsualWeek): void {
  drinksEntry.set(usual);
}

export function clearDrinks(): void {
  drinksEntry.set(DRINKS_OFF);
}
