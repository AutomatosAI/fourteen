// Me's tiles under the month (C-15): the dry streak, the season's dry days and its sessions, each
// the server's number as Today and the boards answer it, never counted from the month (R6). Each
// carries who sees it, from the contract's table and the person's switches (src/sharing/who-sees.ts):
// the streak is only theirs; the dry days are the group's while Dry days is on; the sessions while
// Check-ins is on. With Check-ins off the boards carry no sessions for the person (null), so the
// tile says "Not sharing". A person not doing dry days sees no streak and no dry days. "this
// month" for a season that is one calendar month, else "this season". The challenges done this
// season (PRD-002 US-206) once a season has begun, and only when the server sends the number. Pure.

import type { Boards } from '../boards/schemas';
import { CHALLENGE_COPY } from '../challenge/strings';
import type { Sharing } from '../sharing/schemas';
import { whoSees } from '../sharing/who-sees';
import type { Seen } from '../today/WhoSees';
import type { Today } from '../today/schemas';
import { seasonPeriod, streakWords } from '../today/words';
import { ME_COPY } from './strings';

export type Tile = Readonly<{ key: string; value: string; label: string; seen: Seen }>;

function dryTiles(today: Today | undefined, period: string, sharing: Sharing | undefined): Tile[] {
  if (today === undefined || !today.dry.doing) return [];
  return [
    {
      key: 'streak',
      value: streakWords(today.dry.streak),
      label: ME_COPY.streak,
      seen: whoSees('today.dry.streak', sharing),
    },
    {
      key: 'dryDays',
      value: String(today.dry.seasonDays),
      label: ME_COPY.dryDays(period),
      seen: whoSees('today.dry.seasonDays', sharing),
    },
  ];
}

function sessionTiles(boards: Boards | undefined, period: string, sharing: Sharing | undefined) {
  const you = boards?.people.find((person) => person.you);
  if (you === undefined) return [];
  const sessions = you.season.sessions;
  return [
    {
      key: 'sessions',
      value: sessions === null ? ME_COPY.notSharing : String(sessions),
      label: ME_COPY.sessions(period),
      seen: sessions === null ? 'you' : whoSees('days.session', sharing),
    } satisfies Tile,
  ];
}

/** The week's challenges done this season (PRD-002 US-206): only the person's (docs/api.md). */
function challengeTiles(today: Today | undefined, sharing: Sharing | undefined): Tile[] {
  if (today === undefined || today.season.state === 'before') return [];
  if (today.challengesDone === null) return [];
  return [
    {
      key: 'challenges',
      value: String(today.challengesDone),
      label: CHALLENGE_COPY.tile,
      seen: whoSees('today.challengesDone', sharing),
    },
  ];
}

export function meTiles(
  today: Today | undefined,
  boards: Boards | undefined,
  sharing?: Sharing,
): readonly Tile[] {
  const season = today?.season ?? boards?.season;
  if (season === undefined) return [];
  const period = seasonPeriod(season);
  return [
    ...dryTiles(today, period, sharing),
    ...sessionTiles(boards, period, sharing),
    ...challengeTiles(today, sharing),
  ];
}
