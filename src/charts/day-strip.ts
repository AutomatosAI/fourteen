// The day strip's shape (DayStrip.tsx): seven days in a row, Monday first, each with its letter,
// its date, how it is marked and, when it can be pressed, what a press does. The screen that draws
// one hands in what each day says; nothing here counts or decides. Pure.

import { partsOf, weekdayName, weekOf } from '../lib/calendar';
import { CALENDAR_COPY } from '../lib/strings';
import { DAY_STRIP_COPY } from './strings';

/**
 * How a day is drawn, each with its own shape so it is never told by colour alone:
 * `none` a small dot, `planned` a ring, `done` a filled disc, `several` a disc in a ring (more than
 * one person in), `off` nothing (a day that takes none).
 */
export type DayStripState = 'none' | 'planned' | 'done' | 'several' | 'off';

export type DayStripDay = Readonly<{
  /** The date, YYYY-MM-DD: the day's key. */
  date: string;
  /** What stands over the mark: "M". */
  label: string;
  state: DayStripState;
  /** The day it is now on the group's clock: boxed, and said in words. */
  today: boolean;
  /** What VoiceOver and TalkBack hear for the day, its name first (sayDay). */
  says: string;
  /** Picked (the screen shows this day's detail under the strip). */
  selected?: boolean;
  /** With it, the day is a button. */
  onPress?: () => void;
}>;

export type DayStripProps = Readonly<{
  /** Seven days, Monday first (daysOfWeek gives their dates and letters). */
  days: readonly DayStripDay[];
  /** What the strip is: "Your week by day". */
  accessibilityLabel: string;
  /** The marks' colour, from the look's roles: the session's unless named. */
  colour?: string;
}>;

/** The number under the mark: the date's day, "17". */
export const dayNumber = (date: string): string => String(partsOf(date).day);

/** "Wednesday 13, today: session", or the day alone when nothing is said of it. */
export function sayDay(date: string, today: boolean, words: string): string {
  const name = `${weekdayName(date)} ${dayNumber(date)}${today ? DAY_STRIP_COPY.today : ''}`;
  return words === '' ? name : `${name}: ${words}`;
}

/** The seven days of the week `date` is in, each marked and said as `mark` answers for it. */
export function daysOfWeek(
  date: string,
  today: string,
  mark: (
    day: string,
  ) => Readonly<{ state: DayStripState; words: string; selected?: boolean; onPress?: () => void }>,
): readonly DayStripDay[] {
  return weekOf(date).map((day, index) => {
    const { state, words, selected, onPress } = mark(day);
    return {
      date: day,
      label: CALENDAR_COPY.weekdayLetters[index] ?? '',
      state,
      today: day === today,
      says: sayDay(day, day === today, words),
      ...(selected === undefined ? {} : { selected }),
      ...(onPress === undefined ? {} : { onPress }),
    };
  });
}
