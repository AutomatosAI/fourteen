// Cheers on Fourteen's server (docs/api.md, PRD-002 US-207). scripts/check-routes.ts holds each
// under /v1/, absent from Automatos's manifest and present in the server's.

import type { Route } from '../api/routes';

export const cheerRoutes = Object.freeze({
  cheer: { method: 'PUT', path: '/v1/groups/current/chat/events/{id}/cheer' },
  takeBack: { method: 'DELETE', path: '/v1/groups/current/chat/events/{id}/cheer' },
} as const satisfies Record<string, Route>);
