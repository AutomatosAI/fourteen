// What Auto knows, on Fourteen's server (docs/api.md, What Auto knows). scripts/check-routes.ts
// holds each under /v1/, absent from Automatos's manifest and present in the server's.

import type { Route } from '../api/routes';

export const memoryRoutes = Object.freeze({
  /** The person's memories, newest first, at most 200. */
  list: { method: 'GET', path: '/v1/memories' },
  /** Forgets one; 204, also when it was already gone. */
  forget: { method: 'DELETE', path: '/v1/memories/{id}' },
  /** Forgets every one; 502 when some are left (the same call finishes them). */
  forgetAll: { method: 'DELETE', path: '/v1/memories' },
} as const satisfies Record<string, Route>);
