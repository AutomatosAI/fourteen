// Photos on Fourteen's server (docs/api.md, Photos): the upload, a photo read with the bearer, the
// owner's delete, a photo in the group chat and a photo on a check-in. scripts/check-routes.ts holds
// each under /v1/, absent from Automatos's manifest and present in the server's
// (server/route-manifest.json).

import type { Route } from '../api/routes';

export const photoRoutes = Object.freeze({
  /** The JPEG's bytes (re-encoded on the phone first), with an Idempotency-Key. */
  upload: { method: 'POST', path: '/v1/photos' },
  /** The photo's bytes, for a signed-in reader who may see it; never a public address. */
  read: { method: 'GET', path: '/v1/photos/{id}' },
  /** The owner takes a photo back: its chat line goes, or it comes off the check-in. */
  remove: { method: 'DELETE', path: '/v1/photos/{id}' },
  /** Body { photoId, caption, alt }: a photo in the group chat, the server's own line. */
  chat: { method: 'POST', path: '/v1/groups/current/chat/photos' },
  /** Body { photoId, alt }: the photo on the person's check-in of an open day. */
  checkIn: { method: 'PUT', path: '/v1/check-ins/{date}/photo' },
  /** Takes the photo off the person's check-in of an open day. */
  checkInRemove: { method: 'DELETE', path: '/v1/check-ins/{date}/photo' },
} as const satisfies Record<string, Route>);
