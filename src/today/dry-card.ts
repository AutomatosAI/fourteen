// Which dry card Today shows (C-08; US-108; docs/api.md GET /v1/today), from the server's answer,
// the hour on the phone's clock, the answers this phone holds that are waiting to send (outbox.ts)
// and the day the person asked to change. Pure.
//
// - A person not doing dry days this week is asked nothing (dry.doing false: no card).
// - Yesterday, while it is still open (until noon) and has no answer: "Dry yesterday?".
// - Yesterday answered "I had a drink" while still open: the after-a-slip card, with Change it.
// - Today answered dry: "Dry today", counted at the time; a drink: the after-a-slip card.
// - Today unanswered: "Dry today?" from ASK_TODAY_FROM_HOUR on the phone's clock, for the server's
//   date; before that hour, no card.
// - Change it asks the question again for that day.
// - A Today read on an earlier day than the phone's (a cached answer, or the app left open past
//   midnight) offers no answer card at all, whatever it holds: the out-of-date state shows until a
//   fresh read arrives, so no answer is ever dated from a day that has gone. Yesterday's card shows
//   only before noon on the phone's clock, even when the read said yesterday was open.

import { localDateOf } from '../lib/local-day';
import type { DryAnswer, Today } from './schemas';

/** "Dry today?" shows from 18:00 on the phone's clock. */
export const ASK_TODAY_FROM_HOUR = 18;
/** Yesterday takes an answer until noon. */
export const YESTERDAY_UNTIL_HOUR = 12;

/** An answer this phone holds, not yet taken by the server (outbox.ts). */
export type Waiting = Readonly<{ date: string; answer: DryAnswer; givenAt: string }>;

export type DryCard =
  | Readonly<{ kind: 'none' }>
  | Readonly<{ kind: 'outOfDate' }>
  | Readonly<{ kind: 'askToday'; date: string }>
  | Readonly<{ kind: 'askYesterday'; date: string }>
  | Readonly<{ kind: 'answered'; date: string; at: string | null; waiting: boolean }>
  | Readonly<{
      kind: 'slip';
      date: string;
      day: 'today' | 'yesterday';
      at: string | null;
      waiting: boolean;
    }>;

export type DryCardInput = Readonly<{
  today: Today;
  /** Now on the phone's clock, epoch ms. */
  nowMs: number;
  /** When the phone read this Today from the server, epoch ms. */
  readAtMs: number;
  waiting: readonly Waiting[];
  /** The date the person tapped Change it for, or null. */
  changing: string | null;
}>;

const NONE: DryCard = Object.freeze({ kind: 'none' });
const OUT_OF_DATE: DryCard = Object.freeze({ kind: 'outOfDate' });

/** True while the phone's local date is still the local date the Today was read on. */
export function readOnSameDay(nowMs: number, readAtMs: number): boolean {
  return localDateOf(new Date(nowMs)) === localDateOf(new Date(readAtMs));
}

const hourOf = (ms: number) => new Date(ms).getHours();

type Known = Readonly<{ answer: DryAnswer | null; at: string | null; waiting: boolean }>;

/** The day's answer: what the phone is waiting to send wins over what the server last said. */
function knownFor(
  day: Readonly<{ date: string; answer: DryAnswer | null; answeredAt: string | null }>,
  waiting: readonly Waiting[],
): Known {
  const held = waiting.find((entry) => entry.date === day.date);
  return held
    ? { answer: held.answer, at: held.givenAt, waiting: true }
    : { answer: day.answer, at: day.answeredAt, waiting: false };
}

const at = (known: Known) => ({ at: known.at, waiting: known.waiting });

function yesterdayCard(input: DryCardInput): DryCard | null {
  const day = input.today.dry.yesterday;
  if (day === null || !day.open || hourOf(input.nowMs) >= YESTERDAY_UNTIL_HOUR) return null;
  const known = knownFor(day, input.waiting);
  if (known.answer === null || input.changing === day.date) {
    return { kind: 'askYesterday', date: day.date };
  }
  if (known.answer === 'drink')
    return { kind: 'slip', date: day.date, day: 'yesterday', ...at(known) };
  return null;
}

function todayCard(input: DryCardInput): DryCard {
  const day = input.today.dry.today;
  if (day === null) return NONE;
  const known = knownFor(day, input.waiting);
  if (input.changing === day.date) return { kind: 'askToday', date: day.date };
  if (known.answer === 'dry') return { kind: 'answered', date: day.date, ...at(known) };
  if (known.answer === 'drink') return { kind: 'slip', date: day.date, day: 'today', ...at(known) };
  return hourOf(input.nowMs) >= ASK_TODAY_FROM_HOUR ? { kind: 'askToday', date: day.date } : NONE;
}

export function dryCardOf(input: DryCardInput): DryCard {
  if (!input.today.dry.doing) return NONE;
  if (!readOnSameDay(input.nowMs, input.readAtMs)) return OUT_OF_DATE;
  return yesterdayCard(input) ?? todayCard(input);
}
