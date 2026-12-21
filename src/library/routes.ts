// The moves library on Fourteen's server (PRD-006; docs/api.md, The moves library): a search, the
// muscles and kit to filter by, and one move. A move's picture is read as the checked list's are
// (src/moves/routes.ts, picture). The server reads its own copy of wger; the phone never calls it.
// scripts/check-routes.ts holds each under /v1/, absent from Automatos's manifest and present in the
// server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const libraryRoutes = Object.freeze({
  /** Body { search, muscle, kit, from }: a page of moves, and where the next one starts. */
  search: { method: 'POST', path: '/v1/moves/library/search' },
  /** The muscles and the kit there are to filter by. */
  filters: { method: 'GET', path: '/v1/moves/library/filters' },
  /** One move: its picture, steps, muscles and kit, each with its credit. */
  move: { method: 'GET', path: '/v1/moves/library/{id}' },
} as const satisfies Record<string, Route>);
