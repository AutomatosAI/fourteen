// A big night in words (PRD-004 US-403): the day it is, against today on the phone's clock, and the
// group's line. Within the next six days a weekday is enough; further on it needs its date too. Once
// the night has gone the line asks for nothing. Pure.

import { addDays, longDate, weekdayName } from '../lib/calendar';
import type { BigNightKind } from './kinds';
import { KIND_IN_LINE, NIGHT_LINE_COPY } from './strings';

const WEEKDAY_IS_ENOUGH = 6;

/** "tonight", "tomorrow", "on Saturday", "on Saturday 30 January". */
export function nightWhen(date: string, today: string): string {
  if (date === today) return NIGHT_LINE_COPY.tonight;
  if (date === addDays(today, 1)) return NIGHT_LINE_COPY.tomorrow;
  const near = date <= addDays(today, WEEKDAY_IS_ENOUGH);
  return NIGHT_LINE_COPY.on(near ? weekdayName(date) : longDate(date));
}

/** "Sam has a night out on Saturday. Back them." */
export function bigNightLine(
  name: string,
  night: Readonly<{ date: string; kind: BigNightKind }>,
  today: string,
): string {
  const what = KIND_IN_LINE[night.kind];
  return night.date < today
    ? NIGHT_LINE_COPY.gone(name, what, weekdayName(night.date))
    : NIGHT_LINE_COPY.ahead(name, what, nightWhen(night.date, today));
}
