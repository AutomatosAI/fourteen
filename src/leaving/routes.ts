// Leaving a group and removing a member, on Fourteen's server (docs/api.md, Leaving a group).
// scripts/check-routes.ts holds each under /v1/, absent from Automatos's manifest and present in
// the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const leavingRoutes = Object.freeze({
  /** The caller leaves their group; 204. */
  leave: { method: 'POST', path: '/v1/groups/current/leave' },
  /** The owner removes a current member; 204. */
  remove: { method: 'DELETE', path: '/v1/groups/current/members/{memberId}' },
} as const satisfies Record<string, Route>);
