// Who's training on Fourteen's server (PRD-002 US-207; docs/api.md): a plan for today or tomorrow
// on the group's clock, and taking it back. scripts/check-routes.ts holds each under /v1/, absent
// from Automatos's manifest and present in the server's.

import type { Route } from '../api/routes';

export const planRoutes = Object.freeze({
  /** Body { part, type }: the person is in for that day. */
  set: { method: 'PUT', path: '/v1/plans/{date}' },
  /** The person changed their mind: nobody is told. */
  remove: { method: 'DELETE', path: '/v1/plans/{date}' },
} as const satisfies Record<string, Route>);
