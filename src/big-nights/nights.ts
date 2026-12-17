// The person's big nights on this phone (PRD-004 US-403), in one entry of the encrypted store bound
// to whose they are. A night kept to themselves ("Just me") lives here and nowhere else: never in a
// request, the query cache or a log line. All that ever leaves is its date, among the evenings a
// suggested week keeps clear (avoidFor, US-401), with nothing to say what the date is. A night told
// to a group is kept here too, so the morning after can be asked about; what the server says of
// the told ones wins (afterToday, afterToldRead). A night goes once it is answered, and at the latest two days after its
// date. Leaving a group drops the ones told to it; leaving the last one, signing out and deleting
// everything drop them all. Pure: use-nights.ts holds the store.

import { z } from 'zod';

import { addDays } from '../lib/calendar';
import { BigNightKindSchema, type BigNightKind } from './kinds';
import type { ToldNight } from './schemas';

export const BIG_NIGHTS_STORAGE_KEY = 'fourteen.big-nights';

/** How far ahead a night can be marked: today and the 13 days after it (docs/api.md). */
export const DAYS_AHEAD = 13;
const LAST_OF_WEEK = 6;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const NightSchema = z.object({
  date: z.string().regex(DATE),
  kind: BigNightKindSchema,
  /** 'you': on this phone only. 'group': a group was told. */
  told: z.enum(['you', 'group']),
  /** The group told; null when it was told on another phone. */
  groupId: z.string().min(1).nullable(),
  /** When this phone wrote it down, epoch ms. */
  at: z.number(),
});
export type BigNight = Readonly<z.infer<typeof NightSchema>>;

export const NightsSchema = z
  .object({ owner: z.string().min(1), nights: z.array(NightSchema).readonly() })
  .nullable();
export type Nights = Readonly<{ owner: string; nights: readonly BigNight[] }> | null;

/** The person's nights, soonest first; [] for none, or someone else's. */
export function nightsOf(kept: Nights, owner: string | null): readonly BigNight[] {
  return kept !== null && kept.owner === owner ? kept.nights : [];
}

export function nightOn(nights: readonly BigNight[], date: string): BigNight | null {
  return nights.find((night) => night.date === date) ?? null;
}

export function withoutNight(nights: readonly BigNight[], date: string): readonly BigNight[] {
  return nights.filter((night) => night.date !== date);
}

/** One a date: the night in place of any on it, the ones long gone dropped. */
export function withNight(
  nights: readonly BigNight[],
  night: BigNight,
  today: string,
): readonly BigNight[] {
  const others = withoutNight(nights, night.date).filter((each) => each.date >= addDays(today, -1));
  return [...others, night].sort((one, other) => one.date.localeCompare(other.date));
}

/** The nights told to a group the person is no longer in: gone with it. */
export function withoutGroup(nights: readonly BigNight[], groupId: string): readonly BigNight[] {
  return nights.filter((night) => night.groupId !== groupId);
}

/**
 * The evenings a suggested week keeps clear: the nights kept to themselves in that week or on the
 * evening before its Monday, as dates and nothing else. The told ones the server has already.
 */
export function avoidFor(week: string, nights: readonly BigNight[]): readonly string[] {
  const [from, to] = [addDays(week, -1), addDays(week, LAST_OF_WEEK)];
  return nights
    .filter((night) => night.told === 'you' && night.date >= from && night.date <= to)
    .map((night) => night.date);
}

type Told = Readonly<{ date: string; bigNight: Readonly<{ kind: BigNightKind }> | null }>;

/** Today's night as the server tells it, beside what the phone has: null when nothing changes. */
function toldToday(mine: BigNight | null, { date, bigNight }: Told, readAt: number) {
  if (bigNight === null || (mine?.told === 'group' && mine.kind === bigNight.kind)) return null;
  const groupId = mine?.groupId ?? null;
  return { date, kind: bigNight.kind, told: 'group', groupId, at: readAt } as const;
}

/**
 * The nights once Today has answered: today's told night as the server has it (told on another
 * phone, changed, or taken back there). A night written down here after that answer was asked for
 * stands, as does one kept to themselves with nothing told. The same list when nothing changed.
 */
export function afterToday(
  nights: readonly BigNight[],
  told: Told,
  readAt: number,
): readonly BigNight[] {
  const mine = nightOn(nights, told.date);
  if (mine !== null && mine.at > readAt) return nights;
  if (told.bigNight === null && mine?.told === 'group') return withoutNight(nights, told.date);
  const next = toldToday(mine, told, readAt);
  return next === null ? nights : withNight(nights, next, told.date);
}

/** The same night told to the same group: when it was written down says nothing about it. */
function sameTold(mine: BigNight | null, told: ToldNight): boolean {
  return mine?.told === 'group' && mine.kind === told.kind && mine.groupId === told.groupId;
}

/**
 * The nights once the server has said which were told, from today on: each of those is told, in place
 * of what the phone had on its date; a told one from today on that the server does not have is
 * dropped. One written down here after the read began stands, and a private one on any other date is
 * never touched. The same list when nothing changed.
 */
export function afterToldRead(
  nights: readonly BigNight[],
  told: readonly ToldNight[],
  { readAt, today }: Readonly<{ readAt: number; today: string }>,
): readonly BigNight[] {
  const newer = (date: string) => (nightOn(nights, date)?.at ?? 0) > readAt;
  const gone = nights.filter(
    (night) =>
      night.told === 'group' &&
      night.date >= today &&
      night.at <= readAt &&
      !told.some((each) => each.date === night.date),
  );
  const changed = told.filter(
    (each) => !newer(each.date) && !sameTold(nightOn(nights, each.date), each),
  );
  if (gone.length === 0 && changed.length === 0) return nights;
  return changed.reduce<readonly BigNight[]>(
    (list, { date, kind, groupId }) =>
      withNight(list, { date, kind, told: 'group', groupId, at: readAt }, today),
    nights.filter((night) => !gone.includes(night)),
  );
}

/** The dates a night can be marked on. */
export function datesAhead(today: string): readonly string[] {
  return Array.from({ length: DAYS_AHEAD + 1 }, (_, index) => addDays(today, index));
}
