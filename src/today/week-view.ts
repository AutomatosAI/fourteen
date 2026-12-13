// How Today draws the server's week and the group's bars (C-08): the seven columns Monday to Sunday
// with each of the person's days as the server lists it (a day it does not list, outside their
// season, is drawn empty), what VoiceOver and TalkBack hear for the grid, and how many of a bar's
// segments are lit. Drawing only: no number here is shown as a score or a total (R6). Pure.

import { weekOf, weekdayName } from '../lib/calendar';
import { CALENDAR_COPY } from '../lib/strings';
import type { Bar, DayDry, Trained, Week } from './schemas';
import { WEEK_COPY } from './strings';

/** A target bar is drawn as this many segments (C-08's bars). */
export const BAR_SEGMENTS = 25;

export type WeekColumn = Readonly<{
  date: string;
  letter: string;
  /** null for a day that is not one of the person's (before they joined, outside the season). */
  dry: DayDry | null;
  session: boolean | null;
}>;

/** Monday to Sunday of the server's week, each with the person's day as listed. */
export function weekColumns(week: Week): readonly WeekColumn[] {
  return weekOf(week.startsOn).map((date, index) => {
    const day = week.days.find((each) => each.date === date);
    return {
      date,
      letter: CALENDAR_COPY.weekdayLetters[index] ?? '',
      dry: day?.dry ?? null,
      session: day?.session ?? null,
    };
  });
}

function columnWords(column: WeekColumn, doing: boolean): string {
  if (column.dry === null) return WEEK_COPY.dayNone;
  const parts = [
    doing ? WEEK_COPY.dayDry[column.dry] : '',
    column.session ? WEEK_COPY.daySession : '',
  ].filter((part) => part !== '');
  return parts.join(', ');
}

/** "This week by day: dry days and session days. Monday: dry, session. Tuesday: …". */
export function weekGridLabel(columns: readonly WeekColumn[], doing: boolean): string {
  const days = columns.map((column) => {
    const words = columnWords(column, doing);
    return words === '' ? weekdayName(column.date) : `${weekdayName(column.date)}: ${words}`;
  });
  return `${WEEK_COPY.gridLabel}. ${days.join('. ')}.`;
}

/**
 * How many of a bar's segments are lit: in proportion, all of them only once the target is met,
 * and none for a target of 0.
 */
export function litSegments(bar: Bar, segments: number = BAR_SEGMENTS): number {
  if (bar.target <= 0) return 0;
  if (bar.done >= bar.target) return segments;
  return Math.min(segments - 1, Math.round((bar.done / bar.target) * segments));
}

/**
 * The people with a tick in the server's list, for "Trained today 3 of 5". The contract gives the
 * list and not its count, so the count is the list's ticks, never worked out from anything else.
 */
export function trainedCount(trained: readonly Trained[]): number {
  return trained.filter((person) => person.trained).length;
}
