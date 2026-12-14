// The person's own days on Fourteen's server (docs/api.md GET /v1/me/days), for the month on Me.
// scripts/check-routes.ts holds each under /v1/, absent from Automatos's manifest and present in
// the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const meRoutes = Object.freeze({
  /** ?from=YYYY-MM-DD&to=YYYY-MM-DD: the person's days in the season between the two, both ends. */
  days: { method: 'GET', path: '/v1/me/days' },
} as const satisfies Record<string, Route>);
