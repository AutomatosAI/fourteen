// Me's tiles under the month (C-15): the dry streak (only you), the season's dry days and its
// sessions (the group sees them), each the server's number as Today and the boards answer it,
// never counted from the month (R6). A person not doing dry days sees no streak and no dry days.
// "this month" for a season that is one calendar month, else "this season". Pure.

import type { Boards } from '../boards/schemas';
import type { Seen } from '../today/WhoSees';
import type { Today } from '../today/schemas';
import { seasonPeriod, streakWords } from '../today/words';
import { ME_COPY } from './strings';

export type Tile = Readonly<{ key: string; value: string; label: string; seen: Seen }>;

export function meTiles(today: Today | undefined, boards: Boards | undefined): readonly Tile[] {
  const season = today?.season ?? boards?.season;
  if (season === undefined) return [];
  const period = seasonPeriod(season);
  const dry: Tile[] =
    today !== undefined && today.dry.doing
      ? [
          {
            key: 'streak',
            value: streakWords(today.dry.streak),
            label: ME_COPY.streak,
            seen: 'you',
          },
          {
            key: 'dryDays',
            value: String(today.dry.seasonDays),
            label: ME_COPY.dryDays(period),
            seen: 'group',
          },
        ]
      : [];
  const you = boards?.people.find((person) => person.you);
  const sessions: Tile[] =
    you === undefined
      ? []
      : [
          {
            key: 'sessions',
            value: String(you.season.sessions),
            label: ME_COPY.sessions(period),
            seen: 'group',
          },
        ];
  return [...dry, ...sessions];
}
