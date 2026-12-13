// GET /v1/me: finds or makes the person for the session's Clerk user, answers { id } (never the
// Clerk user id), makes exactly one row when two first calls race, and limits each person.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PERSON_ID_PATTERN } from '../people/ids.js';
import { MESSAGES } from '../strings.js';
import { bearer, errorOf, harness } from './support/harness.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const rowsFor = async (clerkUserId: string): Promise<number> =>
  (await db.query('SELECT id FROM people WHERE clerk_user_id = $1', [clerkUserId])).rows.length;

describe('GET /v1/me', () => {
  it('makes the person on the first call and answers the same id after', async () => {
    const h = await harness(db);
    const { token, clerkUserId } = h.clerk.signUp();
    const first = await h.request({ method: 'GET', url: '/v1/me', headers: bearer(token) });
    const second = await h.request({ method: 'GET', url: '/v1/me', headers: bearer(token) });
    const id = first.json<{ id: string }>().id;
    expect(id).toMatch(PERSON_ID_PATTERN);
    expect(second.json()).toEqual({ id });
    expect(first.payload).not.toContain(clerkUserId);
    expect(await rowsFor(clerkUserId)).toBe(1);
    expect(h.logs.filter((line) => line.includes('"event":"person.created"'))).toHaveLength(1);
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
