import { describe, expect, it } from 'vitest';

import * as appRoutes from '../../src/navigation/routes';
import {
  APP_ROUTE_TABLE,
  checkRoutes,
  collectRoutes,
  formatReport,
  isRouteTableFile,
  normalisePath,
  routeManifestSchema,
  SERVER_MANIFEST_PATH,
  serverManifestSchema,
  type FoundRoute,
} from '../check-routes/match';

const SERVER = routeManifestSchema.parse({
  route_count: 5,
  routes: [
    { method: 'GET', path: '/api/workspaces/current' },
    { method: 'GET', path: '/api/chat/{chat_id}/messages' },
    { method: 'PATCH', path: '/api/chat/{chat_id}' },
    { method: 'GET', path: '/api/themes/files/{digest}/{path:path}' },
    { method: '', path: '/api/voice/retell/llm-websocket/{call_id}' },
  ],
});

/** A fixture of server/route-manifest.json: what Fourteen's server says it serves. */
const OURS = serverManifestSchema.parse([
  { method: 'GET', path: '/v1/me' },
  { method: 'POST', path: '/v1/chat' },
  { method: 'GET', path: '/v1/memories' },
  { method: 'DELETE', path: '/v1/memories/{memoryId}' },
  { method: 'GET', path: '/v1/invites/{code}' },
]);

/** Every route the server lists as served: for the tests about the other two rules. */
const EVERYTHING = (routes: readonly FoundRoute[]) =>
  serverManifestSchema.parse(routes.map(({ method, path }) => ({ method, path })));

const route = (method: FoundRoute['method'], path: string) =>
  ({ method, path, file: 'src/x/routes.ts', name: `routes.${path}` }) as const;

describe('check-routes: finding the route tables', () => {
  it.each([
    ['src/api/routes.ts', true],
    ['src/chat/routes.ts', true],
    ['src/cc/board/routes.ts', true],
    ['src/core/web/lib/routes.ts', false],
    ['src/api/__tests__/routes.ts', false],
    ['src/navigation/web-routes.ts', false],
    ['src/navigation/routes.ts', false],
    ['scripts/routes.ts', false],
  ])('%s is a route table: %s', (file, expected) => {
    expect(isRouteTableFile(file)).toBe(expected);
  });
});

describe("check-routes: the app's own route table", () => {
  it('holds screen paths only: no {method, path} server route hides in it', () => {
    const { routes, problems } = collectRoutes(APP_ROUTE_TABLE, appRoutes);
    expect(routes).toEqual([]);
    expect(problems).toEqual([
      `${APP_ROUTE_TABLE} exports no route table (an object of {method, path})`,
    ]);
  });
});

describe('check-routes: path parameters', () => {
  it('normalises every {name} and FastAPI converter to one parameter', () => {
    expect(normalisePath('/api/chat/{id}/messages')).toBe('/api/chat/{}/messages');
    expect(normalisePath('/api/chat/{chat_id}/messages')).toBe('/api/chat/{}/messages');
    expect(normalisePath('/api/themes/files/{digest}/{path:path}')).toBe('/api/themes/files/{}/{}');
    expect(normalisePath('/api/workspaces/current')).toBe('/api/workspaces/current');
  });
});

describe('check-routes: the app calls its own product server only (TEMPLATE.md, server shape)', () => {
  it('passes a /v1/ route Automatos does not serve and the server lists', () => {
    const report = checkRoutes(
      [
        route('POST', '/v1/chat'),
        route('DELETE', '/v1/memories/{id}'),
        route('GET', '/v1/memories'),
      ],
      SERVER,
      OURS,
    );
    expect(report.product).toHaveLength(3);
    expect(report.unserved).toEqual([]);
    expect(formatReport(report)).toEqual({
      lines: [
        '3 routes: 3 on the product server, 0 Automatos, 0 outside /v1/, 0 the server does not list',
      ],
      ok: true,
    });
  });

  it('fails an Automatos route, whatever its parameters are called, and names it', () => {
    const routes = [
      route('GET', '/api/chat/{id}/messages'),
      route('GET', '/api/workspaces/current'),
    ];
    const report = checkRoutes(routes, SERVER, EVERYTHING(routes));
    expect(report.automatos).toHaveLength(2);
    const { lines, ok } = formatReport(report);
    expect(ok).toBe(false);
    expect(lines[1]).toBe(
      'an Automatos route, never called by the app: GET /api/chat/{id}/messages ' +
        '(src/x/routes.ts routes./api/chat/{id}/messages)',
    );
  });

  it('fails a route outside /v1/, even one Automatos does not serve', () => {
    const routes = [route('GET', '/.well-known/automatos.json')];
    const report = checkRoutes(routes, SERVER, EVERYTHING(routes));
    expect(report.outside).toHaveLength(1);
    const { lines, ok } = formatReport(report);
    expect(ok).toBe(false);
    expect(lines[1]).toContain('not under /v1/: GET /.well-known/automatos.json');
  });
});

describe('check-routes: every route is one the server serves (server/route-manifest.json)', () => {
  it('fails a route the server does not list, and names it and the file', () => {
    const report = checkRoutes(
      [route('GET', '/v1/me'), route('POST', '/v1/groups'), route('PUT', '/v1/me')],
      SERVER,
      OURS,
    );
    expect(report.product).toHaveLength(3);
    expect(report.unserved.map((r) => `${r.method} ${r.path}`)).toEqual([
      'POST /v1/groups',
      'PUT /v1/me',
    ]);
    const { lines, ok } = formatReport(report);
    expect(ok).toBe(false);
    expect(lines).toContain(
      `not in ${SERVER_MANIFEST_PATH}: POST /v1/groups (src/x/routes.ts routes./v1/groups)`,
    );
  });

  it('matches a parameter whatever either side calls it, and the method exactly', () => {
    const report = checkRoutes(
      [route('GET', '/v1/invites/{inviteCode}'), route('POST', '/v1/invites/{code}')],
      SERVER,
      OURS,
    );
    expect(report.unserved.map((r) => r.method)).toEqual(['POST']);
  });

  it('fails every route when the server lists none', () => {
    const report = checkRoutes([route('GET', '/v1/me')], SERVER, []);
    expect(report.unserved).toHaveLength(1);
    expect(formatReport(report).ok).toBe(false);
  });

  it('reads the server manifest as an array of { method, path }, and refuses any other shape', () => {
    expect(serverManifestSchema.safeParse([{ method: 'GET', path: '/v1/me' }]).success).toBe(true);
    expect(serverManifestSchema.safeParse({ routes: [] }).success).toBe(false);
    expect(serverManifestSchema.safeParse([{ method: 'FETCH', path: '/v1/me' }]).success).toBe(
      false,
    );
    expect(serverManifestSchema.safeParse([{ method: 'GET', path: 'v1/me' }]).success).toBe(false);
  });
});

describe('check-routes: collecting a loaded routes.ts', () => {
  it('collects every route in nested, frozen tables and ignores helpers', () => {
    const exports = {
      routes: Object.freeze({
        current: { method: 'GET', path: '/api/workspaces/current' },
        chat: { messages: { method: 'GET', path: '/api/chat/{id}/messages' } },
      }),
      chatPath: (id: string) => `/api/chat/${id}`,
      VERSION: 1,
    };
    const { routes, problems } = collectRoutes('src/chat/routes.ts', exports);
    expect(problems).toEqual([]);
    expect(routes.map((r) => [r.name, r.method, r.path])).toEqual([
      ['routes.current', 'GET', '/api/workspaces/current'],
      ['routes.chat.messages', 'GET', '/api/chat/{id}/messages'],
    ]);
  });

  it('refuses a malformed route instead of skipping it', () => {
    const exports = { routes: { send: { method: 'FETCH', path: 'api/chat?x=1' } } };
    const { routes, problems } = collectRoutes('src/chat/routes.ts', exports);
    expect(routes).toEqual([]);
    expect(problems[0]).toContain('src/chat/routes.ts routes.send is not a route');
    expect(problems[0]).toContain('method');
    expect(problems[0]).toContain('path');
  });

  it('a routes.ts with no route table is a problem, and a cycle does not loop', () => {
    const cyclic: Record<string, unknown> = { label: 'x' };
    cyclic.self = cyclic;
    const { problems } = collectRoutes('src/cc/routes.ts', { cyclic, default: {} });
    expect(problems).toEqual([
      'src/cc/routes.ts exports no route table (an object of {method, path})',
    ]);
  });
});

describe('check-routes: the server manifest', () => {
  it('accepts the dump_routes.py shape and ignores unknown fields', () => {
    const parsed = routeManifestSchema.parse({
      route_count: 1,
      routes: [{ method: 'GET', path: '/', extra: true }],
      generated_by: 'dump_routes.py',
    });
    expect(parsed).toEqual({ route_count: 1, routes: [{ method: 'GET', path: '/' }] });
  });

  it('refuses a route_count that does not match the routes listed', () => {
    const parsed = routeManifestSchema.safeParse({ route_count: 2, routes: [] });
    expect(parsed.success).toBe(false);
  });
});
