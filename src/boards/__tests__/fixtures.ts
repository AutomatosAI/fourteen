// The boards as the server answers them (docs/api.md GET /v1/boards), for the tests: week 3 of
// January 2027, the five the frames draw (C-12), Tom the caller.

import { BoardsSchema, type Boards } from '../schemas';

const person = (
  memberId: string,
  displayName: string,
  week: number,
  season: number,
  extra: Record<string, unknown> = {},
) => ({
  memberId,
  displayName,
  you: false,
  holdsCrown: false,
  heldCrownLastWeek: false,
  crowns: { won: 0, shared: 0 },
  mostImproved: null,
  onScoreBoard: true,
  week: { score: week, outOf: 14, sessions: 3, dryDays: 6 },
  season: { score: season, sessions: 9, dryDays: 15 },
  ...extra,
});

export function boardsBody(overrides: Record<string, unknown> = {}) {
  return {
    season: { state: 'running', startsOn: '2027-01-01', endsOn: '2027-01-31', weeksSoFar: 3 },
    week: { number: 3, startsOn: '2027-01-11', endsOn: '2027-01-17', final: false },
    people: [
      person('m-1', 'Tom', 11, 25, { you: true, crowns: { won: 0, shared: 1 } }),
      person('m-2', 'Bob', 13, 30, { holdsCrown: true, crowns: { won: 2, shared: 0 } }),
      person('m-3', 'Sean', 12, 29, { heldCrownLastWeek: true, crowns: { won: 1, shared: 0 } }),
      person('m-4', 'Declan', 9, 22),
      person('m-5', 'Mick', 8, 13, { mostImproved: { up: 5 } }),
    ],
    boards: {
      week: {
        score: [
          { memberId: 'm-2', value: 13, rank: 1 },
          { memberId: 'm-3', value: 12, rank: 2 },
          { memberId: 'm-1', value: 11, rank: 3 },
          { memberId: 'm-4', value: 9, rank: 4 },
          { memberId: 'm-5', value: 8, rank: 5 },
        ],
        sessions: [
          { memberId: 'm-1', value: 4, rank: 1 },
          { memberId: 'm-2', value: 4, rank: 1 },
          { memberId: 'm-3', value: 3, rank: 3 },
        ],
        dryDays: [{ memberId: 'm-2', value: 7, rank: 1 }],
      },
      season: {
        score: [
          { memberId: 'm-2', value: 30, rank: 1 },
          { memberId: 'm-3', value: 29, rank: 2 },
          { memberId: 'm-1', value: 25, rank: 3 },
          { memberId: 'm-4', value: 22, rank: 4 },
          { memberId: 'm-5', value: 13, rank: 5 },
        ],
        sessions: [],
        dryDays: [],
      },
    },
    crowns: [
      { week: 1, holders: ['m-2'], score: 12 },
      { week: 2, holders: ['m-2', 'm-1'], score: 13 },
    ],
    end: null,
    ...overrides,
  };
}

export function boards(overrides: Record<string, unknown> = {}): Boards {
  return BoardsSchema.parse(boardsBody(overrides));
}

export const END = Object.freeze({
  lastPlace: ['m-5'],
  forfeit: 'Last place cooks dinner on 1 February.',
  sessions: { done: 68, target: 65, met: true },
  dryDays: { done: 141, target: 155, met: false },
});
