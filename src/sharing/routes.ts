// What the group sees, on Fourteen's server (docs/api.md, What the group sees).
// scripts/check-routes.ts holds each under /v1/, absent from Automatos's manifest and present in
// the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const sharingRoutes = Object.freeze({
  /** The person's three switches in their current group; 404 no_group in none. */
  sharing: { method: 'GET', path: '/v1/me/sharing' },
  /** Takes all three and answers the same shape. */
  save: { method: 'PUT', path: '/v1/me/sharing' },
} as const satisfies Record<string, Route>);
