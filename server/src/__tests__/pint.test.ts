// The pint button: a press always kept; never refused for the turns-a-day limit and never counted
// towards it; Auto's answer in the person's private thread to the fixed line; the hourly cap; one
// turn at a time; the group line at most once a member in 30 minutes; the next morning's follow-up.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { json } from '../automatos/__tests__/support/fake-core.js';
import { STREAM_SENTENCE } from '../chat/stream-out.js';
import { PINT_TURN_MESSAGE } from '../chat/words.js';
import { PINT_PRESSES_AN_HOUR } from '../routes/pint.js';
import { errorOf, harness, TEST_AGENTS, type Harness } from './support/harness.js';
import { consented, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { getJson, joinsNow, seasonGroup, setClock } from './support/season.js';
import { errorsIn, framesIn, textOf } from './support/streams.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

function press(h: Harness, who: Someone, tell = 'auto') {
  return h.request({ method: 'POST', url: '/v1/pint', headers: who.headers, payload: { tell } });
}

const presses = async (): Promise<number> =>
  ((await db.query('SELECT count(*)::int AS n FROM pint_presses')).rows[0] as { n: number }).n;
const pintLines = async (): Promise<number> =>
  ((await db.query("SELECT count(*)::int AS n FROM chat_events WHERE type = 'pint'")).rows[0] as { n: number }).n;
const countedTurns = async (): Promise<number> =>
  ((await db.query('SELECT count(*)::int AS n FROM coach_turns')).rows[0] as { n: number }).n;
const chatCalls = (h: Harness) => h.core.calls().filter((call) => call.url.endsWith('/api/chat'));

async function inGroup(h: Harness): Promise<Someone> {
  setClock(h, '2027-01-16T21:00:00Z');
  return (await seasonGroup(h)).sam;
}

describe('POST /v1/pint', () => {
  it("keeps the press and streams Auto's answer to the fixed line, in the person's thread with Auto", async () => {
    const h = await harness(db);
    const sam = await inGroup(h);
    const answer = await press(h, sam);
    expect(answer.statusCode).toBe(200);
    expect(textOf(framesIn(answer.payload))).toBe('Swim is fine, keep it easy.');
    expect(chatCalls(h)[0]?.body).toEqual({ message: { role: 'user', content: PINT_TURN_MESSAGE }, agentId: TEST_AGENTS.auto, endUserId: sam.id });
    expect(await presses()).toBe(1);
    expect(await pintLines()).toBe(0);
  });

  it('is never refused for the turns a day, and does not count towards them', async () => {
    const h = await harness(db, { tuning: { turnsPerDay: 1 } });
    const sam = await inGroup(h);
    await h.request({ method: 'POST', url: '/v1/coaches/auto/turns', headers: sam.headers, payload: { text: 'Hi' } });
    expect(await countedTurns()).toBe(1);
    const answer = await press(h, sam);
    expect(errorsIn(framesIn(answer.payload))).toEqual([]);
    expect(chatCalls(h)).toHaveLength(2);
    expect(await countedTurns()).toBe(1);
  });

  it(`answers past ${PINT_PRESSES_AN_HOUR} presses an hour with the fixed line, the press still kept`, async () => {
    const h = await harness(db);
    const sam = await inGroup(h);
    for (let index = 0; index < PINT_PRESSES_AN_HOUR; index += 1) expect(errorsIn(framesIn((await press(h, sam)).payload))).toEqual([]);
    const over = framesIn((await press(h, sam)).payload);
    expect(errorsIn(over)).toEqual([{ kind: 'error', message: STREAM_SENTENCE, code: 'limit_reached' }]);
    expect(over.at(-1)).toMatchObject({ type: 'end' });
    expect(await presses()).toBe(PINT_PRESSES_AN_HOUR + 1);
    expect(chatCalls(h)).toHaveLength(PINT_PRESSES_AN_HOUR);
    h.clock.now = new Date(h.clock.now.getTime() + 3_600_001);
    expect(errorsIn(framesIn((await press(h, sam)).payload))).toEqual([]);
  });

  it('keeps a press made while another turn runs, and says so in the stream', async () => {
    const h = await harness(db);
    const sam = await inGroup(h);
    await h.deps.chat.coaches.takeLease(sam.id as never, 'turn', h.clock.now, 60_000);
    const answer = await press(h, sam);
    expect(answer.statusCode).toBe(200);
    expect(errorsIn(framesIn(answer.payload))).toEqual([{ kind: 'error', message: STREAM_SENTENCE, code: 'turn_in_progress' }]);
    expect(await presses()).toBe(1);
    expect(chatCalls(h)).toHaveLength(0);
  });

  it('writes the group line at most once a member in 30 minutes, ten presses one line', async () => {
    const h = await harness(db);
    const sam = await inGroup(h);
    const bob = await joinsNow(h, sam, 'Bob');
    for (let index = 0; index < 10; index += 1) await press(h, sam, 'group');
    h.clock.now = new Date(h.clock.now.getTime() + 1000);
    await press(h, bob, 'group');
    expect(await pintLines()).toBe(2);
    h.clock.now = new Date(h.clock.now.getTime() + 30 * 60_000 + 1000);
    await press(h, sam, 'group');
    expect(await pintLines()).toBe(3);
    const chat = (await h.request({ method: 'GET', url: '/v1/groups/current/chat', headers: bob.headers })).json<{
      items: { type: string; data: { member: { displayName: string } } }[];
    }>();
    expect(chat.items.filter((item) => item.type === 'pint').map((item) => item.data.member.displayName)).toEqual(['Sam', 'Bob', 'Sam']);
  });

  it('keeps the press when Automatos is down: an e: line inside the 200', async () => {
    const h = await harness(db);
    const sam = await inGroup(h);
    h.core.answerWith(() => Promise.resolve(json(503, {})));
    const answer = await press(h, sam, 'group');
    expect(answer.statusCode).toBe(200);
    expect(errorsIn(framesIn(answer.payload))).toEqual([{ kind: 'error', message: STREAM_SENTENCE, code: 'automatos_unavailable' }]);
    expect(await presses()).toBe(1);
    expect(await pintLines()).toBe(1);
  });

  it('refuses a bad body 400 and a person in no group 404, keeping nothing', async () => {
    const h = await harness(db);
    const sam = await inGroup(h);
    expect(errorOf(await press(h, sam, 'everyone')).code).toBe('invalid_request');
    expect(errorOf(await press(h, await consented(h, 'Ana'))).code).toBe('no_group');
    expect(await presses()).toBe(0);
  });
});

describe('the next morning', () => {
  it("carries yesterday's press in Today until it is acknowledged", async () => {
    const h = await harness(db);
    const sam = await inGroup(h);
    await press(h, sam);
    const today = await getJson<{ pint: unknown }>(h, sam, '/v1/today');
    expect(today.pint).toEqual({ followUp: null, lastSevenDays: 1 });
    setClock(h, '2027-01-17T08:00:00Z');
    expect((await getJson<{ pint: unknown }>(h, sam, '/v1/today')).pint).toEqual({ followUp: { pressedAt: '2027-01-16T21:00:00.000Z' }, lastSevenDays: 1 });
    const ack = await h.request({ method: 'DELETE', url: '/v1/pint/follow-up', headers: sam.headers });
    expect(ack.statusCode).toBe(204);
    expect((await getJson<{ pint: unknown }>(h, sam, '/v1/today')).pint).toEqual({ followUp: null, lastSevenDays: 1 });
    expect((await h.request({ method: 'DELETE', url: '/v1/pint/follow-up', headers: sam.headers })).statusCode).toBe(204);
  });
});
