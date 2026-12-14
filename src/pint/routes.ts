// The pint button's routes on Fourteen's server (docs/api.md, The pint button).
// scripts/check-routes.ts holds each under /v1/, absent from Automatos's manifest and present in
// the server's.

import type { Route } from '../api/routes';

export const pintRoutes = Object.freeze({
  /** A press: `{ tell: "auto" | "group" }`, answered with Auto's stream. */
  press: { method: 'POST', path: '/v1/pint' },
  /** The next morning's follow-up answered or dismissed. */
  followUp: { method: 'DELETE', path: '/v1/pint/follow-up' },
} as const satisfies Record<string, Route>);
