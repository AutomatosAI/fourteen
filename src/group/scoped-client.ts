// The one client, aimed at one group (PRD-003 US-301; docs/api.md, More than one group): every call
// about one group carries `?group={groupId}`, and no other call does. The routes about one group
// are listed here once (GROUP_ROUTES, held to the contract by __tests__/scoped-client.test.ts):
// everything under /v1/groups/current, Today, the boards, the person's days, their switches, the
// shared percent, the mute, a pint press, the book and its share and copy, a check-in's photo, the
// league and counting in it, adding to the group's goal, and opening and reading the group's room.
// The writes that go to every group (a check-in, a dry answer, a plan, the targets) are not here:
// they need no group. Against a server before several groups (`send` false) nothing is added, as
// before. The scope is fixed when the client is made, so a read asked for one group is never sent
// for another. Pure.

import type { ApiClient, CallOptions } from '../api/client';
import type { HttpMethod, Route } from '../api/routes';
import type { GroupScope } from './on-screen';

/** The query parameter that names the group. */
export const GROUP_PARAM = 'group';

type RouteRule = Readonly<{ methods: readonly HttpMethod[] | 'any'; path: string; under?: true }>;

/** Every route about one group (docs/api.md, "Which group a route means"). */
export const GROUP_ROUTES: readonly RouteRule[] = Object.freeze([
  { methods: 'any', path: '/v1/groups/current', under: true },
  { methods: ['GET'], path: '/v1/today' },
  { methods: ['GET'], path: '/v1/boards' },
  { methods: ['GET'], path: '/v1/me/days' },
  { methods: ['GET', 'PUT'], path: '/v1/me/sharing' },
  { methods: ['PUT', 'DELETE'], path: '/v1/me/weight-share' },
  { methods: ['GET', 'PUT'], path: '/v1/me/notifications' },
  { methods: ['POST'], path: '/v1/pint' },
  { methods: ['GET'], path: '/v1/book' },
  { methods: ['PUT', 'DELETE'], path: '/v1/book/{id}/share' },
  { methods: ['POST'], path: '/v1/book/{id}/copy' },
  { methods: ['PUT', 'DELETE'], path: '/v1/check-ins/{date}/photo' },
  { methods: ['GET'], path: '/v1/week-plan' },
  { methods: ['POST'], path: '/v1/week-plan/proposal' },
  { methods: ['PUT'], path: '/v1/big-nights/{date}' },
  { methods: 'any', path: '/v1/leagues', under: true },
  { methods: ['PUT'], path: '/v1/me/league-count' },
  { methods: ['PUT', 'DELETE'], path: '/v1/me/goal-share' },
  { methods: ['POST'], path: '/v1/together' },
  { methods: ['GET'], path: '/v1/together/current' },
]);

function matches(rule: RouteRule, route: Route): boolean {
  const method = rule.methods === 'any' || rule.methods.includes(route.method);
  const path =
    route.path === rule.path || (rule.under === true && route.path.startsWith(`${rule.path}/`));
  return method && path;
}

/** Whether a route is about one group, and so names it. */
export function isGroupRoute(route: Route): boolean {
  return GROUP_ROUTES.some((rule) => matches(rule, route));
}

/** The call's options with the group named, for a route about one group; else as they were. */
export function withGroupQuery<O extends CallOptions>(
  route: Route,
  options: O | undefined,
  scope: GroupScope | null,
): O | undefined {
  if (scope === null || !scope.send || !isGroupRoute(route)) return options;
  const query = { ...options?.query, [GROUP_PARAM]: scope.id };
  return { ...options, query } as unknown as O;
}

/** The client with every call about one group aimed at the scope's group. */
export function scopedClient(client: ApiClient, scope: GroupScope | null): ApiClient {
  if (scope === null || !scope.send) return client;
  const request = ((route: Route, options?: CallOptions) =>
    client.request(route, withGroupQuery(route, options, scope) as never)) as ApiClient['request'];
  const stream: ApiClient['stream'] = (route, options) =>
    client.stream(route, withGroupQuery(route, options, scope));
  const binary: ApiClient['binary'] = (route, options) =>
    client.binary(route, withGroupQuery(route, options, scope));
  return Object.freeze({ server: client.server, request, stream, binary });
}
