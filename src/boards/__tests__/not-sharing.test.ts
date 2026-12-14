// The boards with people who do not share (US-117; docs/api.md, What the group sees): the schema
// takes null figures and onScoreBoard; a person off the score board sits under the ranked rows with
// "Not sharing" on each board whose figure they do not share, and is ranked on one they do; the
// person's own note says why they are off a board.

import { describe, expect, it } from 'vitest';

import { boardNote, notSharingLabel, notSharingRows, rowsOf } from '../board-view';
import { BoardsSchema } from '../schemas';
import { BOARDS_COPY } from '../strings';
import { boards, boardsBody } from './fixtures';

type Body = ReturnType<typeof boardsBody>;

/** Declan (m-4) has Check-ins off: no score, no sessions; his dry days are still on the boards. */
function declanOffCheckIns(body: Body): Body {
  const people = body.people.map((person) =>
    person.memberId === 'm-4'
      ? {
          ...person,
          onScoreBoard: false,
          week: { score: null, outOf: null, sessions: null, dryDays: 6 },
          season: { score: null, sessions: null, dryDays: 15 },
        }
      : person,
  );
  const off = (entries: readonly { memberId: string }[]) =>
    entries.filter((entry) => entry.memberId !== 'm-4');
  return {
    ...body,
    people,
    boards: {
      week: {
        ...body.boards.week,
        score: off(body.boards.week.score),
        dryDays: [...body.boards.week.dryDays, { memberId: 'm-4', value: 6, rank: 2 }],
      },
      season: { ...body.boards.season, score: off(body.boards.season.score) },
    },
  } as Body;
}

/** Tom, the caller (m-1), has Dry days off. */
function tomOffDryDays(body: Body): Body {
  const people = body.people.map((person) =>
    person.you
      ? {
          ...person,
          onScoreBoard: false,
          week: { ...person.week, score: null, outOf: null, dryDays: null },
          season: { ...person.season, score: null, dryDays: null },
        }
      : person,
  );
  const off = (entries: readonly { memberId: string }[]) =>
    entries.filter((entry) => entry.memberId !== 'm-1');
  return {
    ...body,
    people,
    boards: {
      ...body.boards,
      week: { ...body.boards.week, score: off(body.boards.week.score) },
      season: { ...body.boards.season, score: off(body.boards.season.score) },
    },
  } as Body;
}

describe('the boards schema', () => {
  it('takes a figure that is not shared as null, and onScoreBoard', () => {
    const parsed = BoardsSchema.parse(declanOffCheckIns(boardsBody()));
    const declan = parsed.people.find((person) => person.memberId === 'm-4');
    expect(declan?.onScoreBoard).toBe(false);
    expect(declan?.week.score).toBeNull();
    expect(declan?.season.dryDays).toBe(15);
  });

  it('still refuses a figure that is neither a count nor null', () => {
    const body = boardsBody();
    const broken = {
      ...body,
      people: body.people.map((person) => ({ ...person, week: { ...person.week, score: -1 } })),
    };
    expect(BoardsSchema.safeParse(broken).success).toBe(false);
  });
});

describe('people who do not share', () => {
  const parsed = BoardsSchema.parse(declanOffCheckIns(boardsBody()));

  it('sit under the score and sessions boards with "Not sharing", ranked on none of them', () => {
    for (const period of ['week', 'season'] as const) {
      for (const measure of ['score', 'sessions'] as const) {
        expect(rowsOf(parsed, period, measure).map((row) => row.memberId)).not.toContain('m-4');
        expect(notSharingRows(parsed, period, measure)).toEqual([
          { memberId: 'm-4', name: 'Declan', you: false },
        ]);
      }
    }
  });

  it('are ranked on a board whose figure they do share', () => {
    expect(rowsOf(parsed, 'week', 'dryDays').map((row) => row.memberId)).toContain('m-4');
    expect(notSharingRows(parsed, 'week', 'dryDays')).toEqual([]);
  });

  it('a person on the score board is never listed as not sharing', () => {
    expect(notSharingRows(boards(), 'week', 'score')).toEqual([]);
    expect(notSharingRows(boards(), 'season', 'sessions')).toEqual([]);
  });

  it('is heard as their name and "Not sharing"', () => {
    expect(notSharingLabel({ memberId: 'm-4', name: 'Declan', you: false })).toBe(
      'Declan, Not sharing',
    );
    expect(notSharingLabel({ memberId: 'm-1', name: 'Tom', you: true })).toBe(
      'Tom, You, Not sharing',
    );
  });
});

describe('the person’s own note', () => {
  const parsed = BoardsSchema.parse(tomOffDryDays(boardsBody()));

  it('says they are not sharing it, on a board they are off for that reason', () => {
    expect(boardNote(parsed, rowsOf(parsed, 'week', 'score'), 'score')).toBe(
      BOARDS_COPY.youNotSharing,
    );
    expect(boardNote(parsed, rowsOf(parsed, 'week', 'dryDays'), 'dryDays')).toBe(
      BOARDS_COPY.youNotSharing,
    );
    expect(notSharingRows(parsed, 'week', 'score')).toEqual([
      { memberId: 'm-1', name: 'Tom', you: true },
    ]);
  });

  it('says nothing on a board they are ranked on', () => {
    expect(boardNote(parsed, rowsOf(parsed, 'week', 'sessions'), 'sessions')).toBeNull();
  });
});
