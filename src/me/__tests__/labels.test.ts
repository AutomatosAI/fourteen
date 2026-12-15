// Me's labels (US-117): each tile says who sees it by the person's switches; with Check-ins off the
// boards carry no sessions for the person, so the tile says "Not sharing" and is only theirs.

import { describe, expect, it } from 'vitest';

import { BoardsSchema } from '../../boards/schemas';
import { boardsBody } from '../../boards/__tests__/fixtures';
import { today } from '../../today/__tests__/fixtures';
import { ME_COPY } from '../strings';
import { meTiles } from '../tiles';

const sharing = (checkIns: boolean, dryDays: boolean) => ({
  checkIns,
  dryDays,
  tellOnCheckIn: true,
});

const seenOf = (tiles: ReturnType<typeof meTiles>) =>
  Object.fromEntries(tiles.map((tile) => [tile.key, tile.seen]));

describe('Me’s tiles, labelled by the switches', () => {
  const boards = BoardsSchema.parse(boardsBody());

  it('all shared: the streak is only yours, the dry days and sessions the group’s', () => {
    expect(seenOf(meTiles({ ...today(), challengesDone: 1 }, boards, sharing(true, true)))).toEqual(
      {
        streak: 'you',
        dryDays: 'group',
        sessions: 'group',
        challenges: 'you',
      },
    );
  });

  it('dry days off: the dry days are only yours', () => {
    expect(seenOf(meTiles(today(), boards, sharing(true, false))).dryDays).toBe('you');
  });

  it('check-ins off: the sessions the boards no longer carry say "Not sharing", only yours', () => {
    const body = boardsBody();
    const unshared = BoardsSchema.parse({
      ...body,
      people: body.people.map((person) =>
        person.you
          ? {
              ...person,
              onScoreBoard: false,
              week: { ...person.week, score: null, outOf: null, sessions: null },
              season: { ...person.season, score: null, sessions: null },
            }
          : person,
      ),
    });
    const tiles = meTiles(today(), unshared, sharing(false, true));
    const sessions = tiles.find((tile) => tile.key === 'sessions');
    expect(sessions).toMatchObject({ value: ME_COPY.notSharing, seen: 'you' });
  });

  it('before the switches are read, never claims a figure is private', () => {
    expect(seenOf(meTiles({ ...today(), challengesDone: 1 }, boards))).toEqual({
      streak: 'you',
      dryDays: 'group',
      sessions: 'group',
      challenges: 'you',
    });
  });
});
