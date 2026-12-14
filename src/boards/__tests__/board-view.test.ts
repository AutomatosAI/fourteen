// What a board shows (C-12; US-110): the server's order and ranks (equal values share one), the
// crown in words, most improved on the Week board, the line over the board, and the person's own
// row pinned on a long board while it is off screen.

import { describe, expect, it } from 'vitest';

import { readBoards } from '../api';
import {
  boardLine,
  boardNote,
  crownBadge,
  crownWords,
  PIN_AFTER,
  pinnedRow,
  rowLabel,
  rowsOf,
} from '../board-view';
import { BoardsSchema } from '../schemas';
import { BOARDS_COPY } from '../strings';
import { fakeServer } from '../../onboarding/__tests__/fake-server';
import { boards, boardsBody } from './fixtures';

describe('a board’s rows', () => {
  it('keep the server’s order and ranks, ties shared as it ranks them (1, 1, 3)', () => {
    const rows = rowsOf(boards(), 'week', 'sessions');
    expect(rows.map((row) => [row.rank, row.name, row.value])).toEqual([
      [1, 'Tom', 4],
      [1, 'Bob', 4],
      [3, 'Sean', 3],
    ]);
  });

  it('carry the crown, "You", and most improved only on the Week board', () => {
    const week = rowsOf(boards(), 'week', 'score');
    expect(week.find((row) => row.name === 'Bob')).toMatchObject({ crown: 'holds', crowns: null });
    expect(week.find((row) => row.name === 'Sean')?.crown).toBe('heldLast');
    expect(week.find((row) => row.name === 'Mick')?.improved).toBe('Up 5');
    expect(week.find((row) => row.name === 'Tom')?.you).toBe(true);
    const season = rowsOf(boards(), 'season', 'score');
    expect(season.find((row) => row.name === 'Mick')?.improved).toBeNull();
    expect(season.find((row) => row.name === 'Bob')).toMatchObject({
      crown: 'holds',
      crowns: '2 crowns',
    });
    expect(season.find((row) => row.name === 'Sean')?.crown).toBeNull();
  });

  it('leave out an entry that names nobody listed', () => {
    const body = boardsBody();
    const odd = {
      ...body,
      boards: {
        ...body.boards,
        week: { ...body.boards.week, dryDays: [{ memberId: 'm-9', value: 7, rank: 1 }] },
      },
    };
    expect(rowsOf(BoardsSchema.parse(odd), 'week', 'dryDays')).toEqual([]);
  });

  it('say the crown with words, always: holds, kept, held it last week', () => {
    const [bob] = boards().people.filter((person) => person.displayName === 'Bob');
    expect(crownBadge({ ...bob!, heldCrownLastWeek: true }, 'week')).toBe('kept');
    expect(crownBadge({ ...bob!, heldCrownLastWeek: true }, 'season')).toBe('holds');
    const row = rowsOf(boards(), 'week', 'score')[0]!;
    expect(rowLabel(row)).toBe('Rank 1, Bob, Holds the crown, 13');
  });

  it('read a row’s notes in full', () => {
    const mick = rowsOf(boards(), 'week', 'score').find((row) => row.name === 'Mick')!;
    expect(rowLabel(mick)).toBe('Rank 5, Mick, Most improved, Up 5, 8');
    const tom = rowsOf(boards(), 'season', 'score').find((row) => row.you)!;
    expect(rowLabel(tom)).toBe('Rank 3, Tom, You, 1 crown, shared, 25');
  });
});

describe('a person’s crowns, never added together', () => {
  it('words won and shared crowns apart', () => {
    expect(crownWords({ won: 0, shared: 0 })).toBeNull();
    expect(crownWords({ won: 1, shared: 0 })).toBe('1 crown');
    expect(crownWords({ won: 3, shared: 0 })).toBe('3 crowns');
    expect(crownWords({ won: 0, shared: 1 })).toBe('1 crown, shared');
    expect(crownWords({ won: 2, shared: 1 })).toBe('2 crowns, 1 shared');
  });
});

describe('the line over a board, and its note', () => {
  it('says the week and out of what, when everyone shares one', () => {
    expect(boardLine(boards(), 'week', 'score')).toBe('Week 3 · out of 14');
    expect(boardLine(boards(), 'week', 'sessions')).toBe('Week 3 · sessions');
    expect(boardLine(boards(), 'season', 'score')).toBe('January so far · 3 weeks');
  });

  it('names no out of number when people’s weeks differ (one joined midweek)', () => {
    const body = boardsBody();
    const joined = {
      ...body,
      people: body.people.map((each, index) =>
        index === 0 ? { ...each, week: { ...each.week, outOf: 8 } } : each,
      ),
    };
    expect(boardLine(BoardsSchema.parse(joined), 'week', 'score')).toBe('Week 3 · score');
  });

  it('says "the season" for a season that is not one month', () => {
    const body = boardsBody({
      season: { state: 'running', startsOn: '2027-01-04', endsOn: '2027-02-14', weeksSoFar: 1 },
    });
    expect(boardLine(BoardsSchema.parse(body), 'season', 'score')).toBe(
      'The season so far · 1 week',
    );
  });

  it('says when the person is not on the board, or the board is empty, or not started', () => {
    const all = boards();
    expect(boardNote(all, rowsOf(all, 'week', 'score'), 'score')).toBeNull();
    expect(boardNote(all, rowsOf(all, 'week', 'dryDays'), 'dryDays')).toBe(BOARDS_COPY.notDoingDry);
    expect(boardNote(all, rowsOf(all, 'season', 'sessions'), 'sessions')).toBe(BOARDS_COPY.empty);
    const before = boards({
      season: { state: 'before', startsOn: '2027-01-01', endsOn: '2027-01-31', weeksSoFar: 0 },
      week: null,
    });
    expect(boardNote(before, [], 'score')).toBe('The boards start on Friday 1 January.');
  });
});

describe('the pinned row', () => {
  const twenty = () => {
    const body = boardsBody();
    const people = Array.from({ length: 20 }, (_, index) => ({
      ...body.people[1],
      memberId: `p-${index}`,
      displayName: `Person ${index}`,
      holdsCrown: false,
      you: index === 2,
    }));
    const score = people.map((each, index) => ({
      memberId: each.memberId,
      value: 20 - index,
      rank: index + 1,
    }));
    return BoardsSchema.parse({
      ...body,
      people,
      boards: { ...body.boards, week: { ...body.boards.week, score } },
    });
  };

  it('pins the person’s own row at the foot of a long board while it is off screen', () => {
    const rows = rowsOf(twenty(), 'week', 'score');
    expect(rows.length).toBeGreaterThan(PIN_AFTER);
    expect(pinnedRow(rows, new Set(['p-8', 'p-9']))?.memberId).toBe('p-2');
    expect(pinnedRow(rows, new Set(['p-1', 'p-2']))).toBeNull();
  });

  it('never pins on a board of five (the frames: no pinned row with five people)', () => {
    expect(pinnedRow(rowsOf(boards(), 'week', 'score'), new Set())).toBeNull();
  });
});

describe('GET /v1/boards', () => {
  it('reads every board in one answer', async () => {
    const server = fakeServer({ 'GET /v1/boards': { status: 200, body: boardsBody() } });
    const read = await readBoards(server.client);
    expect(read.boards.week.score).toHaveLength(5);
    expect(server.calls()).toEqual(['GET /v1/boards']);
  });

  it('refuses a shape the contract does not name', () => {
    const body = boardsBody();
    const odd = [
      { ...body, season: { ...body.season, state: 'over' } },
      { ...body, crowns: [{ week: 1, holders: [], score: 3 }] },
      { ...body, people: [{ ...body.people[0], crowns: { won: -1, shared: 0 } }] },
      { ...body, boards: { ...body.boards, week: { score: [] } } },
      { ...body, end: { lastPlace: ['m-5'], forfeit: null } },
    ];
    for (const each of odd) expect(BoardsSchema.safeParse(each).success).toBe(false);
  });
});
