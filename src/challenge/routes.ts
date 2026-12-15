// The week's challenge on Fourteen's server (PRD-002 US-206; docs/api.md): Today carries it, and
// the owner may swap it. scripts/check-routes.ts holds it under /v1/, absent from Automatos's
// manifest and present in the server's.

import type { Route } from '../api/routes';

export const challengeRoutes = Object.freeze({
  /** The owner swaps this week's challenge for the next on the list: answers Today. */
  swap: { method: 'POST', path: '/v1/groups/current/challenge/swap' },
} as const satisfies Record<string, Route>);
