// Who has done the week's challenge, worked out from check-ins alone (PRD-002 US-206). Pure: no
// clock, no database; the group's records, its zone and the week come in as arguments, so a
// check-in taken back, or one replaced by a Health one with another time, changes the answer the
// next time it is worked out. Nothing here scores.
//
// A session counts in the week it was checked in for (its day, worked out from its start in the
// group's zone when it was kept), and its start is read on the group's clocks. A member counts only
// their own days in it (their check-ins are only ever taken for those). The group's challenge
// (everyone_trains) counts the members who share check-ins and have days in the week: one who does
// not share is in neither its count nor its list, so nothing about them shows.

import { dayOf, localNowOf } from '../scoring/calendar.js';
import { joinedOnOf, sharesOf, type CheckInType, type PersonRecord } from '../scoring/person.js';
import { GROUP_KIND, type ChallengeKind } from './kinds.js';

export type Span = Readonly<{ startsOn: string; endsOn: string }>;

export type ChallengeSession = Readonly<{ date: string; startMinutes: number; minutes: number; type: CheckInType }>;

export type Progress = Readonly<{ done: number; target: number; met: boolean }>;

type PersonKind = Exclude<ChallengeKind, 'everyone_trains'>;

const TARGETS: Readonly<Record<PersonKind, number>> = {
  early_bird: 2,
  lunch_break: 2,
  weekend_double: 2,
  mix_it_up: 3,
  long_one: 1,
  four_days: 4,
  back_to_back: 2,
  out_the_door: 2,
};

/** Minutes after midnight on the group's clocks. */
const EIGHT_AM = 8 * 60;
const LUNCH_FROM = 11 * 60 + 30;
const LUNCH_TO = 14 * 60;
const LONG_MINUTES = 60;
const OUT_THE_DOOR: ReadonlySet<CheckInType> = new Set(['run', 'walk', 'cycle']);
const DAYS_PER_WEEK = 7;
/** 1970-01-01 (day 0) was a Thursday: three days after a Monday. */
const THURSDAY_AFTER_MONDAY = 3;
const SATURDAY = 5;
const SUNDAY = 6;

/** 0 for Monday to 6 for Sunday. */
export function weekdayOf(date: string): number {
  return (((dayOf(date) + THURSDAY_AFTER_MONDAY) % DAYS_PER_WEEK) + DAYS_PER_WEEK) % DAYS_PER_WEEK;
}

export const daysIn = (span: Span): number => dayOf(span.endsOn) - dayOf(span.startsOn) + 1;

export const inSpan = (span: Span, date: string): boolean => date >= span.startsOn && date <= span.endsOn;

/** The person's sessions in the week, each with its start on the group's clocks. */
export function sessionsIn(person: PersonRecord, zone: string, span: Span): ChallengeSession[] {
  return [...person.checkIns.values()]
    .filter((checkIn) => inSpan(span, checkIn.date))
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((checkIn) => ({
      date: checkIn.date,
      startMinutes: localNowOf(checkIn.startedAt, zone).minutes,
      minutes: checkIn.minutes,
      type: checkIn.type,
    }));
}

/** The longest run of days in a row the sessions fall on. */
function longestRun(sessions: readonly ChallengeSession[]): number {
  const days = [...new Set(sessions.map((session) => dayOf(session.date)))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  days.forEach((day, index) => {
    run = index > 0 && days[index - 1] === day - 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

function countOf(kind: PersonKind, sessions: readonly ChallengeSession[]): number {
  switch (kind) {
    case 'early_bird':
      return sessions.filter((session) => session.startMinutes < EIGHT_AM).length;
    case 'lunch_break':
      return sessions.filter((session) => session.startMinutes >= LUNCH_FROM && session.startMinutes <= LUNCH_TO).length;
    case 'weekend_double':
      return new Set(sessions.map((session) => weekdayOf(session.date)).filter((day) => day === SATURDAY || day === SUNDAY)).size;
    case 'mix_it_up':
      return new Set(sessions.map((session) => session.type)).size;
    case 'long_one':
      return sessions.filter((session) => session.minutes >= LONG_MINUTES).length;
    case 'four_days':
      return new Set(sessions.map((session) => session.date)).size;
    case 'back_to_back':
      return longestRun(sessions);
    case 'out_the_door':
      return sessions.filter((session) => OUT_THE_DOOR.has(session.type)).length;
  }
}

/** The fewest days a week needs for the kind: one session a day counts, so as many days as it takes
 * sessions and one to spare; a single session needs only its day. */
export function daysFor(kind: ChallengeKind): number {
  const sessions = kind === 'everyone_trains' ? 1 : TARGETS[kind];
  return sessions === 1 ? 1 : sessions + 1;
}

/** A person's progress on a challenge of their own: done counted up to the target. */
export function progressOf(kind: PersonKind, sessions: readonly ChallengeSession[]): Progress {
  const target = TARGETS[kind];
  const done = Math.min(countOf(kind, sessions), target);
  return { done, target, met: done >= target };
}

/** Whether the member has days in the week: joined on or before its last day. */
export const hasDaysIn = (person: PersonRecord, zone: string, span: Span): boolean => joinedOnOf(person, zone) <= span.endsOn;

/** The members the group's challenge counts: those who share check-ins and have days in the week. */
export function countedForGroup(people: readonly PersonRecord[], zone: string, span: Span): PersonRecord[] {
  return people.filter((person) => sharesOf(person).checkIns && hasDaysIn(person, zone, span));
}

/** The group's progress on everyone_trains: the counted members who have trained, of all of them. */
export function groupProgressOf(people: readonly PersonRecord[], zone: string, span: Span): Progress {
  const counted = countedForGroup(people, zone, span);
  const done = counted.filter((person) => sessionsIn(person, zone, span).length > 0).length;
  return { done, target: counted.length, met: counted.length > 0 && done === counted.length };
}

export const isGroupKind = (kind: ChallengeKind): kind is typeof GROUP_KIND => kind === GROUP_KIND;

/** A member's progress on the week's challenge, or null for the group's challenge. */
export function personProgressOf(kind: ChallengeKind, person: PersonRecord, zone: string, span: Span): Progress | null {
  return isGroupKind(kind) ? null : progressOf(kind, sessionsIn(person, zone, span));
}

export type WeekDone = Readonly<{
  /** The members who have done a challenge of their own, in the order given (every member: what
   * each reader may see of them is cut later). */
  members: readonly string[];
  /** The group's progress on everyone_trains; null for any other kind. */
  group: Progress | null;
}>;

/** Who has done the week's challenge now. */
export function weekDoneOf(kind: ChallengeKind, people: readonly PersonRecord[], zone: string, span: Span): WeekDone {
  if (isGroupKind(kind)) return { members: [], group: groupProgressOf(people, zone, span) };
  const members = people.filter((person) => personProgressOf(kind, person, zone, span)?.met === true).map((person) => person.memberId);
  return { members, group: null };
}

/** Settled: someone has done it (or the whole group has), so it can no longer be swapped. */
export function isSettled(done: WeekDone): boolean {
  return done.members.length > 0 || done.group?.met === true;
}

/** Settled as the group may know it: only members who share their check-ins count, so the owner's
 * swap (and `canSwap`) tells nobody that a member who keeps their check-ins to themselves did it. */
export function isSettledForGroup(kind: ChallengeKind, people: readonly PersonRecord[], zone: string, span: Span): boolean {
  return isSettled(weekDoneOf(kind, people.filter((person) => sharesOf(person).checkIns), zone, span));
}
