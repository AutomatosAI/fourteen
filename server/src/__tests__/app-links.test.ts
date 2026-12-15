// The two app-link files (routes/app-links.ts): open to anyone, JSON with exactly
// `application/json`, no redirect, nosniff and an hour's cache, limited per address; the Android
// statement lists ANDROID_CERT_SHA256's certificates (none when unset), the iOS file opens /j/*
// only. The app's ids here are held equal to the repository's app.json and eas.json, so a change
// there fails here. The /j/{code} page itself is untouched: invite-page.test.ts holds it.

import { readFileSync } from 'node:fs';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  ANDROID_PACKAGE,
  APP_LINK_CACHE,
  APPLE_APP_SITE_ASSOCIATION,
  IOS_APP_ID,
  IOS_BUNDLE_ID,
  IOS_TEAM_ID,
} from '../routes/app-links.js';
import { harness } from './support/harness.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const ROOT = new URL('../../../', import.meta.url);
const readJson = (name: string): unknown => JSON.parse(readFileSync(new URL(name, ROOT), 'utf8'));

const AppJson = z.object({
  expo: z.object({ ios: z.object({ bundleIdentifier: z.string() }), android: z.object({ package: z.string() }) }),
});
const EasJson = z.object({
  submit: z.record(z.string(), z.object({ ios: z.object({ appleTeamId: z.string() }).optional() })),
});

const ASSET_LINKS = '/.well-known/assetlinks.json';
const AASA = '/.well-known/apple-app-site-association';
const PRINT = (byte: string): string => Array.from({ length: 32 }, () => byte).join(':');

describe("the app's ids", () => {
  it("are app.json's and eas.json's", () => {
    const app = AppJson.parse(readJson('app.json')).expo;
    expect(ANDROID_PACKAGE).toBe(app.android.package);
    expect(IOS_BUNDLE_ID).toBe(app.ios.bundleIdentifier);
    const teams = Object.values(EasJson.parse(readJson('eas.json')).submit).flatMap((profile) =>
      profile.ios === undefined ? [] : [profile.ios.appleTeamId],
    );
    expect(teams.length).toBeGreaterThan(0);
    for (const team of teams) expect(team).toBe(IOS_TEAM_ID);
    expect(IOS_APP_ID).toBe(`${IOS_TEAM_ID}.${IOS_BUNDLE_ID}`);
  });
});

describe.each([ASSET_LINKS, AASA])('GET %s', (url) => {
  it('answers JSON with no sign-in, no redirect, no cookie and nosniff', async () => {
    const h = await harness(db);
    const answer = await h.request({ method: 'GET', url });
    expect(answer.statusCode).toBe(200);
    expect(answer.headers['content-type']).toBe('application/json');
    expect(answer.headers['x-content-type-options']).toBe('nosniff');
    expect(answer.headers['cache-control']).toBe(APP_LINK_CACHE);
    expect(answer.headers.location).toBeUndefined();
    expect(answer.headers['set-cookie']).toBeUndefined();
    expect(() => answer.json<unknown>()).not.toThrow();
  });

  it('is limited per address as the other open routes are', async () => {
    const h = await harness(db, { tuning: { addressPerWindow: 2, addressWindowMs: 60_000 } });
    const statuses = [];
    for (let i = 0; i < 3; i += 1) statuses.push((await h.request({ method: 'GET', url })).statusCode);
    expect(statuses).toEqual([200, 200, 429]);
  });
});

describe('assetlinks.json', () => {
  const statement = (fingerprints: readonly string[]): unknown => [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: 'com.automatos.fourteen', sha256_cert_fingerprints: fingerprints },
    },
  ];

  it('lets the Android app handle the links, signed with any of the certificates set', async () => {
    const prints = [PRINT('AB'), PRINT('0F')];
    const h = await harness(db, { androidCertFingerprints: prints });
    expect((await h.request({ method: 'GET', url: ASSET_LINKS })).json()).toEqual(statement(prints));
  });

  it('lists no certificate when none is set, so it verifies no app', async () => {
    const h = await harness(db);
    expect((await h.request({ method: 'GET', url: ASSET_LINKS })).json()).toEqual(statement([]));
  });
});

describe('apple-app-site-association', () => {
  it('lets the iOS app open /j/* only, by components', async () => {
    const h = await harness(db);
    const answer = await h.request({ method: 'GET', url: AASA });
    expect(answer.json()).toEqual({
      applinks: {
        details: [{ appIDs: ['KGVA9933BG.com.automatos.fourteen'], components: [{ '/': '/j/*', comment: 'invite links' }] }],
      },
    });
    expect(answer.json()).toEqual(APPLE_APP_SITE_ASSOCIATION);
  });

  it('keeps the invite page a page: /j/{code} answers HTML with no redirect', async () => {
    const h = await harness(db);
    const answer = await h.request({ method: 'GET', url: '/j/ABC234' });
    expect(answer.statusCode).toBe(200);
    expect(answer.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(answer.headers.location).toBeUndefined();
  });
});
