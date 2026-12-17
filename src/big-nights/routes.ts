// Big nights on Fourteen's server (PRD-004 US-403; docs/api.md, Big nights): the nights told, a
// night told to one group, and taken back. One kept to yourself has no route. scripts/check-routes.ts
// holds each under /v1/, absent from Automatos's manifest and present in the server's.

import type { Route } from '../api/routes';

export const bigNightRoutes = Object.freeze({
  /** The person's own told nights from today on, whichever of their groups; names no group. */
  told: { method: 'GET', path: '/v1/big-nights' },
  /** Body { kind }, for the group named: it gets a line. */
  tell: { method: 'PUT', path: '/v1/big-nights/{date}' },
  /** The night and its line taken back, whichever group was told. */
  takeBack: { method: 'DELETE', path: '/v1/big-nights/{date}' },
} as const satisfies Record<string, Route>);
