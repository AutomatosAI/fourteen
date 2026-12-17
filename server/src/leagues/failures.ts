// The league routes' own refusals (docs/api.md, "Leagues"), in the one envelope (http/failure.ts).
// Each message is plain and may be shown as sent; none repeats a code or names a group.

import { Failure, invalidRequest, noGroup, ownerOnly } from '../http/failure.js';
import { LeagueRefusal, type LeagueRefusalReason } from './refusal.js';

export const LEAGUE_MESSAGES = {
  inLeague: 'Your group is already in a league. Leave it first, or wait for it to end.',
  noLeague: "Your group isn't playing in a league now.",
  notFound: "That league code doesn't work. Check it with whoever sent it.",
  full: 'That league is full: it has 8 teams.',
  started: "That league's first week is over, so no more teams can join.",
  teamNotFound: "That team isn't in your league.",
} as const;

const FAILURES: Readonly<Record<LeagueRefusalReason, () => Failure>> = {
  no_group: noGroup,
  owner_only: ownerOnly,
  in_league: () => new Failure(409, 'in_league', LEAGUE_MESSAGES.inLeague),
  no_league: () => new Failure(409, 'no_league', LEAGUE_MESSAGES.noLeague),
  league_not_found: () => new Failure(404, 'league_not_found', LEAGUE_MESSAGES.notFound),
  league_full: () => new Failure(409, 'league_full', LEAGUE_MESSAGES.full),
  league_started: () => new Failure(409, 'league_started', LEAGUE_MESSAGES.started),
  team_not_found: () => new Failure(404, 'team_not_found', LEAGUE_MESSAGES.teamNotFound),
  own_team: invalidRequest,
};

/** A league change, its refusal answered with its own code; anything else is thrown on. */
export async function leagueChange<T>(change: Promise<T>): Promise<T> {
  try {
    return await change;
  } catch (error) {
    throw error instanceof LeagueRefusal ? FAILURES[error.reason]() : error;
  }
}
