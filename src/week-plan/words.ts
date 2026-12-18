// A planned day in words, and the week as a strip (PRD-004 US-401): the day's part ("Evening") and
// what if the person said ("Run"). A day trained already is filled in, from Today's own week; a day
// gone by is left blank; a planned day is a ring. Today's card names the days. Never a count of a
// person's sessions. Pure.

import { daysOfWeek, type DayStripDay } from '../charts/day-strip';
import { weekdayName } from '../lib/calendar';
import { listInWords } from '../lib/words';
import { PART_WORDS } from '../plans/strings';
import type { CheckInType, PlanPart } from '../today/schemas';
import { CHECK_IN_COPY } from '../today/strings';
import { dayOn } from './plan-draft';
import type { PlannedDay } from './schemas';
import { WEEK_PLAN_COPY } from './strings';

/** "Evening", or "Evening, Run". */
export function sessionWords(part: PlanPart, type: CheckInType | null): string {
  return type === null ? PART_WORDS[part] : `${PART_WORDS[part]}, ${CHECK_IN_COPY.types[type]}`;
}

/** Today's card: "You’re in on Monday, Wednesday and Saturday.", or what planning does. */
export function cardLine(days: readonly PlannedDay[], which: 'this' | 'next'): string {
  if (days.length > 0) {
    return WEEK_PLAN_COPY.cardPlanned(listInWords(days.map((day) => weekdayName(day.date))));
  }
  return which === 'next' ? WEEK_PLAN_COPY.cardNext : WEEK_PLAN_COPY.cardThis;
}

export type StripOf = Readonly<{
  week: string;
  today: string;
  days: readonly PlannedDay[];
  /** The dates the person has trained on, from Today's week. */
  trained: readonly string[];
  selected?: string | null;
  /** With it, each day still to come is a button. */
  onPress?: (date: string) => void;
}>;

/** One day's mark and words, before it is made a button. */
function markOf(of: StripOf, date: string) {
  if (of.trained.includes(date)) {
    return { state: 'done', words: WEEK_PLAN_COPY.trained } as const;
  }
  if (date < of.today) return { state: 'off', words: WEEK_PLAN_COPY.gone } as const;
  const day = dayOn(of.days, date);
  if (day === null) return { state: 'none', words: WEEK_PLAN_COPY.free } as const;
  return { state: 'planned', words: sessionWords(day.part, day.type) } as const;
}

export function stripDays(of: StripOf): readonly DayStripDay[] {
  const { onPress } = of;
  return daysOfWeek(of.week, of.today, (date) => ({
    ...markOf(of, date),
    ...(of.selected === undefined ? {} : { selected: of.selected === date }),
    ...(onPress === undefined || date < of.today ? {} : { onPress: () => onPress(date) }),
  }));
}
