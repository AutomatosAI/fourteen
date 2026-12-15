// The week score, a person's days in a week, the prorated session target, targets that change, the
// dry status of a day and the dry streak's four states.

import { describe, expect, it } from 'vitest';

import { dryStatusOf, personDatesIn, targetsIn, weekScoreOf, type PersonRecord } from '../person.js';
import { seasonDryDaysOf, streakOf, dayRefusalOf } from '../streak.js';
import { datesFrom } from '../calendar.js';
import { weeksOf, type Week } from '../weeks.js';
import { allDry, january, JANUARY, personOf, type PersonParts } from './support/records.js';

const WEEKS = weeksOf(JANUARY);
const ONLY_JANUARY = { season: JANUARY, previous: null };
const week = (number: number): Week => WEEKS[number - 1]!;

function scoreIn(parts: PersonParts, number: number, joinedOn = '2026-12-20') {
  const person = personOf({ ...parts, joinedOn });
  const w = week(number);
  return weekScoreOf(person, w, personDatesIn(w, datesFrom(w.startsOn, w.endsOn), joinedOn));
}

describe('the week score', () => {
  it('is out of 14 for a full week: 1 a dry day, 1 a check-in day up to 5, and 2 for the target', () => {
    const perfect = scoreIn({ memberId: 'a', dry: allDry(january(11, 17)), sessions: january(11, 17) }, 3);
    expect(perfect).toMatchObject({ score: 14, outOf: 14, sessions: { done: 7, target: 3, met: true }, dryDays: 7 });
    const two = scoreIn({ memberId: 'a', dry: allDry(january(11, 13)), sessions: january(11, 12) }, 3);
    expect(two).toMatchObject({ score: 5, sessions: { done: 2, target: 3, met: false } });
  });

  it('takes a slip out of the dry count and scores the rest', () => {
    const slipped = scoreIn({ memberId: 'a', dry: { ...allDry(january(11, 17)), '2027-01-14': 'drink' } }, 3);
    expect(slipped).toMatchObject({ score: 6, dryDays: 6 });
  });

  it('prorates the short first week (Friday 1 to Sunday 3): target 2 of 3 a week, out of 8', () => {
    const first = scoreIn({ memberId: 'a', dry: allDry(january(1, 3)), sessions: january(1, 2) }, 1);
    expect(first).toMatchObject({ score: 7, outOf: 8, sessions: { done: 2, target: 2, met: true } });
    expect(first?.dates).toEqual(january(1, 3));
  });

  it('counts a person who joined mid-week from the day they joined', () => {
    const late = scoreIn({ memberId: 'a', dry: allDry(january(13, 17)), sessions: january(13, 15) }, 3, '2027-01-13');
    expect(late).toMatchObject({ outOf: 12, score: 10, sessions: { done: 3, target: 3, met: true } });
    expect(late?.dates).toEqual(january(13, 17));
    expect(scoreIn({ memberId: 'a' }, 2, '2027-01-13')).toBeNull();
  });

  it('gives a person not doing dry days no dry points, and leaves them out of their outOf', () => {
    const targets = [{ fromMonday: '2026-12-28', sessionsAWeek: 4, dry: false }];
    const off = scoreIn({ memberId: 'a', targets, dry: allDry(january(11, 17)), sessions: january(11, 14) }, 3);
    expect(off).toMatchObject({ doingDry: false, dryDays: 0, outOf: 7, score: 6, sessions: { target: 4, met: true } });
  });

  it('counts a change of targets from the week it was made in, and leaves the weeks before as they were', () => {
    const targets = [
      { fromMonday: '2026-12-28', sessionsAWeek: 3, dry: true },
      { fromMonday: '2027-01-11', sessionsAWeek: 5, dry: true },
    ];
    const sessions = [...january(4, 6), ...january(11, 13)];
    expect(scoreIn({ memberId: 'a', targets, sessions }, 2)).toMatchObject({ score: 5, sessions: { target: 3, met: true } });
    expect(scoreIn({ memberId: 'a', targets, sessions }, 3)).toMatchObject({ score: 3, sessions: { target: 5, met: false } });
    expect(targetsIn(targets, '2027-01-18')).toEqual({ sessionsAWeek: 5, dry: true });
    expect(targetsIn([], '2027-01-18')).toEqual({ sessionsAWeek: 3, dry: true });
  });
});

describe("a day's dry question", () => {
  const person: PersonRecord = personOf({ memberId: 'a', dry: { '2027-01-14': 'dry', '2027-01-15': 'drink' } });
  const local = { date: '2027-01-17', minutes: 14 * 60 };

  it('is dry, drink, open, missed, to come, or off', () => {
    expect(dryStatusOf(person, '2027-01-14', true, local)).toBe('dry');
    expect(dryStatusOf(person, '2027-01-15', true, local)).toBe('drink');
    expect(dryStatusOf(person, '2027-01-16', true, local)).toBe('missed');
    expect(dryStatusOf(person, '2027-01-16', true, { date: '2027-01-17', minutes: 9 * 60 })).toBe('open');
    expect(dryStatusOf(person, '2027-01-17', true, local)).toBe('open');
    expect(dryStatusOf(person, '2027-01-18', true, local)).toBe('to_come');
    expect(dryStatusOf(person, '2027-01-14', false, local)).toBe('off');
  });

  it('refuses a day outside the season or before joining, then a closed one', () => {
    expect(dayRefusalOf(ONLY_JANUARY, '2027-01-13', '2027-01-12', local)).toBe('not_in_season');
    expect(dayRefusalOf(ONLY_JANUARY, '2026-12-20', '2027-02-01', local)).toBe('not_in_season');
    expect(dayRefusalOf(ONLY_JANUARY, '2026-12-20', '2027-01-15', local)).toBe('day_closed');
    expect(dayRefusalOf(ONLY_JANUARY, '2026-12-20', '2027-01-18', local)).toBe('day_closed');
    expect(dayRefusalOf(ONLY_JANUARY, '2026-12-20', '2027-01-17', local)).toBeNull();
  });
});

describe('the dry streak', () => {
  const streak = (parts: PersonParts, date: string, hour: number) =>
    streakOf(personOf(parts), JANUARY, parts.joinedOn ?? '2026-12-20', { date, minutes: hour * 60 });

  it('runs while the count stands, with today still to answer', () => {
    expect(streak({ memberId: 'a', dry: allDry(january(13, 16)) }, '2027-01-17', 14)).toEqual({ days: 4, state: 'running' });
    expect(streak({ memberId: 'a', dry: allDry(january(13, 17)) }, '2027-01-17', 22)).toEqual({ days: 5, state: 'running' });
  });

  it('waits while yesterday is open and not answered', () => {
    expect(streak({ memberId: 'a', dry: allDry(january(13, 15)) }, '2027-01-17', 9)).toEqual({ days: 3, state: 'waiting' });
  });

  it('restarts after a drink or a missed day, and counts again from a dry one', () => {
    const slip = { ...allDry(january(10, 15)), '2027-01-16': 'drink' as const };
    expect(streak({ memberId: 'a', dry: slip }, '2027-01-17', 14)).toEqual({ days: 0, state: 'restarts' });
    expect(streak({ memberId: 'a', dry: allDry(january(10, 15)) }, '2027-01-17', 14)).toEqual({ days: 0, state: 'restarts' });
    expect(streak({ memberId: 'a', dry: { ...slip, '2027-01-17': 'dry' } }, '2027-01-17', 22)).toEqual({ days: 1, state: 'running' });
  });

  it('starts with nothing counted yet, and stops quietly at a week without dry days', () => {
    expect(streak({ memberId: 'a' }, '2027-01-01', 10)).toEqual({ days: 0, state: 'starts' });
    expect(streak({ memberId: 'a' }, '2026-12-30', 10)).toEqual({ days: 0, state: 'starts' });
    const targets = [{ fromMonday: '2027-01-11', sessionsAWeek: 3, dry: false }];
    expect(streak({ memberId: 'a', targets, dry: allDry(january(4, 10)) }, '2027-01-12', 14)).toEqual({ days: 0, state: 'starts' });
  });

  it("counts the season's dry days of the weeks the person was doing them", () => {
    const targets = [{ fromMonday: '2027-01-11', sessionsAWeek: 3, dry: false }];
    expect(seasonDryDaysOf(personOf({ memberId: 'a', targets, dry: allDry(january(4, 12)) }), JANUARY)).toBe(7);
  });
});
