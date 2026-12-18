// The chat's lines of PRD-004: a team in the league and the league week's crown, a tie naming each,
// with people's own names said so that any of them reads right; and which answer is read again when
// a new line comes.

import { describe, expect, it } from 'vitest';

import { LEAGUE_LINES, newestLine } from '../line-refresh';
import { itemOf, type ChatItem } from '../schemas';
import { eventWords } from '../words';
import { BOB, event } from './fixtures';

function read(raw: unknown): ChatItem {
  const item = itemOf(raw);
  if (item === null) throw new Error('not a line this version reads');
  return item;
}

function lineOf(raw: unknown): string | null {
  const item = read(raw);
  return item.kind === 'event' ? eventWords(item) : null;
}

describe('the league’s lines', () => {
  it('says a team joined, and the crown by its week’s Monday', () => {
    expect(lineOf(event('1', 1, 'league', { league: 'Office Cup', team: 'Lisbon Runners' }))).toBe(
      'Lisbon Runners joined the league Office Cup.',
    );
    expect(
      lineOf(event('2', 2, 'league_crown', { week: '2027-01-04', teams: ['Lisbon Runners'] })),
    ).toBe('Lisbon Runners took the league crown for the week of 4 January.');
    expect(lineOf(event('3', 3, 'league_crown', { week: '2027-01-04', teams: ['A', 'B'] }))).toBe(
      'A and B share the league crown for the week of 4 January.',
    );
  });

  it('drops a line with no team, or with more than a league holds', () => {
    const crown = (teams: readonly string[]) =>
      itemOf(event('1', 1, 'league_crown', { week: '2027-01-04', teams }));
    expect(crown([])).toBeNull();
    expect(crown(Array.from({ length: 9 }, (_, at) => `t${at}`))).toBeNull();
    expect(itemOf(event('1', 1, 'league', { league: 'Office Cup' }))).toBeNull();
  });
});

describe('the goal’s lines', () => {
  it('name the goal and that it is reached, and never an amount', () => {
    const set = lineOf(event('1', 1, 'goal_set', { title: 'Porto trip' }));
    const reached = lineOf(event('2', 2, 'goal_reached', { title: 'Porto trip', total: 512 }));
    expect(set).toBe('The group has a goal: Porto trip.');
    expect(reached).toBe('Porto trip: you’ve kept enough between you.');
    expect(`${set}${reached}`).not.toMatch(/\d/);
  });
});

describe('what a new line has read again', () => {
  it('is marked by the newest of its kind, and by no other line', () => {
    const joined = read(event('1', 1, 'league', { league: 'Cup', team: 'A' }));
    const crown = read(event('2', 2, 'league_crown', { week: '2027-01-04', teams: ['A'] }));
    const pint = read(event('3', 3, 'pint', { member: BOB }));
    expect(newestLine([pint], LEAGUE_LINES)).toBeNull();
    expect(newestLine([crown, joined, pint], LEAGUE_LINES)).toBe(crown.id);
    expect(newestLine([], LEAGUE_LINES)).toBeNull();
  });
});
