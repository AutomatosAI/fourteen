// The weight board (US-303): drawn only while someone shares (`weight` not null), only those
// people, in the server's order and ranks, with the figure that counts; no crown, no most improved,
// nobody listed as "Not sharing"; an older server's answer, with no `weight`, reads as none.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { rowLabel } from '../board-view';
import { BoardsSchema } from '../schemas';
import { shownChoices, shownOf, shownRows, weightRowsOf } from '../weight-board';
import { boardsBody } from './fixtures';

const WEIGHT = {
  people: [
    { memberId: 'm-2', displayName: 'Bob', counts: -2.4, rank: 1 },
    { memberId: 'm-1', counts: -1.6, rank: 2 },
  ],
};

describe('the weight board', () => {
  it('is not there while nobody shares, nor from an older server', () => {
    const none = BoardsSchema.parse(boardsBody({ weight: null }));
    const older = BoardsSchema.parse(boardsBody());
    for (const boards of [none, older]) {
      expect(shownChoices(boards).map((each) => each.value)).toEqual([
        'score',
        'sessions',
        'dryDays',
      ]);
      expect(weightRowsOf(boards)).toEqual([]);
      expect(shownOf(boards, 'weight')).toBe('score');
    }
  });

  it('joins the boards while someone shares, with only them, in the server’s order', () => {
    const boards = BoardsSchema.parse(boardsBody({ weight: WEIGHT }));
    expect(shownChoices(boards).at(-1)).toEqual({ value: 'weight', label: 'Weight' });
    const rows = shownRows(boards, 'week', 'weight');
    expect(rows.map((row) => [row.name, row.rank, row.shown, row.you])).toEqual([
      ['Bob', 1, '−2.4%', false],
      ['Tom', 2, '−1.6%', true],
    ]);
    expect(rows.every((row) => row.crown === null && row.improved === null)).toBe(true);
    expect(rowLabel(rows[0]!)).toBe('Rank 1, Bob, −2.4%');
  });

  it('refuses a figure past what the server sends, and reads a broken board as none', () => {
    const wild = { people: [{ memberId: 'm-2', counts: -80, rank: 1 }] };
    expect(BoardsSchema.parse(boardsBody({ weight: wild })).weight).toBeNull();
  });

  it('the screen lists nobody as Not sharing on it (nor on Steps or Distance), and hides Week and Season for them', () => {
    const screen = readFileSync(path.resolve(__dirname, '../BoardsScreen.tsx'), 'utf8');
    expect(screen).toContain(
      'const unshared = isShareBoard(choice.measure)\n    ? []\n    : notSharingRows(',
    );
    expect(screen).toContain('{isShareBoard(choice.measure) ? null : (');
  });
});
