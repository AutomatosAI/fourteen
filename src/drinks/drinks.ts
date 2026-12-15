// Drinks not had and money kept (PRD-002 US-208), for a person doing dry days. They say what a
// usual week was (drinks a week, 1 to 100) and what one costs; Me then shows, for the season's dry
// days, about how many drinks they have not had and about how much they have kept. "About",
// because it is worked out from a usual week. Both answers stay in the encrypted store on this
// phone: no request, query key, cache entry or log line ever carries them (drinks-privacy.test.ts).
// Off until they answer; one tap clears it. A slip takes nothing away: it only adds no day. Pure.

import { z } from 'zod';

import { DRINKS_COPY, moneyWords } from './strings';

export const DRINKS_STORAGE_KEY = 'fourteen.drinks';

export const PER_WEEK_FEWEST = 1;
export const PER_WEEK_MOST = 100;
/** What one drink may cost: above nothing, and short of a typing slip. */
export const COST_MOST = 1_000;
const DAYS_A_WEEK = 7;
const CENTS = 100;

/** The money signs offered; the first is the one a new answer starts with. */
export const CURRENCIES = ['€', '£', '$'] as const;
export const CurrencySchema = z.enum(CURRENCIES);
export type Currency = z.infer<typeof CurrencySchema>;

export const UsualWeekSchema = z.object({
  perWeek: z.number().int().min(PER_WEEK_FEWEST).max(PER_WEEK_MOST),
  cost: z.number().positive().max(COST_MOST),
  currency: CurrencySchema,
});
export type UsualWeek = z.infer<typeof UsualWeekSchema>;

/** The kept answer: null while it is off. */
export const DrinksSchema = UsualWeekSchema.nullable();
export type Drinks = z.infer<typeof DrinksSchema>;

export const DRINKS_OFF: Drinks = null;

export type Kept = Readonly<{ drinks: number; money: number }>;

/** About how many drinks the season's dry days kept away, and what they would have cost. */
export function keptOf(usual: UsualWeek, dryDays: number): Kept {
  const drinks = Math.round((Math.max(0, dryDays) * usual.perWeek) / DAYS_A_WEEK);
  return { drinks, money: Math.round(drinks * usual.cost) };
}

/**
 * The tile's words: the drinks line, then the money line. Under one drink there is nothing to
 * count yet, so it says that, kindly, and no money line: never "About 0 drinks".
 */
export function keptWords(usual: UsualWeek, dryDays: number) {
  const kept = keptOf(usual, dryDays);
  if (kept.drinks < 1) return { drinks: DRINKS_COPY.noneYet, money: null };
  return {
    drinks: DRINKS_COPY.notHad(kept.drinks),
    money: DRINKS_COPY.kept(moneyWords(usual.currency, kept.money)),
  };
}

/** "12" from "12"; null for anything that is not a whole number from 1 to 100. */
export function typedPerWeek(typed: string): number | null {
  const text = typed.trim();
  if (!/^\d{1,3}$/.test(text)) return null;
  const count = Number(text);
  return count >= PER_WEEK_FEWEST && count <= PER_WEEK_MOST ? count : null;
}

/** "4.50", "4,50" or "5" as money; null for anything else, nothing or too much. */
export function typedCost(typed: string): number | null {
  const text = typed.trim().replace(',', '.');
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(text)) return null;
  const cost = Math.round(Number(text) * CENTS) / CENTS;
  return cost > 0 && cost <= COST_MOST ? cost : null;
}

/** A cost as the field shows it again: "4.5" → "4.50", "5" → "5". */
export function costText(cost: number): string {
  return Number.isInteger(cost) ? String(cost) : cost.toFixed(2);
}
