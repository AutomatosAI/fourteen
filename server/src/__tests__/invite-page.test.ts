// GET /j/{code}: the static page an invite link opens. No sign-in, a strict CSP, no script, no
// cookie, nothing from elsewhere; the code shown (escaped) only when it has a code's shape; and the
// same page whether the code works or not.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { INVITE_PAGE_CSP, invitePageOf } from '../routes/invite-page.js';
import { escapeHtml } from '../routes/page.js';
import { MESSAGES } from '../strings.js';
import { errorOf, harness } from './support/harness.js';
import { consented, inviteCodeIn, startGroup } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

describe('GET /j/{code}', () => {
  it('answers a page with the code and the app link, behind a strict policy, with no sign-in', async () => {
    const h = await harness(db);
    const answer = await h.request({ method: 'GET', url: '/j/k7m2qx' });
    expect(answer.statusCode).toBe(200);
    expect(answer.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(answer.headers['content-security-policy']).toBe(INVITE_PAGE_CSP);
    expect(INVITE_PAGE_CSP).toMatch(/^default-src 'none'; style-src 'sha256-[A-Za-z0-9+/=]+'/);
    expect(INVITE_PAGE_CSP).not.toContain('unsafe');
    expect(answer.headers['x-frame-options']).toBe('DENY');
    expect(answer.headers['referrer-policy']).toBe('no-referrer');
    expect(answer.headers['cache-control']).toBe('no-store');
    expect(answer.headers['set-cookie']).toBeUndefined();
    expect(answer.payload).toContain('>K7M2QX<');
    expect(answer.payload).toContain('href="fourteen://join/K7M2QX"');
    expect(answer.payload.toLowerCase()).not.toContain('<script');
    expect(answer.payload).not.toMatch(/https?:\/\//);
    expect(answer.payload).not.toMatch(/\son[a-z]+=/i);
  });

  it('answers the same page whether the code works, has expired or never existed', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    const good = inviteCodeIn(await startGroup(h, sam));
    const never = good === 'ZZZZZZ' ? 'YYYYYY' : 'ZZZZZZ';
    const pageFor = async (code: string) =>
      (await h.request({ method: 'GET', url: `/j/${code}` })).payload.replaceAll(code, 'CODE');
    expect(await pageFor(good)).toBe(await pageFor(never));
  });

  it('shows no code and no link for a path without a code shape, and escapes all the same', async () => {
    const h = await harness(db);
    for (const path of ['%3Cscript%3E', 'K7M2Q0', 'TOOLONGCODE', '%22%3E%3Cb']) {
      const answer = await h.request({ method: 'GET', url: `/j/${path}` });
      expect(answer.statusCode).toBe(200);
      expect(answer.payload).not.toContain('fourteen://');
      expect(answer.payload).not.toContain('<script');
      expect(answer.payload).not.toContain('"><b');
    }
    expect(invitePageOf(null)).not.toContain('class="code"');
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });

  it('answers 400 invalid_request for an address with a broken %-escape, here and under /v1', async () => {
    const h = await harness(db);
    const page = await h.request({ method: 'GET', url: '/j/%ZZ' });
    expect(page.statusCode).toBe(400);
    expect(errorOf(page)).toMatchObject({ code: 'invalid_request', message: MESSAGES.badAddress });
    const sam = await consented(h, 'Sam');
    const preview = await h.request({ method: 'GET', url: '/v1/invites/%ZZ', headers: sam.headers });
    expect(preview.statusCode).toBe(400);
    expect(h.logs.some((line) => line.includes('"kind":"undecodable-path"'))).toBe(true);
  });

  it('is limited per address as the other open routes are', async () => {
    const h = await harness(db, { tuning: { addressPerWindow: 2, addressWindowMs: 60_000 } });
    const statuses = [];
    for (let i = 0; i < 3; i += 1) statuses.push((await h.request({ method: 'GET', url: '/j/K7M2QX' })).statusCode);
    expect(statuses).toEqual([200, 200, 429]);
  });
});
