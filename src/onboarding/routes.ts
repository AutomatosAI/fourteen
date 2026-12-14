// The person's own routes on Fourteen's server (docs/api.md, People and consent): agreeing to the
// consent wording and setting the name the group sees. GET /v1/me is src/api/routes.ts's.
// scripts/check-routes.ts holds each under /v1/, absent from Automatos's manifest and present in
// the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const onboardingRoutes = Object.freeze({
  /** Body { version }: records the person's yes to that wording, on the server then Automatos. */
  consent: { method: 'POST', path: '/v1/consent' },
  /** Body { displayName }: what the group calls the person. */
  name: { method: 'PUT', path: '/v1/me/name' },
} as const satisfies Record<string, Route>);
