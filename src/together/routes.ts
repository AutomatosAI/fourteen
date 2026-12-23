// Training together on Fourteen's server (PRD-009 US-903; docs/api.md, "Train together"). Opening and
// reading the group's room are about one group, so they name it (src/group/scoped-client.ts); a room
// is named by its id after that. scripts/check-routes.ts holds each under /v1/, absent from
// Automatos's manifest and present in the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const togetherRoutes = Object.freeze({
  /** Opens a room and joins it: `{ workout: { type, id, session? } }`, never the workout itself. */
  open: { method: 'POST', path: '/v1/together' },
  /** The group's room now: the one the person is in, else one they may join, else null. */
  current: { method: 'GET', path: '/v1/together/current' },
  join: { method: 'POST', path: '/v1/together/{id}/join' },
  /** Everyone begins five seconds after it. */
  start: { method: 'POST', path: '/v1/together/{id}/start' },
  /** `{ state, step }`: the person's own, at most once a second. */
  progress: { method: 'POST', path: '/v1/together/{id}/progress' },
  leave: { method: 'POST', path: '/v1/together/{id}/leave' },
  /** Server-sent events: `changed` says only to read the room again. */
  live: { method: 'GET', path: '/v1/together/{id}/live' },
} as const satisfies Record<string, Route>);
