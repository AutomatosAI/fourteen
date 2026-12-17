// Chef's dinners on Fourteen's server (PRD-004 US-404; docs/api.md, Chef's dinners): the draft, and
// the week's dinners kept, read and deleted. They are the person's own, no group's, so no call here
// names one. scripts/check-routes.ts holds each under /v1/, absent from Automatos's manifest and
// present in the server's.

import type { Route } from '../api/routes';

export const dinnerRoutes = Object.freeze({
  /** Chef writes a week's dinners: `{ week, nights, serves, minutes, have, avoid, leftovers }`. */
  draft: { method: 'POST', path: '/v1/dinners/drafts' },
  /** The dinners kept for a week, named by its Monday; 404 not_found with none. */
  read: { method: 'GET', path: '/v1/dinners/{week}' },
  /** Keeps them in place of any there: `{ content, by }`. */
  keep: { method: 'PUT', path: '/v1/dinners/{week}' },
  /** Deletes them. */
  remove: { method: 'DELETE', path: '/v1/dinners/{week}' },
} as const satisfies Record<string, Route>);
