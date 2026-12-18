// The week plan on Fourteen's server (PRD-004 US-401, US-402; docs/api.md, The week plan): the
// week suggested, kept and read with the group's, and one day taken out. scripts/check-routes.ts
// holds each under /v1/, absent from Automatos's manifest and present in the server's.

import type { Route } from '../api/routes';

export const weekPlanRoutes = Object.freeze({
  /** ?week=: the person's days from today on, and the group's. */
  read: { method: 'GET', path: '/v1/week-plan' },
  /** Body { week, avoid }: the week's sessions suggested. Nothing is kept. */
  propose: { method: 'POST', path: '/v1/week-plan/proposal' },
  /** Body { week, days }: the whole week from today on, for every group of the person's. */
  keep: { method: 'PUT', path: '/v1/week-plan' },
  /** One day taken out: nobody is told. */
  dropDay: { method: 'DELETE', path: '/v1/week-plan/days/{date}' },
} as const satisfies Record<string, Route>);
