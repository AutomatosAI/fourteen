// The rooms' channel (live/channel.ts, listener.ts, index.ts): listened to only when there is somewhere to
// hand a room's id, on the one connection; a payload that is not a room's id is dropped; the chat's hub
// never hears of a room, and the rooms' hears that something changed in a group.

import { EventEmitter } from 'node:events';

import { describe, expect, it } from 'vitest';

import { createLogger } from '../../logger.js';
import { handlersOf } from '../index.js';
import { pgListener, type ListenClient, type ListenHandlers } from '../listener.js';

const ROOM = '11111111-1111-4111-8111-111111111111';
const GROUP = '22222222-2222-4222-8222-222222222222';

async function listening(handlers: ListenHandlers): Promise<Readonly<{ queries: string[]; says: (channel: string, payload?: string) => void; stop: () => Promise<void> }>> {
  const emitter = new EventEmitter();
  const queries: string[] = [];
  const client: ListenClient = {
    connect: () => Promise.resolve(),
    query: (text) => Promise.resolve(queries.push(text)),
    end: () => Promise.resolve(),
    on: (event, handler) => emitter.on(event, handler as (value: unknown) => void),
  };
  const listener = pgListener({ log: createLogger(() => undefined), newClient: () => client });
  listener.start(handlers);
  await new Promise((resolve) => setImmediate(resolve));
  return { queries, says: (channel, payload) => emitter.emit('notification', { channel, payload }), stop: listener.stop };
}

function hubs() {
  const heard: string[] = [];
  const none = { open: () => () => undefined, stop: () => undefined, size: () => 0 };
  const hub = { ...none, notice: (notice: { kind: string; groupId: string }) => heard.push(`chat ${notice.kind} ${notice.groupId}`), back: () => heard.push('chat back') };
  const rooms = { ...none, room: (id: string) => heard.push(`room ${id}`), group: (id: string) => heard.push(`rooms ${id}`), back: () => heard.push('rooms back') };
  return { heard, handlers: handlersOf({ hub, rooms }) };
}

describe('the rooms’ channel', () => {
  it('is listened to beside the chat’s two, and hands a room’s id to the rooms’ hub alone', async () => {
    const { heard, handlers } = hubs();
    const on = await listening(handlers);
    expect(on.queries).toEqual(['LISTEN fourteen_chat', 'LISTEN fourteen_chat_answering', 'LISTEN fourteen_together']);
    on.says('fourteen_together', ROOM);
    on.says('fourteen_together', 'Tom is on move 6');
    on.says('fourteen_together');
    on.says('fourteen_chat', GROUP);
    on.says('fourteen_chat_answering', `${GROUP} chef on`);
    expect(heard).toEqual([`room ${ROOM}`, `chat changed ${GROUP}`, `rooms ${GROUP}`, `chat answering ${GROUP}`]);
    handlers.back();
    expect(heard.slice(4)).toEqual(['chat back', 'rooms back']);
    await on.stop();
  });

  it('is not listened to when nobody would hear it', async () => {
    const on = await listening({ notice: () => undefined, back: () => undefined });
    expect(on.queries).toHaveLength(2);
    on.says('fourteen_together', ROOM);
    await on.stop();
  });
});
