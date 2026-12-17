// "Count me in Fourteen's totals" on Fourteen's server (docs/api.md PUT /v1/me/counting, PRD-004
// US-417). scripts/check-routes.ts holds it under /v1/, absent from Automatos's manifest and
// present in the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const countingRoutes = Object.freeze({
  /** Counted each week, or not: the person's, whatever their groups; 204. */
  save: { method: 'PUT', path: '/v1/me/counting' },
} as const satisfies Record<string, Route>);
