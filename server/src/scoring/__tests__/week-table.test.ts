// The week's table for the round-up and the group's facts: ranks among the people included, the
// crown held now, most improved, met targets, the bars on course; the crowns of final weeks; when a
// round-up is due; and the facts in words with no figure.

import { describe, expect, it } from 'vitest';

import { roomContextOf, roundUpContextOf, tableWords } from '../../chat/facts.js';
import { localNowOf } from '../calendar.js';
import { finalCrownsOf, roundUpDue, weekTableOf } from '../week-table.js';
import { weeksOf } from '../weeks.js';
import { allDry, at, groupOf, january, JANUARY, LISBON } from './support/records.js';

const people = [
  { memberId: 'ann', displayName: 'Ann', sessions: january(4, 8), dry: allDry(january(4, 10)) },
  { memberId: 'bob', displayName: 'Bob', sessions: january(4, 5) },
  { memberId: 'cat', displayName: 'Cat', sessions: january(11, 12), dry: allDry(january(11, 12)) },
];
const everyone = (): boolean => true;

describe('weekTableOf', () => {
  it('ranks the included people, names the crown held now, most improved and met targets', () => {
    const table = weekTableOf(groupOf(at('2027-01-12', '20:00'), people), everyone);
    expect(table?.week).toEqual({ number: 3, monday: '2027-01-11', startsOn: '2027-01-11', endsOn: '2027-01-17' });
    expect(table?.people.map((row) => [row.memberId, row.rank, row.holdsCrown, row.mostImproved, row.metTarget])).toEqual([
      ['cat', 1, false, { up: 4 }, false],
      ['ann', 2, true, null, false],
      ['bob', 2, false, null, false],
    ]);
  });

  it('ranks among the included only, and takes a named week', () => {
    const table = weekTableOf(groupOf(at('2027-01-11', '09:00'), people), (id) => id !== 'ann', '2027-01-04');
    expect(table?.week.number).toBe(2);
    expect(table?.people.map((row) => [row.memberId, row.rank, row.sessions])).toEqual([
      ['bob', 1, 2],
      ['cat', 2, 0],
    ]);
  });

  it('says whether each bar is on course for the season so far', () => {
    const table = weekTableOf(groupOf(at('2027-01-10', '20:00'), people), everyone);
    expect(table?.bars.sessions).toMatchObject({ done: 7, onCourse: false });
    expect(weekTableOf(groupOf(at('2027-01-10', '20:00'), people), everyone, '2027-02-01')).toBeNull();
    expect(weekTableOf(groupOf(at('2026-12-30'), people), everyone)).toBeNull();
  });

  it('marks the most improved from the second week on', () => {
    const rising = [
      { memberId: 'ann', displayName: 'Ann', sessions: ['2027-01-01'] },
      { memberId: 'bob', displayName: 'Bob', sessions: january(4, 6) },
    ];
    const table = weekTableOf(groupOf(at('2027-01-10', '20:00'), rising), everyone);
    expect(table?.people.find((row) => row.memberId === 'bob')?.mostImproved).toEqual({ up: 5 });
  });
});

describe('finalCrownsOf and roundUpDue', () => {
  it("lists every final week's crown with its Monday", () => {
    expect(finalCrownsOf(groupOf(at('2027-01-11', '12:00'), people))).toEqual([{ week: 2, monday: '2027-01-04', startsOn: '2027-01-04', holders: ['ann'] }]);
    expect(finalCrownsOf(groupOf(at('2027-01-11', '11:59'), people))).toEqual([]);
  });

  it('is due from 19:00 on the last day until noon the day after, for a week cut short too', () => {
    const [first] = weeksOf(JANUARY);
    const second = weeksOf(JANUARY)[1];
    if (first === undefined || second === undefined) throw new Error('January has weeks');
    const due = (week: typeof first, when: Date): boolean => roundUpDue(week, localNowOf(when, LISBON));
    expect(due(second, at('2027-01-10', '18:59'))).toBe(false);
    expect(due(second, at('2027-01-10', '19:00'))).toBe(true);
    expect(due(second, at('2027-01-11', '11:59'))).toBe(true);
    expect(due(second, at('2027-01-11', '12:00'))).toBe(false);
    expect(due(first, at('2027-01-03', '19:00'))).toBe(true);
    const short = { ...JANUARY, endsOn: '2027-01-13' };
    const last = weeksOf(short).at(-1);
    expect(last !== undefined && roundUpDue(last, localNowOf(at('2027-01-13', '19:30'), LISBON))).toBe(true);
  });
});

describe('the facts in words', () => {
  it('say the week with no figure, a shared lead and crown, and the bars', () => {
    const table = weekTableOf(groupOf(at('2027-01-12', '20:00'), people), everyone);
    const words = tableWords(table);
    expect(words).toEqual([
      '"Cat" leads the week.',
      '"Ann" holds the crown.',
      '"Cat" rose most on last week.',
      'Nobody has met their session target yet this week.',
      "The group's training total is behind.",
      "The group's dry days total is behind.",
    ]);
    expect(tableWords(null)).toEqual(['The season has not started yet.']);
    const tied = { people: [
      { displayName: 'A', rank: 1, score: 3, holdsCrown: true, mostImproved: { up: 2 }, metTarget: true },
      { displayName: 'B', rank: 1, score: 3, holdsCrown: true, mostImproved: null, metTarget: true },
    ], bars: { sessions: { onCourse: true }, dryDays: { onCourse: true } } };
    expect(tableWords(tied)).toEqual([
      '"A" and "B" share the lead.',
      '"A" and "B" share the crown.',
      '"A" rose most on last week.',
      '"A" and "B" have met their session targets this week.',
      "The group's training total is on course.",
      "The group's dry days total is on course.",
    ]);
    expect(tableWords({ ...tied, people: [{ ...tied.people[1], score: 0, holdsCrown: false, metTarget: false } as never] })[0]).toBe(
      'Nobody has scored yet this week.',
    );
  });

  it('build each context with no digit but in names', () => {
    const table = weekTableOf(groupOf(at('2027-01-12', '20:00'), people), everyone);
    const room = roomContextOf('gentle', table, [], () => 'Ann', table);
    const nobody = { people: [], bars: { sessions: { onCourse: false }, dryDays: { onCourse: false } } };
    const roundUp = roundUpContextOf('merciless', table ?? nobody, [], table);
    for (const text of [room, roundUp]) expect(text).not.toMatch(/\d/);
    expect(room).toContain('None to pass on.');
    expect(roundUp).toContain('Banter level: merciless.');
  });
});
