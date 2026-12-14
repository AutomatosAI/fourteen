// The consent gate, walked over server/route-manifest.json (which route-manifest.test.ts holds equal
// to the router): every /v1 route but the open ones answers 403 consent_required
// to a signed-in person who has not agreed, whatever the body; and still does when the server has
// their agreement but Automatos has not taken it. Once both have it, none does. The open routes:
// GET /v1/me, POST /v1/consent, the push token (a phone registers at sign-in) and delete all.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CURRENT_CONSENT_VERSION } from '../consent/store.js';
import { json } from '../automatos/__tests__/support/fake-core.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { filled, readManifest, type ManifestRoute } from './support/manifest.js';
import { signedUp, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const OPEN = new Set(['GET /v1/me', 'POST /v1/consent', 'PUT /v1/me/push-token', 'DELETE /v1/me/push-token', 'DELETE /v1/me']);
const routes = readManifest();
const gated = routes.filter((route) => !OPEN.has(`${route.method} ${route.path}`));

function call(h: Harness, someone: Someone, route: ManifestRoute) {
  const body = route.method === 'GET' || route.method === 'DELETE' ? {} : { payload: {} };
  return h.request({ method: route.method, url: filled(route.path, 'K7M2QX'), headers: someone.headers, ...body });
}

describe('the consent gate', () => {
  it('leaves exactly the open routes open, and each is in the manifest', () => {
    expect(routes.filter((route) => OPEN.has(`${route.method} ${route.path}`))).toHaveLength(OPEN.size);
    expect(gated.length).toBe(routes.length - OPEN.size);
  });

  it.each(gated.map((route) => [`${route.method} ${route.path}`, route] as const))(
    '%s answers 403 consent_required before consent',
    async (_name, route) => {
      const h = await harness(db);
      const someone = await signedUp(h);
      const answer = await call(h, someone, route);
      expect(answer.statusCode).toBe(403);
      expect(errorOf(answer).code).toBe('consent_required');
    },
  );

  it.each(gated.map((route) => [`${route.method} ${route.path}`, route] as const))(
    '%s still answers 403 when Automatos has not taken the consent',
    async (_name, route) => {
      const h = await harness(db);
      const someone = await signedUp(h);
      h.core.answerWith(() => Promise.resolve(json(503, { detail: 'down' })));
      const agreed = await h.request({
        method: 'POST',
        url: '/v1/consent',
        headers: someone.headers,
        payload: { version: CURRENT_CONSENT_VERSION },
      });
      expect(errorOf(agreed).code).toBe('automatos_unavailable');
      expect(errorOf(await call(h, someone, route)).code).toBe('consent_required');
    },
  );

  it('answers 403 to a signed-in Clerk user who never called GET /v1/me', async () => {
    const h = await harness(db);
    const { token } = h.clerk.signUp();
    const answer = await h.request({ method: 'GET', url: '/v1/groups/current', headers: { authorization: `Bearer ${token}` } });
    expect(errorOf(answer).code).toBe('consent_required');
  });

  it('lets every route through once the consent is on record in both places', async () => {
    const h = await harness(db);
    const someone = await signedUp(h);
    await h.request({ method: 'POST', url: '/v1/consent', headers: someone.headers, payload: { version: CURRENT_CONSENT_VERSION } });
    for (const route of gated) {
      const answer = await call(h, someone, route);
      expect(answer.statusCode === 403 && errorOf(answer).code === 'consent_required').toBe(false);
    }
  });

  it('still asks for no consent on the open routes', async () => {
    const h = await harness(db);
    const someone = await signedUp(h);
    const me = await h.request({ method: 'GET', url: '/v1/me', headers: someone.headers });
    const stale = await h.request({ method: 'POST', url: '/v1/consent', headers: someone.headers, payload: { version: '2026-01' } });
    expect(me.statusCode).toBe(200);
    expect(errorOf(stale).code).toBe('consent_version_stale');
    for (const method of ['PUT', 'DELETE'] as const) {
      const token = await h.request({ method, url: '/v1/me/push-token', headers: someone.headers, payload: {} });
      expect(errorOf(token).code).toBe('invalid_request');
    }
    expect((await h.request({ method: 'DELETE', url: '/v1/me', headers: someone.headers })).statusCode).toBe(204);
  });
});
