// Programmes on Fourteen's server (PRD-004 US-411; docs/api.md, Programmes): Trainer's draft and the
// ones the person kept. scripts/check-routes.ts holds each under /v1/, absent from Automatos's
// manifest and present in the server's.

import type { Route } from '../api/routes';

export const programmeRoutes = Object.freeze({
  /** Trainer writes one: `{ weeks, sessionsAWeek, minutes, kit, focus, note }`. */
  draft: { method: 'POST', path: '/v1/programmes/drafts' },
  /** The person's programmes, newest first. */
  read: { method: 'GET', path: '/v1/programmes' },
  /** Keeps one: `{ content, by }`. */
  add: { method: 'POST', path: '/v1/programmes' },
  /** Deletes one. */
  remove: { method: 'DELETE', path: '/v1/programmes/{id}' },
} as const satisfies Record<string, Route>);
