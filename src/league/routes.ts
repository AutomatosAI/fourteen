// The league, on Fourteen's server (docs/api.md, Leagues). scripts/check-routes.ts holds each under
// /v1/, absent from Automatos's manifest and present in the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const leagueRoutes = Object.freeze({
  /** The league the group plays, or null; the same for every team but for `you` and `code`. */
  current: { method: 'GET', path: '/v1/leagues/current' },
  /** The owner begins one, with their group as its first team. */
  start: { method: 'POST', path: '/v1/leagues' },
  /** Another group's owner joins by the code they typed. */
  join: { method: 'POST', path: '/v1/leagues/join' },
  /** The owner takes their own group out. */
  leave: { method: 'POST', path: '/v1/leagues/current/leave' },
  /** The owner of the group that runs the league takes another team out. */
  takeOut: { method: 'DELETE', path: '/v1/leagues/current/teams/{teamId}' },
  /** "Count me in", for one group. */
  count: { method: 'PUT', path: '/v1/me/league-count' },
} as const satisfies Record<string, Route>);
