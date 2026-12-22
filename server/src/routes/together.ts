// Train together (PRD-009 US-903; docs/api.md, "Train together"), signed in and behind the consent
// gate. Nothing here answers yet: each route is 503 not_ready until it is built (http/not-built.ts).
// What each takes and answers is together/schemas.ts.
//
// POST /v1/together                 opens a room in a group with a workout the server reads itself
// GET  /v1/together/current         the room the person is in, or could join, in a group
// POST /v1/together/{id}/join       in it, and seen in it from then on
// POST /v1/together/{id}/start      everyone's start, by the one who opened it
// POST /v1/together/{id}/progress   the move a person is on; its own limit, one a second
// POST /v1/together/{id}/leave      out of it
// GET  /v1/together/{id}/live       text/event-stream: that something changed, never what

import type { RequestHandler } from 'express';

import type { AppDeps } from '../deps.js';
import { notBuilt } from '../http/not-built.js';
import type { V1Route } from './v1.js';

/** The routes; `writes` is the write limit (v1.ts), which progress is not behind. */
export function togetherRoutes(_deps: AppDeps, writes: readonly RequestHandler[]): readonly V1Route[] {
  return [
    { method: 'POST', path: '/v1/together', gated: true, before: writes, handler: notBuilt },
    { method: 'GET', path: '/v1/together/current', gated: true, handler: notBuilt },
    { method: 'POST', path: '/v1/together/:id/join', gated: true, before: writes, handler: notBuilt },
    { method: 'POST', path: '/v1/together/:id/start', gated: true, before: writes, handler: notBuilt },
    { method: 'POST', path: '/v1/together/:id/progress', gated: true, handler: notBuilt },
    { method: 'POST', path: '/v1/together/:id/leave', gated: true, before: writes, handler: notBuilt },
    { method: 'GET', path: '/v1/together/:id/live', gated: true, handler: notBuilt },
  ];
}
