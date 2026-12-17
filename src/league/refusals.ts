// The words for a refusal from the league routes (docs/api.md, Leagues): each code the server names
// has words of its own; a limit says roughly when to try again; anything else is the error
// taxonomy's (src/api/errors.ts). The server's message is never shown. Pure.

import { isApiError, userMessage } from '../api/errors';
import { LEAGUE_REFUSALS } from './strings';

const WORDS: Readonly<Record<string, string>> = Object.freeze({
  in_league: LEAGUE_REFUSALS.inLeague,
  league_not_found: LEAGUE_REFUSALS.notFound,
  league_full: LEAGUE_REFUSALS.full,
  league_started: LEAGUE_REFUSALS.started,
  owner_only: LEAGUE_REFUSALS.ownerOnly,
  team_not_found: LEAGUE_REFUSALS.teamGone,
  no_league: LEAGUE_REFUSALS.noLeague,
  no_group: LEAGUE_REFUSALS.noGroup,
});

/** The server's code on an ApiError, if it sent one. */
export function leagueCode(error: unknown): string | undefined {
  return isApiError(error) ? error.code : undefined;
}

export function leagueRefusal(error: unknown, now?: number): string {
  if (isApiError(error) && error.kind === 'limit') {
    return error.retryAt === null && error.retryAfterSeconds === undefined
      ? LEAGUE_REFUSALS.limit
      : userMessage(error, now);
  }
  const code = leagueCode(error);
  return (code !== undefined && WORDS[code]) || userMessage(error, now);
}

/** Taking a team out: 403 owner_only is about who runs the league, not who owns this group. */
export function takeOutRefusal(error: unknown, now?: number): string {
  return leagueCode(error) === 'owner_only' ? LEAGUE_REFUSALS.notYours : leagueRefusal(error, now);
}

/** A change refused because the league has moved on from what the phone shows: it is read again. */
const MOVED_ON: ReadonlySet<string> = new Set([
  'in_league',
  'no_league',
  'team_not_found',
  'owner_only',
]);

export function leagueMovedOn(error: unknown): boolean {
  return MOVED_ON.has(leagueCode(error) ?? '');
}

/** A server before leagues: no such route (its 404 is never the group's own `no_group`). */
export function leaguesMissing(error: unknown): boolean {
  return isApiError(error) && error.kind === 'not_found' && error.code !== 'no_group';
}
