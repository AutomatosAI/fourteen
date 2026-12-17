// Steps and distance shared with the group, on Fourteen's server (docs/api.md, Steps and distance
// shared). scripts/check-routes.ts holds each under /v1/, absent from Automatos's manifest and
// present in the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const activityShareRoutes = Object.freeze({
  /** `{ "week", "total" }` (and `"start": true` on the person's own tap): a week's total, nothing finer. */
  share: { method: 'PUT', path: '/v1/me/activity-share/{kind}' },
  /** Stops sharing that kind: the server's totals go at once (204, also when nothing was shared). */
  stop: { method: 'DELETE', path: '/v1/me/activity-share/{kind}' },
} as const satisfies Record<string, Route>);
