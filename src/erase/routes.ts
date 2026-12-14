// Delete all my data, on Fourteen's server (docs/api.md, Delete all my data).
// scripts/check-routes.ts holds it under /v1/, absent from Automatos's manifest and present in the
// server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const eraseRoutes = Object.freeze({
  /** Deletes everything of the person; 204 when it is all gone. The same call carries on. */
  deleteAll: { method: 'DELETE', path: '/v1/me' },
} as const satisfies Record<string, Route>);
