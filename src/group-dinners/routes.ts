// A group's dinners on Fourteen's server (PRD-009 US-904; docs/api.md, "A group's dinners"): a week's
// dinners a member shared, and its one list the group ticks and adds to. All of it is about one group
// (everything under /v1/groups/current names it). `{week}` is the week's Monday. scripts/check-routes.ts
// holds each under /v1/, absent from Automatos's manifest and present in the server's.

import type { Route } from '../api/routes';

export const groupDinnerRoutes = Object.freeze({
  /** `{ replace }`: the server reads the person's own dinners for the week, so none are sent. */
  share: { method: 'PUT', path: '/v1/groups/current/dinners/{week}' },
  /** The dinners, and the list with its ticks; 404 not_found with none. */
  read: { method: 'GET', path: '/v1/groups/current/dinners/{week}' },
  /** Takes them back, list and all. */
  stop: { method: 'DELETE', path: '/v1/groups/current/dinners/{week}' },
  /** `{ aisle, item, amount }`. */
  add: { method: 'POST', path: '/v1/groups/current/dinners/{week}/list' },
  /** `{ ticked, at }`: the latest `at` wins, so a tick made with no signal can be sent later. */
  tick: { method: 'PUT', path: '/v1/groups/current/dinners/{week}/list/{itemId}' },
  /** Takes off a thing someone added; never one of the dinners' own. */
  takeOff: { method: 'DELETE', path: '/v1/groups/current/dinners/{week}/list/{itemId}' },
} as const satisfies Record<string, Route>);
