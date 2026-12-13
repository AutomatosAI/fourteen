// The person's own targets on Fourteen's server (docs/api.md, The season's days). scripts/
// check-routes.ts holds each under /v1/, absent from Automatos's manifest and present in the
// server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const targetsRoutes = Object.freeze({
  /** Body { sessionsAWeek, dry }: the person's targets in their group, from this week on. */
  save: { method: 'PUT', path: '/v1/me/targets' },
} as const satisfies Record<string, Route>);
