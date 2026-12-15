// Me (C-15): the month's call and its schema, the month's cells and the words each date is heard
// as, and the tiles, each the server's number, never counted here.

import { describe, expect, it } from 'vitest';

import { boards } from '../../boards/__tests__/fixtures';
import { fakeServer } from '../../onboarding/__tests__/fake-server';
import { today } from '../../today/__tests__/fixtures';
import { MyDaysSchema, readMyDays, type MyDay } from '../api';
import { monthCells, monthOf } from '../month';
import { meTiles } from '../tiles';

const DAYS: readonly MyDay[] = [
  { date: '2027-01-01', dry: 'dry', session: { type: 'run', minutes: 40, source: 'manual' } },
  { date: '2027-01-02', dry: 'drink', session: null },
  { date: '2027-01-17', dry: 'open', session: null },
];

describe('GET /v1/me/days', () => {
  it('asks for the month by from and to, and reads the days', async () => {
    const server = fakeServer({ 'GET /v1/me/days': { status: 200, body: { days: DAYS } } });
    const days = await readMyDays(server.client, monthOf('2027-01-17'));
    expect(days).toEqual(DAYS);
    expect(server.calls()).toEqual(['GET /v1/me/days']);
  });

  it('refuses a day, a source or a list the contract does not name', () => {
    const odd = [
      { days: [{ ...DAYS[0], dry: 'skipped' }] },
      { days: [{ ...DAYS[0], session: { type: 'dance', minutes: 40, source: 'manual' } }] },
      { days: [{ ...DAYS[0], session: { type: 'run', minutes: 40, source: 'watch' } }] },
      { days: [{ ...DAYS[0], date: '1/1/2027' }] },
      { days: Array.from({ length: 93 }, () => DAYS[1]) },
      {},
    ];
    for (const body of odd) expect(MyDaysSchema.safeParse(body).success).toBe(false);
  });
});

describe('the month', () => {
  it('asks for the whole calendar month the server’s today is in', () => {
    expect(monthOf('2027-01-17')).toEqual({ from: '2027-01-01', to: '2027-01-31' });
    expect(monthOf('2028-02-03')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('starts on a Monday: blanks up to the first, then each date', () => {
    const cells = monthCells('2027-01-17', DAYS);
    // 1 January 2027 is a Friday: four blanks.
    expect(cells.slice(0, 4).every((cell) => cell.kind === 'blank')).toBe(true);
    expect(cells).toHaveLength(4 + 31);
    expect(cells[4]).toMatchObject({ kind: 'day', day: 1, dry: true, session: true });
  });

  it('says each date as it was, and today', () => {
    const labels = monthCells('2027-01-17', DAYS).flatMap((cell) =>
      cell.kind === 'day' ? [cell.label] : [],
    );
    expect(labels[0]).toBe('1 January: dry, session');
    expect(labels[1]).toBe('2 January: had a drink');
    expect(labels[2]).toBe('3 January');
    expect(labels[16]).toBe('17 January: today');
  });
});

describe('the tiles', () => {
  it('draws the server’s streak, dry days and sessions', () => {
    const tiles = meTiles({ ...today(), challengesDone: 0 }, boards());
    expect(tiles.map((tile) => [tile.key, tile.label, tile.seen])).toEqual([
      ['streak', 'Dry streak', 'you'],
      ['dryDays', 'Dry days this month', 'group'],
      ['sessions', 'Sessions this month', 'group'],
      ['challenges', 'Challenges done', 'you'],
    ]);
    expect(tiles[2]?.value).toBe('9');
    expect(tiles[3]?.value).toBe('0');
  });

  it('shows a person not doing dry days no streak and no dry days', () => {
    const tiles = meTiles({ ...today({ dry: { doing: false } }), challengesDone: 2 }, boards());
    expect(tiles.map((tile) => tile.key)).toEqual(['sessions', 'challenges']);
  });

  it('hides "Challenges done" when the server does not send it (review)', () => {
    const tiles = meTiles(today(), boards());
    expect(today().challengesDone).toBeNull();
    expect(tiles.map((tile) => tile.key)).not.toContain('challenges');
  });

  it('draws nothing until there is a season', () => {
    expect(meTiles(undefined, undefined)).toEqual([]);
  });
});
