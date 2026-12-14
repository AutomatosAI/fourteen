// POST /v1/coaches/{coach}/turns: a private turn with one coach. What is sent to Automatos (the
// person's words and the coach's agent, nothing about the group), what reaches the app (only the
// frames the contract lists, errors as one fixed sentence), the conversation kept, the limits
// (one turn at a time, the turns a day), and Automatos down before and during the stream.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { json, type RecordedCall } from '../automatos/__tests__/support/fake-core.js';
import { STREAM_SENTENCE } from '../chat/stream-out.js';
import { errorOf, harness, TEST_AGENTS, TEST_SERVER_KEY, type Harness } from './support/harness.js';
import { consented, inviteCodeIn, joined, startGroup, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { dataTypes, errorsIn, framesIn, hangingStream, manualTimers, textOf } from './support/streams.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const TEXT = 'Sore knee after MARK-WORDS. Swim instead?';

function turn(h: Harness, who: Someone, coach = 'trainer', payload: object = { text: TEXT }) {
  return h.request({ method: 'POST', url: `/v1/coaches/${coach}/turns`, headers: who.headers, payload });
}

const chatCalls = (h: Harness): RecordedCall[] => h.core.calls().filter((call) => call.url.endsWith('/api/chat'));

async function whenWaiting(made: () => number, count: number): Promise<void> {
  for (let tries = 0; tries < 1000 && made() < count; tries += 1) await new Promise((resolve) => setImmediate(resolve));
}

describe('a private turn', () => {
  it("sends the person's words to the coach's agent, and nothing about their group", async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    const group = await startGroup(h, sam);
    await joined(h, await consented(h, 'Bobby'), inviteCodeIn(group));
    const answer = await turn(h, sam);
    expect(answer.statusCode).toBe(200);
    expect(answer.headers['content-type']).toBe('text/plain; charset=utf-8');
    const [call] = chatCalls(h);
    expect(call?.body).toEqual({ message: { role: 'user', content: TEXT }, agentId: TEST_AGENTS.trainer, endUserId: sam.id });
    expect(call?.headers.authorization).toBe(`Bearer ${TEST_SERVER_KEY}`);
    const sent = JSON.stringify(call?.body);
    for (const word of ['Bobby', 'Sunday League', 'appContext', group.id, 'Last place']) expect(sent).not.toContain(word);
  });

  it('relays only text, withdraw, the fixed error and end: never reasoning, a tool, usage or an Automatos id', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    const answer = await turn(h, sam);
    const frames = framesIn(answer.payload);
    expect(textOf(frames)).toBe('Swim is fine, keep it easy.');
    expect(dataTypes(frames)).toEqual(['withdraw', 'end']);
    expect(frames.at(-1)).toEqual({ kind: 'data', type: 'end', data: { replyId: h.core.world.replies.get(sam.id)?.[0] } });
    expect(h.core.world.replies.get(sam.id)?.[0]).toMatch(/^[0-9a-f-]{36}$/);
    for (const word of ['thinking', 'workspace_search', 'promptTokens', 'internal', 'chat-', 'finishReason', 'memory']) {
      expect(answer.payload).not.toContain(word);
    }
  });

  it("keeps the conversation, so the next turn continues it, and each coach's apart", async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    await turn(h, sam);
    await turn(h, sam);
    await turn(h, sam, 'chef');
    const [first, second, third] = chatCalls(h).map((call) => call.body as { id?: string });
    expect(first?.id).toBeUndefined();
    expect(second?.id).toMatch(/^chat-/);
    expect(third?.id).toBeUndefined();
    h.core.world.chatLines = () => ['d:{"type":"chat-id","chatId":"chat-new-one"}', '0:"Hi."'];
    await turn(h, sam);
    await turn(h, sam);
    expect((chatCalls(h).at(-1)?.body as { id?: string }).id).toBe('chat-new-one');
  });

  it('answers any error frame with the one fixed sentence, passing on only a known code', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    h.core.world.chatLines = () => [
      'e:{"message":"MARK-CORE provider said no","code":"provider_failed"}',
      'e:{"message":"MARK-CORE internal","code":"MARK-CODE"}',
      'e:"MARK-CORE bare"',
    ];
    const answer = await turn(h, sam);
    expect(errorsIn(framesIn(answer.payload))).toEqual([
      { kind: 'error', message: STREAM_SENTENCE, code: 'provider_failed' },
      { kind: 'error', message: STREAM_SENTENCE, code: 'turn_failed' },
      { kind: 'error', message: STREAM_SENTENCE, code: 'turn_failed' },
    ]);
    expect(answer.payload).not.toContain('MARK');
    expect(h.logs.join('\n')).not.toContain('MARK');
  });

  it('refuses an unknown coach, an empty or long text and any other field, 400, without calling Automatos', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    for (const [coach, payload] of [
      ['physio', { text: 'Hi' }],
      ['trainer', { text: '   ' }],
      ['trainer', { text: 'x'.repeat(2001) }],
      ['trainer', { text: 'Hi', bodyLine: 'Slept badly' }],
      ['trainer', {}],
    ] as const) {
      expect(errorOf(await turn(h, sam, coach, payload)).code).toBe('invalid_request');
    }
    expect((await turn(h, sam, 'auto', { text: 'x'.repeat(2000) })).statusCode).toBe(200);
    expect(chatCalls(h)).toHaveLength(1);
  });

  it('logs the turn by its coach and person, never a word of it', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    await turn(h, sam);
    const written = h.logs.join('\n');
    expect(written).not.toContain('MARK-WORDS');
    expect(written).not.toContain('Swim is fine');
    expect(h.logs.map((line) => JSON.parse(line) as Record<string, unknown>).find((line) => line.event === 'coach.turn')).toMatchObject({
      coach: 'trainer',
      person: sam.id,
    });
  });
});

describe('the limits on turns', () => {
  it('runs one turn at a time for a person: another is 409 turn_in_progress', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    await h.deps.chat.coaches.takeLease(sam.id as never, 'turn', h.clock.now, 60_000);
    expect(errorOf(await turn(h, sam)).code).toBe('turn_in_progress');
    h.clock.now = new Date(h.clock.now.getTime() + 61_000);
    expect((await turn(h, sam)).statusCode).toBe(200);
  });

  it('counts CHAT_TURNS_PER_DAY turns in any 24 hours, with Retry-After until the oldest is a day old', async () => {
    const h = await harness(db, { tuning: { turnsPerDay: 2 } });
    const sam = await consented(h, 'Sam');
    expect((await turn(h, sam)).statusCode).toBe(200);
    h.clock.now = new Date(h.clock.now.getTime() + 3_600_000);
    expect((await turn(h, sam)).statusCode).toBe(200);
    const third = await turn(h, sam);
    expect(third.statusCode).toBe(429);
    expect(errorOf(third).code).toBe('limit_reached');
    expect(third.headers['retry-after']).toBe(String(23 * 3600));
    h.clock.now = new Date(h.clock.now.getTime() + 23 * 3_600_000 + 1000);
    expect((await turn(h, sam)).statusCode).toBe(200);
  });

  it('does not count a turn Automatos refused: 502 automatos_unavailable, or 503 automatos_busy when it is over its limit', async () => {
    const h = await harness(db, { tuning: { turnsPerDay: 1 } });
    const sam = await consented(h, 'Sam');
    h.core.answerWith(() => Promise.resolve(json(500, { detail: 'MARK-CORE' })));
    const down = await turn(h, sam);
    expect(down.statusCode).toBe(502);
    expect(errorOf(down).code).toBe('automatos_unavailable');
    h.core.answerWith(() =>
      Promise.resolve(new Response('{}', { status: 429, headers: { 'retry-after': '17', 'content-type': 'application/json' } })),
    );
    const busy = await turn(h, sam);
    expect(busy.statusCode).toBe(503);
    expect(errorOf(busy).code).toBe('automatos_busy');
    expect(busy.headers['retry-after']).toBe('17');
    h.core.answerAsCore();
    expect((await turn(h, sam)).statusCode).toBe(200);
  });
});

describe('a stream Automatos stops sending', () => {
  it('ends with the automatos_unavailable line and end once its wait is up, and frees the turn', async () => {
    const timers = manualTimers();
    const h = await harness(db, { timers });
    const sam = await consented(h, 'Sam');
    h.core.answerWith(() => Promise.resolve(hangingStream(['0:"Half a "'])));
    const pending = turn(h, sam);
    await whenWaiting(timers.made, 2);
    timers.fireAll();
    const answer = await pending;
    const frames = framesIn(answer.payload);
    expect(textOf(frames)).toBe('Half a ');
    expect(errorsIn(frames)).toEqual([{ kind: 'error', message: STREAM_SENTENCE, code: 'automatos_unavailable' }]);
    expect(frames.at(-1)).toMatchObject({ type: 'end' });
    h.core.answerAsCore();
    expect((await turn(h, sam)).statusCode).toBe(200);
  });
});
