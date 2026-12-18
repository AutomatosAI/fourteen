// A recipe's figure on Fourteen's server (PRD-005 US-506; docs/api.md, A recipe's figure): numbers
// only go, never the recipe's words. scripts/check-routes.ts holds it under /v1/, absent from
// Automatos's manifest and present in the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const figureRoutes = Object.freeze({
  /** Body { serves, foods: [{ id, grams }] }: the calories and protein a portion, or null. */
  figure: { method: 'POST', path: '/v1/recipe-figures' },
} as const satisfies Record<string, Route>);
