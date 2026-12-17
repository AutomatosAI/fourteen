// The week as the person changes it before keeping it (PRD-004 US-401): a day added, taken out,
// moved to a free day, or given a part or a type. Always in date order, one session a day, seven at
// most by its days. Nothing is sent until they keep it. Pure: each change is a new list.

import type { CheckInType, PlanPart } from '../today/schemas';
import type { PlannedDay } from './schemas';

/** A day added by hand starts in the evening, with nothing said about what. */
const FIRST_PART: PlanPart = 'evening';

const inOrder = (days: readonly PlannedDay[]): readonly PlannedDay[] =>
  [...days].sort((one, other) => one.date.localeCompare(other.date));

export function dayOn(days: readonly PlannedDay[], date: string): PlannedDay | null {
  return days.find((day) => day.date === date) ?? null;
}

export function withoutDay(days: readonly PlannedDay[], date: string): readonly PlannedDay[] {
  return days.filter((day) => day.date !== date);
}

/** The day put in, in place of any on its date. */
export function withDay(days: readonly PlannedDay[], day: PlannedDay): readonly PlannedDay[] {
  return inOrder([...withoutDay(days, day.date), day]);
}

export function withNewDay(days: readonly PlannedDay[], date: string): readonly PlannedDay[] {
  return dayOn(days, date) === null ? withDay(days, { date, part: FIRST_PART, type: null }) : days;
}

/** The session moved to another day with its part and type; a day already taken keeps its own. */
export function withMove(
  days: readonly PlannedDay[],
  from: string,
  to: string,
): readonly PlannedDay[] {
  const day = dayOn(days, from);
  if (day === null || dayOn(days, to) !== null) return days;
  return withDay(withoutDay(days, from), { ...day, date: to });
}

export function withPart(
  days: readonly PlannedDay[],
  date: string,
  part: PlanPart,
): readonly PlannedDay[] {
  return days.map((day) => (day.date === date ? { ...day, part } : day));
}

export function withType(
  days: readonly PlannedDay[],
  date: string,
  type: CheckInType | null,
): readonly PlannedDay[] {
  return days.map((day) => (day.date === date ? { ...day, type } : day));
}

/** The days with nothing said about what given the type of the programme followed; null leaves them. */
export function withSessions(
  days: readonly PlannedDay[],
  type: CheckInType | null,
): readonly PlannedDay[] {
  return type === null ? days : days.map((day) => (day.type === null ? { ...day, type } : day));
}

/** What can be sent: a day gone by while the screen was open is never sent back. */
export function fromToday(days: readonly PlannedDay[], today: string): readonly PlannedDay[] {
  return days.filter((day) => day.date >= today);
}

/** The free days a session can move to. */
export function freeDays(days: readonly PlannedDay[], ahead: readonly string[]): readonly string[] {
  return ahead.filter((date) => dayOn(days, date) === null);
}

const same = (one: PlannedDay, other: PlannedDay | null) =>
  other !== null && one.part === other.part && one.type === other.type;

/**
 * The dates taken out, when taking days out of the week kept is all the person did; null when
 * anything was added, moved or changed. Taking back never asks for the newer wording, and keeping a
 * week does (docs/api.md), so the two go by different calls.
 */
export function dropsOnly(
  kept: readonly PlannedDay[],
  days: readonly PlannedDay[],
): readonly string[] | null {
  if (!days.every((day) => same(day, dayOn(kept, day.date)))) return null;
  const gone = kept.filter((day) => dayOn(days, day.date) === null).map((day) => day.date);
  return gone.length === 0 ? null : gone;
}
