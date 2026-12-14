// Reports, on Fourteen's server (docs/api.md, Report). scripts/check-routes.ts holds it under
// /v1/, absent from Automatos's manifest and present in the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const reportRoutes = Object.freeze({
  /** A report of an item in the group chat, or of a coach's private reply. */
  report: { method: 'POST', path: '/v1/reports' },
} as const satisfies Record<string, Route>);
