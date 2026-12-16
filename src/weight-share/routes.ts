// Share as percent, on Fourteen's server (docs/api.md, Share as percent; US-303).
// scripts/check-routes.ts holds each under /v1/, absent from Automatos's manifest and present in
// the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const weightShareRoutes = Object.freeze({
  /** `{ "percent" }`, the one request that carries anything about weight: never kilos. */
  share: { method: 'PUT', path: '/v1/me/weight-share' },
  /** Stops sharing: the server's figures go at once (204, also when nothing was shared). */
  stop: { method: 'DELETE', path: '/v1/me/weight-share' },
} as const satisfies Record<string, Route>);
