// The pint button's bounds (docs/api.md, "The pint button"): Auto answers at most
// PINT_ANSWERS_A_DAY of a member's presses in any 24 hours, and at most PINT_PRESSES_KEPT_AN_HOUR
// presses a member are kept in any hour: past that a press makes no row, no line and no push. Both
// answer in the stream with limit_reached, then end. An ordinary press is unchanged.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { STREAM_SENTENCE } from '../chat/stream-out.js';
import * as pint from '../routes/pint.js';
import { pushedTo, putToken, tokenFor } from './support/actions.js';
import { harness, type Harness } from './support/harness.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './support/season.js';
import { errorsIn, framesIn, textOf } from './support/streams.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

/** The contract's numbers ("The pint button"), held to the route's constants below. */
const PINT_PRESSES_AN_HOUR = 6;
const PINT_ANSWERS_A_DAY = 24;
const PINT_PRESSES_KEPT_AN_HOUR = 30;
const MINUTE_MS = 60_000;
/** Four presses an hour stay under the hourly cap, so only the day's bound can refuse one. */
const PRESSES_APART_MS = 15 * MINUTE_MS;
const LIMIT = [{ kind: 'error', message: STREAM_SENTENCE, code: 'limit_reached' }];

function press(h: Harness, who: Someone, tell = 'auto') {
  return h.request({ method: 'POST', url: '/v1/pint', headers: who.headers, payload: { tell } });
}

const count = async (sql: string): Promise<number> => ((await db.query(sql)).rows[0] as { n: number }).n;
const presses = (): Promise<number> => count('SELECT count(*)::int AS n FROM pint_presses');
const pintLines = (): Promise<number> => count("SELECT count(*)::int AS n FROM chat_events WHERE type = 'pint'");
const chatCalls = (h: Harness) => h.core.calls().filter((call) => call.url.endsWith('/api/chat'));
const later = (h: Harness, ms: number): void => {
  h.clock.now = new Date(h.clock.now.getTime() + ms);
};

async function inGroup(h: Harness): Promise<Someone> {
  setClock(h, '2027-01-16T21:00:00Z');
  return (await seasonGroup(h)).sam;
}

describe('the pint button, bounded', () => {
  it("holds the contract's numbers", () => {
    expect([pint.PINT_PRESSES_AN_HOUR, pint.PINT_ANSWERS_A_DAY, pint.PINT_PRESSES_KEPT_AN_HOUR]).toEqual([
      PINT_PRESSES_AN_HOUR,
      PINT_ANSWERS_A_DAY,
      PINT_PRESSES_KEPT_AN_HOUR,
    ]);
  });

  it('answers an ordinary press as before: kept, answered, no limit', async () => {
    const h = await harness(db);
    const sam = await inGroup(h);
    const frames = framesIn((await press(h, sam)).payload);
    expect(errorsIn(frames)).toEqual([]);
    expect(textOf(frames)).toBe('Swim is fine, keep it easy.');
    expect(await presses()).toBe(1);
    expect(await count('SELECT count(*)::int AS n FROM pint_presses WHERE answered')).toBe(1);
  });

  it(`answers at most ${String(PINT_ANSWERS_A_DAY)} presses a member in any 24 hours, the press past it still kept`, async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const sam = await inGroup(h);
    for (let index = 0; index < PINT_ANSWERS_A_DAY; index += 1) {
      expect(errorsIn(framesIn((await press(h, sam)).payload))).toEqual([]);
      later(h, PRESSES_APART_MS);
    }
    const over = framesIn((await press(h, sam)).payload);
    expect(errorsIn(over)).toEqual(LIMIT);
    expect(over.at(-1)).toMatchObject({ type: 'end' });
    expect(chatCalls(h)).toHaveLength(PINT_ANSWERS_A_DAY);
    expect(await presses()).toBe(PINT_ANSWERS_A_DAY + 1);
    setClock(h, new Date(Date.parse('2027-01-16T21:00:00Z') + 24 * 60 * MINUTE_MS + 1000).toISOString());
    expect(errorsIn(framesIn((await press(h, sam)).payload))).toEqual([]);
    expect(chatCalls(h)).toHaveLength(PINT_ANSWERS_A_DAY + 1);
  });

  it(`keeps at most ${String(PINT_PRESSES_KEPT_AN_HOUR)} presses a member in an hour: past it no row, no line, no push`, async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const sam = await inGroup(h);
    const bob = await joinsNow(h, sam, 'Bob');
    expect((await putToken(h, bob, tokenFor('bob'))).statusCode).toBe(204);
    for (let index = 0; index < PINT_PRESSES_KEPT_AN_HOUR - 1; index += 1) await press(h, sam, 'group');
    later(h, 31 * MINUTE_MS);
    await press(h, sam, 'auto');
    expect(await presses()).toBe(PINT_PRESSES_KEPT_AN_HOUR);
    await h.idle();
    const pushed = pushedTo(h, tokenFor('bob')).length;
    const lines = await pintLines();
    later(h, MINUTE_MS);
    const over = framesIn((await press(h, sam, 'group')).payload);
    await h.idle();
    expect(errorsIn(over)).toEqual(LIMIT);
    expect(over.at(-1)).toMatchObject({ type: 'end' });
    expect(await presses()).toBe(PINT_PRESSES_KEPT_AN_HOUR);
    expect(await pintLines()).toBe(lines);
    expect(pushedTo(h, tokenFor('bob'))).toHaveLength(pushed);
    expect(chatCalls(h)).toHaveLength(PINT_PRESSES_AN_HOUR);
    later(h, 30 * MINUTE_MS);
    expect((await press(h, sam, 'group')).statusCode).toBe(200);
    expect(await presses()).toBe(PINT_PRESSES_KEPT_AN_HOUR + 1);
    expect(await pintLines()).toBe(lines + 1);
  });
});
