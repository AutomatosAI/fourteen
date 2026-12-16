// The person's own change since the season's start (US-109, C-15 "−1.8% Weight since 1 Jan"),
// worked out on the phone and shown only to them. One decimal, rounded half away from zero, with a
// real minus sign (U+2212) or a plus; no change is "0.0%". And what a typed weight may be: kilograms
// with at most one decimal, a comma or a point, between 30 and 300. Pure.

import { CALENDAR_COPY } from '../lib/strings';
import { partsOf } from '../lib/calendar';
import { KG_FEWEST, KG_MOST, startOf, type WeightState } from './weight';
import { WEIGHT_COPY } from './strings';

const TENTHS = 10;
/** Digits kept before rounding, so a binary fraction (1.0999999…) rounds as the decimal it is. */
const KEPT_DIGITS = 6;
const SHORT_MONTH = 3;
const MINUS = '−';

/** The change in percent, to one decimal; null without both values. */
export function percentChange(startKg: number | null, latestKg: number | null): number | null {
  if (startKg === null || latestKg === null || startKg <= 0) return null;
  const tenths = Number((((latestKg - startKg) / startKg) * 100 * TENTHS).toFixed(KEPT_DIGITS));
  const rounded = Math.sign(tenths) * Math.round(Math.abs(tenths));
  return rounded / TENTHS === 0 ? 0 : rounded / TENTHS;
}

/** The change since this season's starting value to the latest, to one decimal; null without both. */
export function percentFor(state: WeightState, seasonStartsOn: string): number | null {
  if (state.mode === 'off') return null;
  return percentChange(startOf(state, seasonStartsOn)?.kg ?? null, state.latest?.kg ?? null);
}

/** "−1.8%", "+0.4%", "0.0%". */
export function percentWords(change: number): string {
  const size = Math.abs(change).toFixed(1);
  if (change < 0) return `${MINUS}${size}%`;
  return change > 0 ? `+${size}%` : `${size}%`;
}

/** "Weight since 1 Jan". */
export function sinceWords(seasonStartsOn: string): string {
  const { day, month } = partsOf(seasonStartsOn);
  const name = (CALENDAR_COPY.months[month - 1] ?? '').slice(0, SHORT_MONTH);
  return WEIGHT_COPY.since(`${day} ${name}`);
}

export type TypedProblem = 'empty' | 'notANumber' | 'outOfRange' | null;

const TYPED = /^\d{1,3}([.,]\d)?$/;

/** What is wrong with a typed weight, if anything. */
export function typedProblem(typed: string): TypedProblem {
  const text = typed.trim();
  if (text === '') return 'empty';
  if (!TYPED.test(text)) return 'notANumber';
  const kg = Number(text.replace(',', '.'));
  return kg < KG_FEWEST || kg > KG_MOST ? 'outOfRange' : null;
}

/** The typed weight in kilograms, or null when it is not one. */
export function typedKg(typed: string): number | null {
  return typedProblem(typed) === null ? Number(typed.trim().replace(',', '.')) : null;
}
