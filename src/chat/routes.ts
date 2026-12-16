// The group chat on Fourteen's server (docs/api.md, The group chat). scripts/check-routes.ts holds
// each under /v1/, absent from Automatos's manifest and present in the server's.

import type { Route } from '../api/routes';

export const chatRoutes = Object.freeze({
  /** The timeline: the newest page, `?before=` the page before, `?after=` the poll. */
  read: { method: 'GET', path: '/v1/groups/current/chat' },
  /** The chat, live (US-307): `changed` and `answering`, while the chat is on screen. */
  live: { method: 'GET', path: '/v1/groups/current/chat/live' },
  /** A post: 201 with the message, or (a coach mentioned) a stream. */
  post: { method: 'POST', path: '/v1/groups/current/chat/messages' },
} as const satisfies Record<string, Route>);
