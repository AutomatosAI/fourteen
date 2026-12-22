// A group's dinners (PRD-009 US-904; docs/api.md, "A group's dinners"), signed in and behind the
// consent gate. Nothing here answers yet: each route is 503 not_ready until it is built
// (http/not-built.ts). What each takes and answers is dinners/shared-schemas.ts. The person's own
// week is dinners.ts, and nothing here changes it.
//
// PUT    /v1/groups/current/dinners/{week}                 shares the person's own kept week
// GET    /v1/groups/current/dinners/{week}                 the group's dinners and its one list
// DELETE /v1/groups/current/dinners/{week}                 takes them from the group
// POST   /v1/groups/current/dinners/{week}/list            adds a thing to the list
// PUT    /v1/groups/current/dinners/{week}/list/{itemId}   ticks a thing, or takes the tick off
// DELETE /v1/groups/current/dinners/{week}/list/{itemId}   takes a thing off the list

import type { RequestHandler } from 'express';

import type { AppDeps } from '../deps.js';
import { notBuilt } from '../http/not-built.js';
import type { V1Route } from './v1.js';

const WEEK = '/v1/groups/current/dinners/:week';

/** The routes; `writes` is the write limit (v1.ts). A tick is not behind it: a phone back from a shop
 * with no signal sends a list's worth at once, held by the limit on every route. */
export function groupDinnerRoutes(_deps: AppDeps, writes: readonly RequestHandler[]): readonly V1Route[] {
  return [
    { method: 'PUT', path: WEEK, gated: true, before: writes, handler: notBuilt },
    { method: 'GET', path: WEEK, gated: true, handler: notBuilt },
    { method: 'DELETE', path: WEEK, gated: true, before: writes, handler: notBuilt },
    { method: 'POST', path: `${WEEK}/list`, gated: true, before: writes, handler: notBuilt },
    { method: 'PUT', path: `${WEEK}/list/:itemId`, gated: true, handler: notBuilt },
    { method: 'DELETE', path: `${WEEK}/list/:itemId`, gated: true, before: writes, handler: notBuilt },
  ];
}
