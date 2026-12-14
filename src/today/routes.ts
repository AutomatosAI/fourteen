// The season's days on Fourteen's server (docs/api.md, The season's days): what Today reads, the
// dry answer and a check-in by hand. scripts/check-routes.ts holds each under /v1/, absent from
// Automatos's manifest and present in the server's (server/route-manifest.json).

import type { Route } from '../api/routes';

export const todayRoutes = Object.freeze({
  /** Everything the Today place shows, worked out by the server. */
  today: { method: 'GET', path: '/v1/today' },
  /** Body { answer: "dry" | "drink" }: the person's answer for an open day. */
  dryDay: { method: 'PUT', path: '/v1/dry-days/{date}' },
  /** Body { startedAt, minutes, type, source }: one check-in a day; the server names the day. */
  checkIn: { method: 'POST', path: '/v1/check-ins' },
  /** Takes back the person's check-in for an open day. */
  takeBack: { method: 'DELETE', path: '/v1/check-ins/{date}' },
} as const satisfies Record<string, Route>);
