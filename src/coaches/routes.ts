// The coaches' route on Fourteen's server (docs/api.md, Coaches). scripts/check-routes.ts holds it
// under /v1/, absent from Automatos's manifest and present in the server's.

import type { Route } from '../api/routes';

export const coachRoutes = Object.freeze({
  /** A private turn with one coach: `{ text }`, answered with a stream. */
  turn: { method: 'POST', path: '/v1/coaches/{coach}/turns' },
} as const satisfies Record<string, Route>);
