// A big night in words (PRD-004 US-403): the day it is, against today on the phone's clock, and the
// group's line. Within the next six days a weekday is enough; further on it needs its date too. Once
// the night has gone the line asks for nothing. Pure.

import { addDays, longDate, shortDate, weekdayName } from '../lib/calendar';
import type { BigNightKind } from './kinds';
import type { BigNight } from './nights';
import { BIG_NIGHT_COPY, KIND_IN_LINE, NIGHT_LINE_COPY } from './strings';

const WEEKDAY_IS_ENOUGH = 6;
const SATURDAY = 5;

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

/** A night's pill: "Tonight", "Tomorrow", "Sat 23 Jan". */
export function nightPill(date: string, today: string): string {
  if (date === today) return BIG_NIGHT_COPY.tonight;
  return date === addDays(today, 1) ? BIG_NIGHT_COPY.tomorrow : shortDate(date);
}

/**
 * Who knows about a night: only the person, or the group told, by name when the phone has it.
 * `settled`: the server has said which nights were told, so "only you" is known to be so.
 */
export function toldWords(
  night: BigNight,
  groups: readonly Readonly<{ id: string; name: string }>[],
  settled: boolean,
): string {
  if (night.told === 'you') return settled ? BIG_NIGHT_COPY.onlyYou : BIG_NIGHT_COPY.onThisPhone;
  const name = groups.find((group) => group.id === night.groupId)?.name;
  return name === undefined ? BIG_NIGHT_COPY.toldGroup : BIG_NIGHT_COPY.toldNamed(name);
}

/** The night a sheet opened on a week starts from: its Saturday, or tonight once that has gone. */
export function startNight(week: string, today: string): string {
  const saturday = addDays(week, SATURDAY);
  return saturday >= today ? saturday : today;
}
