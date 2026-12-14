// Push and the person's notification settings on Fourteen's server (docs/api.md, Push).
// scripts/check-routes.ts holds each under /v1/, absent from Automatos's manifest and present in
// the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const pushRoutes = Object.freeze({
  /** Registers the phone's Expo push token for the person; open before consent. */
  register: { method: 'PUT', path: '/v1/me/push-token' },
  /** Forgets the token; sent on the one leave path (src/session/leave.ts). */
  unregister: { method: 'DELETE', path: '/v1/me/push-token' },
  /** Friends' check-ins, quiet hours and the mute of the current group. */
  notifications: { method: 'GET', path: '/v1/me/notifications' },
  /** Takes all three and answers the same shape. */
  saveNotifications: { method: 'PUT', path: '/v1/me/notifications' },
} as const satisfies Record<string, Route>);
