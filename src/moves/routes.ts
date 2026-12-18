// Pictures of the moves on Fourteen's server (PRD-004 US-414; docs/api.md, Pictures of the moves):
// the lookup by name and a picture's bytes. The server keeps the copy; the phone never calls the
// site they come from. scripts/check-routes.ts holds each under /v1/, absent from Automatos's
// manifest and present in the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const moveRoutes = Object.freeze({
  /** Body { names }: the moves that have a picture or steps, each with its credit. */
  lookup: { method: 'POST', path: '/v1/moves/lookup' },
  /** A move's picture: a JPEG or a PNG. */
  picture: { method: 'GET', path: '/v1/moves/pictures/{id}' },
} as const satisfies Record<string, Route>);
