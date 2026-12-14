// Ranks with ties, the crown (shared, withheld, and none before the first final week), most
// improved (a tie, and no rise), the season's end with a tie for last place, and Today before,
// during and after the season.

import { describe, expect, it } from 'vitest';

import { boardsOf } from '../boards.js';
import { rankedOf } from '../ranks.js';
import { todayOf } from '../today.js';
import { allDry, at, groupOf, january, type PersonParts } from './support/records.js';

const ann = (parts: Partial<PersonParts> = {}): PersonParts => ({ memberId: 'ann', displayName: 'Ann', ...parts });
const bob = (parts: Partial<PersonParts> = {}): PersonParts => ({ memberId: 'bob', displayName: 'bob', ...parts });
const cat = (parts: Partial<PersonParts> = {}): PersonParts => ({ memberId: 'cat', displayName: 'Cat', ...parts });
const dan = (parts: Partial<PersonParts> = {}): PersonParts => ({ memberId: 'dan', displayName: 'Dan', ...parts });

describe('ranks', () => {
  it('share a rank on a tie and skip the next (1, 1, 3), in name order within a rank', () => {
    const board = rankedOf([
      { memberId: 'e', displayName: 'Eve', value: 3 },
      { memberId: 'c', displayName: 'cat', value: 7 },
      { memberId: 'b', displayName: 'Bob', value: 10 },
      { memberId: 'a', displayName: 'ann', value: 10 },
      { memberId: 'd', displayName: 'Dan', value: 7 },
    ]);
    expect(board.map((row) => [row.memberId, row.rank])).toEqual([
      ['a', 1],
      ['b', 1],
      ['c', 3],
      ['d', 3],
      ['e', 5],
    ]);
  });
});

describe('the crown', () => {
  const tiedWeekTwo = [ann({ sessions: january(4, 6) }), bob({ sessions: january(4, 6) }), cat({ sessions: ['2027-01-04'] })];

  it('is shared on a tie, and held for the week that follows', () => {
    const boards = boardsOf(groupOf(at('2027-01-12'), tiedWeekTwo), 'ann');
    expect(boards.crowns).toEqual([{ week: 2, holders: ['ann', 'bob'], score: 5 }]);
    const byId = new Map(boards.people.map((person) => [person.memberId, person]));
    expect(byId.get('ann')).toMatchObject({ you: true, holdsCrown: true, crowns: { won: 0, shared: 1 }, heldCrownLastWeek: false });
    expect(byId.get('cat')).toMatchObject({ you: false, holdsCrown: false, crowns: { won: 0, shared: 0 } });
  });

  it('goes to nobody before the first week is final, and to nobody for a week everybody scored 0', () => {
    const early = boardsOf(groupOf(at('2027-01-04', '11:59'), [ann({ sessions: january(1, 3) }), bob()]), 'ann');
    expect(early.crowns).toEqual([]);
    expect(early.people.every((person) => !person.holdsCrown)).toBe(true);
    const nothing = boardsOf(groupOf(at('2027-01-12'), [ann(), bob()]), 'ann');
    expect(nothing.crowns).toEqual([]);
  });

  it('counts a crown won alone, and says who held it the week before too', () => {
    const boards = boardsOf(
      groupOf(at('2027-01-19'), [ann({ sessions: [...january(4, 6), ...january(11, 13)] }), bob({ sessions: ['2027-01-04'] })]),
      'bob',
    );
    expect(boards.crowns.map((crown) => [crown.week, crown.holders])).toEqual([
      [2, ['ann']],
      [3, ['ann']],
    ]);
    expect(boards.people[0]).toMatchObject({ holdsCrown: true, heldCrownLastWeek: true, crowns: { won: 2, shared: 0 } });
  });
});

describe('most improved', () => {
  const weekTwo = { ann: january(4, 6), bob: january(4, 6), cat: ['2027-01-04'] };

  it('names each of a tie, with the rise', () => {
    const people = [
      ann({ sessions: [...weekTwo.ann, ...january(11, 13)] }),
      bob({ sessions: [...weekTwo.bob, ...january(11, 13)], dry: allDry(january(11, 13)) }),
      cat({ sessions: [...weekTwo.cat, '2027-01-11'], dry: allDry(january(11, 13)) }),
    ];
    const boards = boardsOf(groupOf(at('2027-01-13', '22:00'), people), 'ann');
    expect(boards.people.map((person) => [person.memberId, person.mostImproved])).toEqual([
      ['ann', null],
      ['bob', { up: 3 }],
      ['cat', { up: 3 }],
    ]);
  });

  it('names nobody when nobody rose', () => {
    const people = [ann({ sessions: weekTwo.ann }), bob({ sessions: weekTwo.bob })];
    const boards = boardsOf(groupOf(at('2027-01-13', '22:00'), people), 'ann');
    expect(boards.people.every((person) => person.mostImproved === null)).toBe(true);
  });
});

describe('the boards', () => {
  it('are empty before the season, and leave a person not doing dry days off the dry-days board', () => {
    const before = boardsOf(groupOf(at('2026-12-30'), [ann(), bob()]), 'ann');
    expect(before.week).toBeNull();
    expect(before.boards).toEqual({
      week: { score: [], sessions: [], dryDays: [] },
      season: { score: [], sessions: [], dryDays: [] },
    });
    const off = [{ fromMonday: '2026-12-28', sessionsAWeek: 3, dry: false }];
    const running = boardsOf(groupOf(at('2027-01-12'), [ann({ targets: off }), bob({ dry: { '2027-01-11': 'dry' } })]), 'ann');
    expect(running.boards.week.dryDays.map((row) => row.memberId)).toEqual(['bob']);
    expect(running.boards.week.score.map((row) => row.memberId)).toEqual(['bob', 'ann']);
    expect(running.boards.season.dryDays.map((row) => row.memberId)).toEqual(['bob']);
    expect(running.week).toEqual({ number: 3, startsOn: '2027-01-11', endsOn: '2027-01-17', final: false });
  });

  it("name every one of a tie for last place once the season's last week is final", () => {
    const people = [ann({ sessions: january(4, 6) }), bob({ sessions: january(4, 6) }), cat(), dan()];
    expect(boardsOf(groupOf(at('2027-02-01', '11:59'), people), 'ann').end).toBeNull();
    const end = boardsOf(groupOf(at('2027-02-01', '12:00'), people), 'ann').end;
    expect(end).toEqual({
      lastPlace: ['cat', 'dan'],
      forfeit: 'Last place cooks dinner on 1 February.',
      sessions: { done: 6, target: 4 * 13, met: false },
      dryDays: { done: 0, target: 4 * 31, met: false },
    });
  });
});

describe('Today', () => {
  it('shows the week, the dry question, the bars and who trained today, in the group order', () => {
    const people = [
      bob({ sessions: ['2027-01-17'], dry: allDry(january(13, 16)) }),
      ann({ sessions: ['2027-01-11'], dry: allDry(january(11, 15)) }),
    ];
    const today = todayOf(groupOf(at('2027-01-17', '09:00'), people), 'ann');
    expect(today.date).toBe('2027-01-17');
    expect(today.dry).toMatchObject({
      doing: true,
      today: { date: '2027-01-17', answer: null, answeredAt: null },
      yesterday: { date: '2027-01-16', answer: null, open: true },
      streak: { days: 5, state: 'waiting' },
      seasonDays: 5,
    });
    expect(today.week).toMatchObject({ number: 3, score: 6, outOf: 14, sessions: { done: 1, target: 3, met: false } });
    expect(today.week?.days.map((day) => day.dry)).toEqual(['dry', 'dry', 'dry', 'dry', 'dry', 'open', 'open']);
    expect(today.group).toMatchObject({ people: 2, sessions: { done: 2, target: 26 }, dryDays: { done: 9, target: 62 } });
    expect(today.group.trainedToday).toEqual([
      { memberId: 'bob', displayName: 'bob', you: false, trained: true },
      { memberId: 'ann', displayName: 'Ann', you: true, trained: false },
    ]);
  });

  it('has no week and no question before the season, and keeps the last week after it', () => {
    const before = todayOf(groupOf(at('2026-12-30'), [ann()]), 'ann');
    expect(before).toMatchObject({ season: { state: 'before' }, week: null, dry: { today: null, yesterday: null } });
    const after = todayOf(groupOf(at('2027-02-01', '09:00'), [ann({ dry: allDry(january(25, 30)) })]), 'ann');
    expect(after).toMatchObject({ season: { state: 'ended' }, week: { number: 5 }, dry: { today: null } });
    expect(after.dry.yesterday).toMatchObject({ date: '2027-01-31', open: true });
    const afternoon = todayOf(groupOf(at('2027-02-01', '12:00'), [ann()]), 'ann');
    expect(afternoon.dry.yesterday).toMatchObject({ date: '2027-01-31', open: false });
    expect(todayOf(groupOf(at('2027-02-02'), [ann()]), 'ann').dry.yesterday).toBeNull();
    const changedAfter = [{ fromMonday: '2027-02-01', sessionsAWeek: 3, dry: false }];
    expect(todayOf(groupOf(at('2027-02-01', '09:00'), [ann({ targets: changedAfter })]), 'ann').dry.doing).toBe(true);
    expect(() => todayOf(groupOf(at('2027-01-12'), [ann()]), 'nobody')).toThrow('not a current member');
  });
});
