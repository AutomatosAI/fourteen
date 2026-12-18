// Which week and which nights a plan of dinners is for (docs/api.md, "Chef's dinners"). A week is named
// by its Monday: this week or the next, on the clock of the group named (the one joined first with none
// named, UTC for a person in none), since the dinners are the person's and no group's. The nights Chef
// is asked for are the first of the week still to come, tonight among them: as many as asked, or the
// ones there are late in a week. The server picks them, so Chef writes no date and none that has gone.

import { z } from 'zod';

import { dayNumberOf } from '../groups/season.js';
import { addDays, dayOf, mondayOf } from '../scoring/calendar.js';
import { NIGHTS, type Night } from './content.js';

const DAYS_PER_WEEK = 7;

/** A real date that is a Monday, `YYYY-MM-DD`. */
export const mondaySchema = z.string().refine((value) => dayNumberOf(value) !== null && mondayOf(value) === value);

/** Whether the Monday is this week's or the next one's, `today` being the date on the clock used. */
export function isThisWeekOrNext(week: string, today: string): boolean {
  const monday = mondayOf(today);
  return week === monday || week === addDays(monday, DAYS_PER_WEEK);
}

/** The first `count` nights of the week from `today` on, or the ones left: at least tonight, for this
 * week or the next. */
export function nightsFrom(week: string, today: string, count: number): Night[] {
  const gone = Math.max(0, dayOf(today) - dayOf(week));
  return NIGHTS.slice(gone, gone + count);
}
