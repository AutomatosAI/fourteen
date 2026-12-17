// The season week by week (history.ts): each point's parts add up to its score, the running total,
// another member only while on the score board, the viewer always, a week before the person
// joined left out, and the viewer's bests with the longest run of dry days.

import { describe, expect, it } from 'vitest';

import { historyOf } from '../history.js';
import { longestDryStreakOf } from '../streak.js';
import { localNowOf } from '../calendar.js';
import { allDry, at, groupOf, january, JANUARY, LISBON, personOf, type PersonParts } from './support/records.js';

const ann = (parts: Partial<PersonParts> = {}): PersonParts => ({ memberId: 'ann', displayName: 'Ann', ...parts });
const bob = (parts: Partial<PersonParts> = {}): PersonParts => ({ memberId: 'bob', displayName: 'Bob', ...parts });

describe('historyOf', () => {
  const people = [
    ann({ sessions: january(4, 8), dry: allDry(january(1, 10)) }),
    bob({ sessions: ['2027-01-11'], dry: allDry(january(11, 12)) }),
  ];

  it('gives each week begun so far, with its finality', () => {
    const history = historyOf(groupOf(at('2027-01-12'), people), 'ann');
    expect(history.weeks.map((week) => [week.number, week.startsOn, week.final])).toEqual([
      [1, '2027-01-01', true],
      [2, '2027-01-04', true],
      [3, '2027-01-11', false],
    ]);
  });

  it('splits each week score into its three parts and keeps a running total', () => {
    const history = historyOf(groupOf(at('2027-01-12'), people), 'ann');
    const mine = history.people.find((person) => person.you);
    expect(mine?.weeks.map((point) => [point.week, point.score, point.total])).toEqual([
      [1, 3, 3],
      [2, 14, 17],
      [3, 0, 17],
    ]);
    for (const point of mine?.weeks ?? []) {
      expect(point.points.dryDays + point.points.checkIns + point.points.target).toBe(point.score);
    }
    expect(mine?.weeks[1]?.points).toEqual({ dryDays: 7, checkIns: 5, target: 2 });
    expect(mine?.weeks[1]).toMatchObject({ sessions: 5, sessionsTarget: 3, dryDays: 7, doingDry: true, outOf: 14 });
  });

  it('leaves out another member off the score board, never the viewer', () => {
    const input = groupOf(at('2027-01-12'), [ann({ sessions: january(4, 6) }), bob()]);
    const hidden = { ...input, people: input.people.map((person) => (person.memberId === 'bob' ? { ...person, shares: { checkIns: true, dryDays: false } } : person)) };
    expect(historyOf(hidden, 'ann').people.map((person) => person.memberId)).toEqual(['ann']);
    expect(historyOf(hidden, 'bob').people.map((person) => [person.memberId, person.you])).toEqual([
      ['ann', false],
      ['bob', true],
    ]);
  });

  it('gives the viewer their bests: best week, most check-in days in a week, longest dry run', () => {
    const history = historyOf(groupOf(at('2027-01-12'), people), 'ann');
    expect(history.bests).toEqual({ weekScore: 14, sessionsInAWeek: 5, dryStreak: 10 });
    expect(historyOf(groupOf(at('2026-12-28'), people), 'ann').bests).toEqual({ weekScore: null, sessionsInAWeek: null, dryStreak: 0 });
  });
});

describe('longestDryStreakOf', () => {
  const local = localNowOf(at('2027-01-20'), LISBON);
  const streak = (dry: PersonParts['dry'], joinedOn = '2026-12-20') =>
    longestDryStreakOf(personOf({ memberId: 'a', dry, joinedOn }), JANUARY, joinedOn, local);

  it('counts the longest run, broken by a drink or a missed day', () => {
    expect(streak({ ...allDry(january(1, 6)), '2027-01-07': 'drink', ...allDry(january(8, 10)) })).toBe(6);
    expect(streak({ ...allDry(january(1, 3)), ...allDry(january(5, 9)) })).toBe(5);
    expect(streak({})).toBe(0);
  });

  it('lets an open day pass without ending the run', () => {
    expect(streak({ ...allDry(january(15, 18)), '2027-01-20': 'dry' })).toBe(5);
  });
});
