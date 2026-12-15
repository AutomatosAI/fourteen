// The book on Fourteen's server (PRD-002 US-204, US-205; docs/api.md, The book): the coaches'
// drafts, the person's own book and the group's, sharing and copying. scripts/check-routes.ts
// holds each under /v1/, absent from Automatos's manifest and present in the server's.

import type { Route } from '../api/routes';

export const bookRoutes = Object.freeze({
  /** Trainer writes a workout: `{ minutes, kit, focus, note }` or `{ text }`. */
  workoutDraft: { method: 'POST', path: '/v1/workouts/drafts' },
  /** Chef writes a recipe: `{ minutes, serves, have, avoid }` or `{ text }`. */
  recipeDraft: { method: 'POST', path: '/v1/recipes/drafts' },
  /** The person's own book and the group's, newest first. */
  read: { method: 'GET', path: '/v1/book' },
  /** Keeps a workout or a recipe in the person's book: `{ content, by }`. */
  add: { method: 'POST', path: '/v1/book' },
  /** Deletes one of the person's own. */
  remove: { method: 'DELETE', path: '/v1/book/{id}' },
  /** Adds one of the person's own to the group's book. */
  share: { method: 'PUT', path: '/v1/book/{id}/share' },
  /** Takes it out of the group's book (its owner, or the group's owner). */
  unshare: { method: 'DELETE', path: '/v1/book/{id}/share' },
  /** Saves a copy of one in the group's book into the person's own. */
  copy: { method: 'POST', path: '/v1/book/{id}/copy' },
} as const satisfies Record<string, Route>);
