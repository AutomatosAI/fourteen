// Blocks, on Fourteen's server (docs/api.md, Block). scripts/check-routes.ts holds each under
// /v1/, absent from Automatos's manifest and present in the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const blockRoutes = Object.freeze({
  /** The people the person blocked who are in their group now. */
  blocks: { method: 'GET', path: '/v1/blocks' },
  /** Blocks a current member of the group; 204. */
  block: { method: 'PUT', path: '/v1/blocks/{memberId}' },
  /** Unblocks; 204, also when there was no block. */
  unblock: { method: 'DELETE', path: '/v1/blocks/{memberId}' },
} as const satisfies Record<string, Route>);
