// The group's routes on Fourteen's server (docs/api.md, Groups and Invites). A person may be in up
// to five groups: "current" is the one the call names with `?group=` (src/group/scoped-client.ts),
// or their only one. scripts/check-routes.ts holds each under /v1/, absent
// from Automatos's manifest and present in the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const groupRoutes = Object.freeze({
  /** Starts a group; the caller becomes its owner. */
  create: { method: 'POST', path: '/v1/groups' },
  /** The person's group; 404 no_group when they are in none. */
  current: { method: 'GET', path: '/v1/groups/current' },
  /** The owner changes the name, the targets or the forfeit. */
  change: { method: 'PATCH', path: '/v1/groups/current' },
  /** The owner adds a season: the warm-up, or the next one. */
  addSeason: { method: 'POST', path: '/v1/groups/current/seasons' },
  /** The owner moves a season that has not started. */
  moveSeason: { method: 'PUT', path: '/v1/groups/current/seasons/{id}/dates' },
  /** The owner makes a new invite; an open one stops working. */
  newInvite: { method: 'POST', path: '/v1/groups/current/invite' },
  /** The owner cancels the open invite. */
  cancelInvite: { method: 'DELETE', path: '/v1/groups/current/invite' },
  /** What Join shows before the person joins. */
  preview: { method: 'GET', path: '/v1/invites/{code}' },
  /** Joins the group the code names. */
  join: { method: 'POST', path: '/v1/invites/{code}/join' },
} as const satisfies Record<string, Route>);
