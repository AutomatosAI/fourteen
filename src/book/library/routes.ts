// The recipes and workouts library on Fourteen's server (PRD-007; docs/api.md, "The recipes and
// workouts library"): the list, and one item whole. scripts/check-routes.ts holds each under /v1/,
// absent from Automatos's manifest and present in the server's (server/route-manifest.json).

import type { Route } from '../../api/routes';

export const bookLibraryRoutes = Object.freeze({
  /** Every recipe and workout in it, a row each: its title, how long, what for, a recipe's figure. */
  list: { method: 'GET', path: '/v1/book/library' },
  /** One of them whole: its content, who wrote it and a workout's kind of check-in. */
  item: { method: 'GET', path: '/v1/book/library/{id}' },
  /** A recipe's picture by its id, large or small: a JPEG, kept for good under that id. */
  picture: { method: 'GET', path: '/v1/book/library/pictures/{id}' },
} as const satisfies Record<string, Route>);
