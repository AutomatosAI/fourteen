// The group's goal's routes (docs/api.md, The group's goal; PRD-004 US-410), checked against
// server/route-manifest.json (npm run check:routes). Every one is about one group. The goal itself
// is read with the group (GET /v1/groups/current).

import type { Route } from '../api/routes';

export const goalRoutes = Object.freeze({
  /** The owner names the season's goal, or changes it: every field is sent. */
  save: { method: 'PUT', path: '/v1/groups/current/goal' },
  /** The owner takes it away, with every figure in it. */
  remove: { method: 'DELETE', path: '/v1/groups/current/goal' },
  /** The one figure the person adds, worked out on the phone. */
  share: { method: 'PUT', path: '/v1/me/goal-share' },
  /** The person's figure goes, in this call. */
  stop: { method: 'DELETE', path: '/v1/me/goal-share' },
} as const satisfies Record<string, Route>);
