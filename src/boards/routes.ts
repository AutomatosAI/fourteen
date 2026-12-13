// The boards on Fourteen's server (docs/api.md, The week score, the boards and the crown).
// scripts/check-routes.ts holds each under /v1/, absent from Automatos's manifest and present in
// the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const boardsRoutes = Object.freeze({
  /** Every board in one answer: the week and the season, by score, sessions and dry days. */
  boards: { method: 'GET', path: '/v1/boards' },
} as const satisfies Record<string, Route>);
