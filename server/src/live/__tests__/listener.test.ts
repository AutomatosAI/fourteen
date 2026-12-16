// The one LISTEN connection (live/listener.ts) over a fake pg client: it LISTENs on both channels,
// hands on only what it can read, and when the connection fails or ends it waits (1 s, then 2 s,
// …, 30 s at most), connects again on a new client and tells the hub it is back. stop() ends the
// client and every wait. A real pg.Client on a real Postgres is the image boot check's
// (server/scripts/smoke-image.sh): PGlite has no socket.

import { EventEmitter } from 'node:events';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createLogger } from '../../logger.js';
import type { Notice } from '../channel.js';
import { pgListener, PING_MS, RECONNECT_FIRST_MS, RECONNECT_MOST_MS, waitBefore, type ListenClient } from '../listener.js';

const G1 = '11111111-1111-4111-8111-111111111111';

type FakeClient = ListenClient & { queries: string[]; ended: boolean; emitter: EventEmitter };

function fakeClients(failConnect: () => boolean) {
  const made: FakeClient[] = [];
  const newClient = (): ListenClient => {
    const emitter = new EventEmitter();
    const client: FakeClient = {
      queries: [],
      ended: false,
      emitter,
      connect: () => (failConnect() ? Promise.reject(new Error('refused')) : Promise.resolve()),
      query: (text: string) => {
        client.queries.push(text);
        return Promise.resolve({});
      },
      end: () => {
        client.ended = true;
        return Promise.resolve();
      },
      on: (event, handler) => emitter.on(event, handler as (value: unknown) => void),
    };
    made.push(client);
    return client;
  };
  return { made, newClient };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the live listener', () => {
  it('waits 1 s, doubled after each failure, 30 s at most', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((attempt) => waitBefore(attempt))).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000]);
    expect(RECONNECT_FIRST_MS).toBe(1000);
    expect(RECONNECT_MOST_MS).toBe(30_000);
  });

  it('listens on both channels and hands on only the notifications it can read', async () => {
    const { made, newClient } = fakeClients(() => false);
    const logs: string[] = [];
    const notices: Notice[] = [];
    const listener = pgListener({ log: createLogger((line) => logs.push(line)), newClient });
    listener.start({ notice: (notice) => notices.push(notice), back: () => undefined });
    await vi.advanceTimersByTimeAsync(0);
    const [client] = made;
    expect(client?.queries).toEqual(['LISTEN fourteen_chat', 'LISTEN fourteen_chat_answering']);
    client?.emitter.emit('notification', { channel: 'fourteen_chat', payload: G1 });
    client?.emitter.emit('notification', { channel: 'fourteen_chat', payload: 'not a group' });
    client?.emitter.emit('notification', { channel: 'fourteen_chat_answering', payload: `${G1} chef on` });
    client?.emitter.emit('notification', { channel: 'fourteen_chat_answering', payload: `${G1} someone on` });
    client?.emitter.emit('notification', { channel: 'elsewhere', payload: G1 });
    expect(notices).toEqual([
      { kind: 'changed', groupId: G1 },
      { kind: 'answering', groupId: G1, coach: 'chef', on: true },
    ]);
    expect(logs.join('\n')).toContain('"event":"live.listening"');
    await listener.stop();
    expect(client?.ended).toBe(true);
  });

  it('connects again after a wait when the connection is lost, and says it is back', async () => {
    let failures = 0;
    const { made, newClient } = fakeClients(() => failures-- > 0);
    let back = 0;
    const listener = pgListener({ log: createLogger(() => undefined), newClient });
    listener.start({ notice: () => undefined, back: () => (back += 1) });
    await vi.advanceTimersByTimeAsync(0);
    failures = 1;
    made[0]?.emitter.emit('error', new Error('connection reset'));
    expect(made[0]?.ended).toBe(true);
    await vi.advanceTimersByTimeAsync(RECONNECT_FIRST_MS);
    expect(made).toHaveLength(2); // refused: the next waits twice as long
    expect(back).toBe(0);
    await vi.advanceTimersByTimeAsync(RECONNECT_FIRST_MS * 2);
    expect(made).toHaveLength(3);
    expect(made[2]?.queries).toHaveLength(2);
    expect(back).toBe(1);
    await listener.stop();
  });

  it('asks the connection every 30 s whether it is alive: no answer is a lost connection', async () => {
    const { made, newClient } = fakeClients(() => false);
    const listener = pgListener({ log: createLogger(() => undefined), newClient });
    let back = 0;
    listener.start({ notice: () => undefined, back: () => (back += 1) });
    await vi.advanceTimersByTimeAsync(PING_MS);
    expect(made[0]?.queries.at(-1)).toBe('SELECT 1');
    expect(made).toHaveLength(1);
    const [first] = made;
    if (first === undefined) throw new Error('No client was made.');
    Object.assign(first, { query: () => Promise.reject(new Error('Query read timeout')) });
    await vi.advanceTimersByTimeAsync(PING_MS + RECONNECT_FIRST_MS);
    expect(first.ended).toBe(true);
    expect(made).toHaveLength(2);
    expect(back).toBe(1);
    await listener.stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stops: no wait is left, and no client is made after', async () => {
    const { made, newClient } = fakeClients(() => true);
    const listener = pgListener({ log: createLogger(() => undefined), newClient });
    listener.start({ notice: () => undefined, back: () => undefined });
    await vi.advanceTimersByTimeAsync(0);
    await listener.stop();
    await vi.advanceTimersByTimeAsync(RECONNECT_MOST_MS);
    expect(made).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
