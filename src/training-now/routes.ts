// Training now on Fourteen's server (PRD-004 US-413; docs/api.md, Training now).
// scripts/check-routes.ts holds it under /v1/, absent from Automatos's manifest and present in the
// server's.

import type { Route } from '../api/routes';

export const trainingNowRoutes = Object.freeze({
  /** The person has started the player: no body and no group. 204 whoever is told. */
  tell: { method: 'POST', path: '/v1/training-now' },
} as const satisfies Record<string, Route>);
