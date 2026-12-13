// Me's month (C-15): the calendar month of the server's today, Monday first, each date with the
// person's day as GET /v1/me/days lists it (a date it leaves out, outside the season or before they
// joined, is drawn plain), and the words VoiceOver and TalkBack hear for each ("2 January: dry,
// session"). The tiles' numbers are the server's (Today's and the boards'), never counted here. Pure.

import { dayAndMonth, datesOfMonth, monthRange, weekdayOf } from '../lib/calendar';
import type { DayRange, MyDay } from './api';
import { ME_COPY } from './strings';

export type MonthCell =
  | Readonly<{ kind: 'blank'; key: string }>
  | Readonly<{
      kind: 'day';
      key: string;
      date: string;
      day: number;
      dry: boolean;
      drink: boolean;
      session: boolean;
      today: boolean;
      label: string;
    }>;

/** The month to ask for: the whole calendar month the server's today is in. */
export function monthOf(today: string): DayRange {
  return monthRange(today);
}

function labelOf(date: string, day: MyDay | undefined, today: boolean): string {
  const words: readonly (string | null)[] = [
    day?.dry === 'dry' ? ME_COPY.dayDry : null,
    day?.dry === 'drink' ? ME_COPY.dayDrink : null,
    day?.session ? ME_COPY.daySession : null,
    today ? ME_COPY.dayToday : null,
  ];
  const parts = words.filter((part): part is string => part !== null);
  return parts.length === 0 ? dayAndMonth(date) : `${dayAndMonth(date)}: ${parts.join(', ')}`;
}

/** Blank cells up to the month's first weekday, then each of its dates. */
export function monthCells(today: string, days: readonly MyDay[]): readonly MonthCell[] {
  const dates = datesOfMonth(today);
  const lead = weekdayOf(dates[0] ?? today);
  const blanks: MonthCell[] = Array.from({ length: lead }, (_, index) => ({
    kind: 'blank',
    key: `blank-${index}`,
  }));
  const cells: MonthCell[] = dates.map((date, index) => {
    const found = days.find((each) => each.date === date);
    return {
      kind: 'day',
      key: date,
      date,
      day: index + 1,
      dry: found?.dry === 'dry',
      drink: found?.dry === 'drink',
      session: Boolean(found?.session),
      today: date === today,
      label: labelOf(date, found, date === today),
    };
  });
  return [...blanks, ...cells];
}
