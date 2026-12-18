// What Today says of a big night (PRD-004 US-403): on the day, the card with the pint button and the
// fixed words; from the next morning, one private question, until it is answered or that day is
// over. A night told to the group and one kept to yourself are the same here. The evening runs into
// the small hours: until MORNING_FROM_HOUR the night is still on and nothing is asked. Only for a
// person doing dry days, as the pint button is (src/today/pint-shown.ts), and nothing while Today's
// read is from an earlier day. Pure.

import { addDays } from '../lib/calendar';
import type { BigNightKind } from './kinds';
import { nightOn, type BigNight } from './nights';

/** The morning after starts here, on the phone's clock. */
export const MORNING_FROM_HOUR = 5;

export type OnTheDay = Readonly<{
  /** The night that is on: today's, or last night's until the morning. */
  tonight: BigNight | null;
  /** Last night's, once it is morning: asked about, privately. */
  asking: BigNight | null;
}>;

const NOTHING: OnTheDay = Object.freeze({ tonight: null, asking: null });

export type OnTheDayOf = Readonly<{
  nights: readonly BigNight[];
  today: Readonly<{
    date: string;
    dry: Readonly<{ doing: boolean }>;
    bigNight: Readonly<{ kind: BigNightKind }> | null;
  }>;
  nowMs: number;
  /** Today was read on the day it is now (readOnSameDay). */
  sameDay: boolean;
}>;

/** Today's night: the server's told one, or this phone's. */
function todays({ nights, today }: OnTheDayOf): BigNight | null {
  const mine = nightOn(nights, today.date);
  if (today.bigNight === null || mine !== null) return mine;
  const { kind } = today.bigNight;
  return { date: today.date, kind, told: 'group', groupId: null, at: 0 };
}

export function onTheDay(of: OnTheDayOf): OnTheDay {
  const { today, nights, nowMs, sameDay } = of;
  if (!today.dry.doing || !sameDay) return NOTHING;
  const last = nightOn(nights, addDays(today.date, -1));
  const morning = new Date(nowMs).getHours() >= MORNING_FROM_HOUR;
  if (!morning) return { tonight: last ?? todays(of), asking: null };
  return { tonight: todays(of), asking: last };
}
