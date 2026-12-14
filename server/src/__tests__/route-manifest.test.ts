// server/route-manifest.json lists exactly the /v1 routes the real router serves: a route added to
// routes/v1.ts and not to the file (or the other way round) fails here. The app's route check reads
// the file, so its shape is held too.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../app.js';
import { bareDeps } from './support/bare-deps.js';
import { byRoute, readManifest, servedRoutes } from './support/manifest.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

describe('route-manifest.json', () => {
  it('lists every /v1 route the router serves, and nothing else', () => {
    const app = createApp(bareDeps(db));
    const served = servedRoutes(app);
    expect(served.length).toBeGreaterThan(0);
    expect([...readManifest()].sort(byRoute)).toEqual(served);
  });

  it('has the shape the app reads: an array of { method, path } routes under /v1/', () => {
    const manifest = readManifest();
    for (const route of manifest) {
      expect(Object.keys(route).sort()).toEqual(['method', 'path']);
      expect(METHODS).toContain(route.method);
      expect(route.path).toMatch(/^\/v1\/(?:[a-z0-9/-]|\{[A-Za-z]+\})+$/);
      expect(route.path).not.toContain(':');
    }
    const keys = manifest.map((route) => `${route.method} ${route.path}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
