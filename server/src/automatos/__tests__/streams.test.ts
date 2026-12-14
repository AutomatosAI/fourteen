// A core stream as the server reads it: only the frames it relays (a reasoning, tool or usage frame
// never comes through), an error's code from a fixed list, and the three time limits driven by a
// test's own waits (no real timer): the first frame, between frames, in all.

import { describe, expect, it } from 'vitest';

import { hangingStream, manualTimers } from '../../__tests__/support/streams.js';
import type { PersonId } from '../../people/ids.js';
import { linesOf } from '../lines.js';
import { frameOf, framesOf } from '../relay.js';
import { AutomatosError, createAutomatos, type RelayFrame } from '../index.js';
import { fakeCore } from './support/fake-core.js';
import { DROPPED_LINES, streamOf } from './support/fake-world.js';

const PERSON = 'fourteen:AbCdEfGhIjKlMnOpQrStUvWx' as PersonId;
const AGENT = '5b0c9a3e-1f2d-4c6b-9e8a-7d6c5b4a3f21';

async function all(frames: AsyncIterable<RelayFrame>): Promise<RelayFrame[]> {
  const out: RelayFrame[] = [];
  for await (const frame of frames) out.push(frame);
  return out;
}

async function* lines(...items: string[]): AsyncGenerator<string> {
  for (const item of items) yield await Promise.resolve(item);
}

async function whenWaiting(made: () => number, count: number): Promise<void> {
  for (let tries = 0; tries < 1000 && made() < count; tries += 1) await new Promise((resolve) => setImmediate(resolve));
}

describe('the frames the server relays', () => {
  it('reads text, withdraw, a room turn, its end and a conversation id, and drops every other line', async () => {
    const frames = await all(
      framesOf(
        lines(
          ...DROPPED_LINES,
          '0:"Hi"',
          '0:""',
          'd:{"type":"narration","data":{"text":"Looking."}}',
          `d:{"type":"room-turn","data":{"agentId":"${AGENT}"}}`,
          `d:{"type":"room-turn-withdraw","data":{"agentId":"${AGENT}","text":"Draft"}}`,
          `d:{"type":"room-turn-end","data":{"agentId":"${AGENT}","messageId":null}}`,
          'd:{"type":"chat-id","chatId":"chat-1"}',
          'd:not json',
          'x:"unknown"',
          'no colon',
        ),
      ),
    );
    expect(frames).toEqual([
      { kind: 'text', text: 'Hi' },
      { kind: 'withdraw', text: 'Looking.', agentId: null },
      { kind: 'turn', agentId: AGENT },
      { kind: 'withdraw', text: 'Draft', agentId: AGENT },
      { kind: 'turn-end', agentId: AGENT, messageId: null },
      { kind: 'chat-id', chatId: 'chat-1', messageId: null },
    ]);
  });

  it('keeps only a known error code, never the message', () => {
    expect(frameOf('e:{"message":"MARK","code":"room_busy"}')).toEqual({ kind: 'error', code: 'room_busy' });
    expect(frameOf('e:{"message":"MARK","code":"room_asker_left"}')).toEqual({ kind: 'error', code: 'turn_failed' });
    expect(frameOf('e:{"message":"MARK"}')).toEqual({ kind: 'error', code: 'turn_failed' });
  });
});

describe('the time limits', () => {
  const limits = { firstMs: 30_000, idleMs: 60_000, totalMs: 180_000 };

  it('gives up on a stream that sends nothing, as a timeout', async () => {
    const timers = manualTimers();
    const body = hangingStream([]).body as ReadableStream<Uint8Array>;
    const reading = all(framesOf(linesOf(body, { limits, timers, now: () => 0, status: 200 })));
    await whenWaiting(timers.made, 1);
    timers.fireAll();
    await expect(reading).rejects.toMatchObject({ kind: 'timeout', status: 200 });
  });

  it('gives up when the whole stream runs past its total', async () => {
    let now = 0;
    const timers = manualTimers();
    const body = hangingStream(['0:"a"']).body as ReadableStream<Uint8Array>;
    const reading = all(framesOf(linesOf(body, { limits, timers, now: () => now, status: 200 })));
    await whenWaiting(timers.made, 2);
    now = 200_000;
    timers.fireAll();
    await expect(reading).rejects.toBeInstanceOf(AutomatosError);
  });

  it('refuses a line far longer than any frame, and reads a last line with no line end', async () => {
    const long = new Response(`0:"${'x'.repeat(300 * 1024)}`).body as ReadableStream<Uint8Array>;
    const timers = manualTimers();
    await expect(all(framesOf(linesOf(long, { limits, timers, now: () => 0, status: 200 })))).rejects.toMatchObject({ kind: 'unreadable' });
    const last = new Response('0:"a"\n0:"b"').body as ReadableStream<Uint8Array>;
    expect(await all(framesOf(linesOf(last, { limits, timers, now: () => 0, status: 200 })))).toHaveLength(2);
  });

  it('turns a body that breaks into a network failure', async () => {
    const broken = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new Error('MARK reset'));
      },
    });
    await expect(all(framesOf(linesOf(broken, { limits, timers: manualTimers(), now: () => 0, status: 200 })))).rejects.toMatchObject({
      kind: 'network',
    });
  });
});

describe('a private turn through the client', () => {
  it('opens the stream with the agent, the person and the conversation, and reads its frames', async () => {
    const core = fakeCore();
    core.answerWith(() => Promise.resolve(streamOf(['0:"Hi"', ...DROPPED_LINES])));
    const automatos = createAutomatos({ apiUrl: 'https://api.automatos.test', serverKey: 'k', retentionDays: 1, fetch: core.fetch });
    const frames = await all(await automatos.privateTurn({ agentId: AGENT, personId: PERSON, text: 'Hello', chatId: 'chat-1' }));
    expect(frames).toEqual([{ kind: 'text', text: 'Hi' }]);
    expect(core.calls()[0]?.body).toEqual({ id: 'chat-1', message: { role: 'user', content: 'Hello' }, agentId: AGENT, endUserId: PERSON });
  });

  it('refuses a room stream whose message id is missing, as unreadable', async () => {
    const core = fakeCore();
    core.answerWith(() => Promise.resolve(streamOf(['0:"Hi"'])));
    const automatos = createAutomatos({ apiUrl: 'https://api.automatos.test', serverKey: 'k', retentionDays: 1, fetch: core.fetch });
    const post = { personId: PERSON, content: 'x', mentions: [], replyTo: null, appContext: null };
    await expect(automatos.postRoomMessage('room-1', post)).rejects.toMatchObject({ kind: 'unreadable' });
  });
});
