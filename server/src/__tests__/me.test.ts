// GET /v1/me: finds or makes the person for the session's Clerk user, answers their id (never the
// Clerk user id), their display name, where their consent stands and their group; makes exactly one
// row when two first calls race, and limits each person. PUT /v1/me/name: the name rule.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CURRENT_CONSENT_VERSION } from '../consent/store.js';
import { PERSON_ID_PATTERN } from '../people/ids.js';
import { MESSAGES } from '../strings.js';
import { bearer, errorOf, harness } from './support/harness.js';
import { consented, startGroup } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const rowsFor = async (clerkUserId: string): Promise<number> =>
  (await db.query('SELECT id FROM people WHERE clerk_user_id = $1', [clerkUserId])).rows.length;

type Me = { id: string; displayName: string | null; consent: object; group: object | null };

describe('GET /v1/me', () => {
  it('makes the person on the first call and answers the same person after', async () => {
    const h = await harness(db);
    const { token, clerkUserId } = h.clerk.signUp();
    const first = await h.request({ method: 'GET', url: '/v1/me', headers: bearer(token) });
    const second = await h.request({ method: 'GET', url: '/v1/me', headers: bearer(token) });
    const me = first.json<Me>();
    expect(me.id).toMatch(PERSON_ID_PATTERN);
    expect(me).toEqual({
      id: me.id,
      displayName: null,
      consent: { agreed: false, version: null, current: CURRENT_CONSENT_VERSION, photos: false, health: false, activity: false, more: false, shared: false },
      group: null,
      groups: [],
      targets: null,
      capabilities: { chefPhotos: false, coaches: ['auto', 'trainer', 'chef'] },
      offer: null,
      counting: true,
    });
    expect(second.json()).toEqual(me);
    expect(first.payload).not.toContain(clerkUserId);
    expect(await rowsFor(clerkUserId)).toBe(1);
    expect(h.logs.filter((line) => line.includes('"event":"person.created"'))).toHaveLength(1);
  });

  it('shows the name, the consent and the group once they are set', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    const group = await startGroup(h, sam);
    const me = (await h.request({ method: 'GET', url: '/v1/me', headers: sam.headers })).json<Me & { groups: { mark: string }[] }>();
    const mark = me.groups[0]?.mark ?? '';
    expect(mark).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(me).toEqual({
      id: sam.id,
      displayName: 'Sam',
      consent: { agreed: true, version: CURRENT_CONSENT_VERSION, current: CURRENT_CONSENT_VERSION, photos: true, health: true, activity: false, more: false, shared: false },
      group: { id: group.id, name: 'Sunday League', role: 'owner' },
      groups: [{ id: group.id, name: 'Sunday League', role: 'owner', mark }],
      targets: null,
      capabilities: { chefPhotos: false, coaches: ['auto', 'trainer', 'chef'] },
      offer: null,
      counting: true,
    });
  });

  it('gives two Clerk users two different ids', async () => {
    const h = await harness(db);
    const a = await h.request({ method: 'GET', url: '/v1/me', headers: bearer(h.clerk.signUp().token) });
    const b = await h.request({ method: 'GET', url: '/v1/me', headers: bearer(h.clerk.signUp().token) });
    expect(a.json<{ id: string }>().id).not.toBe(b.json<{ id: string }>().id);
  });

  it('makes one row when two first calls race, and answers both with its id', async () => {
    const h = await harness(db);
    const { token, clerkUserId } = h.clerk.signUp();
    const answers = await Promise.all(
      Array.from({ length: 4 }, () => h.request({ method: 'GET', url: '/v1/me', headers: bearer(token) })),
    );
    const ids = new Set(answers.map((answer) => answer.json<{ id: string }>().id));
    expect(answers.map((answer) => answer.statusCode)).toEqual([200, 200, 200, 200]);
    expect(ids.size).toBe(1);
    expect(await rowsFor(clerkUserId)).toBe(1);
  });

  it("holds back one person's burst with 429 limit_reached and Retry-After, not anyone else", async () => {
    const h = await harness(db, { tuning: { personBurst: 2, personRefillMs: 5000 } });
    const busy = h.clerk.signUp();
    const statuses: number[] = [];
    for (let i = 0; i < 3; i += 1) {
      statuses.push((await h.request({ method: 'GET', url: '/v1/me', headers: bearer(busy.token) })).statusCode);
    }
    expect(statuses).toEqual([200, 200, 429]);
    const over = await h.request({ method: 'GET', url: '/v1/me', headers: bearer(busy.token) });
    expect(over.headers['retry-after']).toBe('5');
    expect(errorOf(over)).toMatchObject({ code: 'limit_reached', message: MESSAGES.slowDown });
    const other = h.clerk.signUp();
    expect((await h.request({ method: 'GET', url: '/v1/me', headers: bearer(other.token) })).statusCode).toBe(200);
    h.clock.now = new Date(h.clock.now.getTime() + 5000);
    expect((await h.request({ method: 'GET', url: '/v1/me', headers: bearer(busy.token) })).statusCode).toBe(200);
  });
});

describe('PUT /v1/me/name', () => {
  const GOOD: ReadonlyArray<[string, string]> = [
    ['Sam', 'Sam'],
    ['  Sam  ', 'Sam'],
    ["Sinéad O'Brien", "Sinéad O'Brien"],
    ['Seán O’Neill', 'Seán O’Neill'],
    ['Jean-Luc 2', 'Jean-Luc 2'],
    ['Zoë', 'Zoë'],
    ['Ali', 'Ali'],
    ['山田', '山田'],
    ['Café', 'Café'],
    ['x'.repeat(40), 'x'.repeat(40)],
  ];

  it.each(GOOD)('takes %j as %j', async (sent, kept) => {
    const h = await harness(db);
    const sam = await consented(h);
    const answer = await h.request({ method: 'PUT', url: '/v1/me/name', headers: sam.headers, payload: { displayName: sent } });
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toEqual({ displayName: kept });
    const me = (await h.request({ method: 'GET', url: '/v1/me', headers: sam.headers })).json<Me>();
    expect(me.displayName).toBe(kept);
    expect(h.logs.join('\n')).not.toContain(kept);
  });

  const BAD: readonly unknown[] = [
    '',
    '   ',
    'x'.repeat(41),
    'Sam\nBob',
    'Sam<script>',
    'Sam!',
    '...',
    '́Sam',
    'Sam‮',
    42,
    null,
  ];

  it.each(BAD)('refuses %j with 400 invalid_request, never repeating it', async (sent) => {
    const h = await harness(db);
    const sam = await consented(h);
    const answer = await h.request({ method: 'PUT', url: '/v1/me/name', headers: sam.headers, payload: { displayName: sent } });
    expect(answer.statusCode).toBe(400);
    expect(errorOf(answer).code).toBe('invalid_request');
    if (typeof sent === 'string' && sent.trim() !== '') expect(answer.payload).not.toContain(sent);
  });

  it('refuses a body with a field the contract does not name', async () => {
    const h = await harness(db);
    const sam = await consented(h);
    const answer = await h.request({
      method: 'PUT',
      url: '/v1/me/name',
      headers: sam.headers,
      payload: { displayName: 'Sam', weightKg: 80 },
    });
    expect(errorOf(answer).code).toBe('invalid_request');
  });
});
