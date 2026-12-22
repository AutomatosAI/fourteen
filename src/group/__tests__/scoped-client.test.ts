// The one client aimed at a group (scoped-client.ts; PRD-003 US-301, docs/api.md "Which group a
// route means"): every route the contract names as about one group carries `?group=`, the writes
// that go to every group never do, nothing is added against a server before several groups, and
// the group named is the one the client was made for.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { createApiClient } from '../../api/client';
import { fakeTransport, jsonReply, reply, SERVER } from '../../api/__tests__/fake-transport';
import type { HttpMethod } from '../../api/routes';
import { GROUP_PARAM, isGroupRoute, scopedClient, withGroupQuery } from '../scoped-client';

type ManifestRoute = { method: HttpMethod; path: string };

const MANIFEST = JSON.parse(
  readFileSync(path.resolve(__dirname, '../../../server/route-manifest.json'), 'utf8'),
) as ManifestRoute[];

/** The contract's list, as docs/api.md writes it (a path with no method: every method it has). */
const NAMED: readonly string[] = [
  'GET /v1/today',
  'GET /v1/boards',
  'GET /v1/me/days',
  '/v1/me/sharing',
  '/v1/me/weight-share',
  '/v1/me/notifications',
  'POST /v1/pint',
  'GET /v1/book',
  '/v1/book/{id}/share',
  'POST /v1/book/{id}/copy',
  '/v1/check-ins/{date}/photo',
  'GET /v1/week-plan',
  'POST /v1/week-plan/proposal',
  'PUT /v1/big-nights/{date}',
  '/v1/me/league-count',
  '/v1/me/goal-share',
  'POST /v1/together',
  'GET /v1/together/current',
];

/** What goes to every group (docs/api.md, "What goes to every group"): never a group. */
const PERSON_WIDE: readonly ManifestRoute[] = [
  { method: 'POST', path: '/v1/check-ins' },
  { method: 'DELETE', path: '/v1/check-ins/{date}' },
  { method: 'PUT', path: '/v1/dry-days/{date}' },
  { method: 'PUT', path: '/v1/plans/{date}' },
  { method: 'DELETE', path: '/v1/plans/{date}' },
  { method: 'PUT', path: '/v1/me/targets' },
  { method: 'PUT', path: '/v1/week-plan' },
  { method: 'DELETE', path: '/v1/week-plan/days/{date}' },
  { method: 'DELETE', path: '/v1/big-nights/{date}' },
  { method: 'GET', path: '/v1/me' },
  { method: 'POST', path: '/v1/groups' },
  { method: 'POST', path: '/v1/invites/{code}/join' },
  { method: 'POST', path: '/v1/together/{id}/join' },
];

function named(route: ManifestRoute): boolean {
  if (route.path === '/v1/groups/current' || route.path.startsWith('/v1/groups/current/')) {
    return true;
  }
  if (route.path === '/v1/leagues' || route.path.startsWith('/v1/leagues/')) return true;
  return NAMED.some((entry) => {
    const [method, at] = entry.includes(' ') ? entry.split(' ') : [null, entry];
    return at === route.path && (method === null || method === route.method);
  });
}

describe('the routes about one group', () => {
  it('the contract names this list, in its words', () => {
    const contract = readFileSync(path.resolve(__dirname, '../../../docs/api.md'), 'utf8');
    const line = contract
      .split('\n')
      .find((each) => each.startsWith('**Which group a route means.**'));
    for (const entry of NAMED) expect(line, entry).toContain(`\`${entry}\``);
    expect(line).toContain('everything under `/v1/groups/current`');
    expect(line).toContain('everything under `/v1/leagues`');
  });

  it.each(MANIFEST.map((route) => [`${route.method} ${route.path}`, route] as const))(
    '%s names its group exactly when the contract says',
    (_name, route) => {
      expect(isGroupRoute(route)).toBe(named(route));
    },
  );

  it('never aims a write that goes to every group, the person or a new group', () => {
    for (const route of PERSON_WIDE) expect(isGroupRoute(route), route.path).toBe(false);
  });

  it('does not take a path that only starts like /v1/groups/current', () => {
    expect(isGroupRoute({ method: 'GET', path: '/v1/groups/currently' })).toBe(false);
  });
});

describe('a call aimed at a group', () => {
  function server() {
    const transport = fakeTransport(() => jsonReply(200, { ok: true }));
    const client = createApiClient({ server: SERVER, getToken: async () => 'token', transport });
    const urls = () => transport.calls.map((call) => new URL(call.url));
    return { client, urls };
  }

  it('names the group on a route about one, keeping the query it had', async () => {
    const { client, urls } = server();
    const aimed = scopedClient(client, { id: 'g-2', send: true });
    await aimed.request({ method: 'GET', path: '/v1/me/days' }, { query: { from: 'a', to: 'b' } });
    await aimed.request({ method: 'GET', path: '/v1/groups/current/chat' });
    const [days, chat] = urls();
    expect(days?.searchParams.get(GROUP_PARAM)).toBe('g-2');
    expect(days?.searchParams.get('from')).toBe('a');
    expect(chat?.searchParams.get(GROUP_PARAM)).toBe('g-2');
  });

  it('names no group on a write that goes to every group', async () => {
    const { client, urls } = server();
    const aimed = scopedClient(client, { id: 'g-2', send: true });
    await aimed.request(
      { method: 'PUT', path: '/v1/dry-days/{date}' },
      {
        params: { date: '2027-01-02' },
        body: { answer: 'dry' },
      },
    );
    expect(urls()[0]?.search).toBe('');
  });

  it('names it on a stream and a binary call too', async () => {
    const transport = fakeTransport(() => reply(200, 'x'));
    const client = createApiClient({ server: SERVER, getToken: async () => 'token', transport });
    const aimed = scopedClient(client, { id: 'g-3', send: true });
    await aimed.stream({ method: 'POST', path: '/v1/pint' }, { body: { tell: 'group' } });
    await aimed.binary(
      { method: 'PUT', path: '/v1/check-ins/{date}/photo' },
      {
        params: { date: '2027-01-02' },
      },
    );
    const groups = transport.calls.map((call) => new URL(call.url).searchParams.get(GROUP_PARAM));
    expect(groups).toEqual(['g-3', 'g-3']);
  });

  it('adds nothing against a server before several groups, or with no group', () => {
    const { client } = server();
    expect(scopedClient(client, { id: 'g-1', send: false })).toBe(client);
    expect(scopedClient(client, null)).toBe(client);
    const route = { method: 'GET', path: '/v1/today' } as const;
    expect(withGroupQuery(route, undefined, { id: 'g-1', send: false })).toBeUndefined();
  });
});
