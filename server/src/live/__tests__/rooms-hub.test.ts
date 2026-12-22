// The rooms' hub (live/rooms-hub.ts), on fake timers and a fake audience: a stream says `changed` only when
// what its reader sees is different; it ends for who may not see the room, who left it, and when it is over;
// one read of a room at a time; two a person; 15 minutes at most; stop.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createLogger } from '../../logger.js';
import { COALESCE_MS, KEEP_MS, KEEP_TEXT, STREAM_MOST_MS } from '../hub.js';
import { createRoomsHub, type RoomReader, type RoomsHub } from '../rooms-hub.js';

const CHANGED = 'event: changed\ndata: {}\n\n';

type FakeSink = { text: string; ended: boolean; write: (text: string) => void; end: () => void };
function sink(): FakeSink {
  const made: FakeSink = { text: '', ended: false, write: (text) => (made.text += text), end: () => (made.ended = true) };
  return made;
}

type World = { readers: Map<string, RoomReader>; reads: string[][]; failing: boolean; logs: string[]; hold: Promise<void> };
const sees = (print: string, part: Partial<RoomReader> = {}): RoomReader => ({ inIt: true, over: false, print, ...part });

function setUp(): Readonly<{ hub: RoomsHub; world: World }> {
  const world: World = { readers: new Map([['ana', sees('1')], ['bob', sees('1')]]), reads: [], failing: false, logs: [], hold: Promise.resolve() };
  const hub = createRoomsHub({
    audience: {
      readersOf: async (_roomId, personIds) => {
        world.reads.push([...personIds]);
        const found = new Map([...world.readers].filter(([id]) => personIds.includes(id)));
        await world.hold;
        if (world.failing) throw new Error('down');
        return found;
      },
    },
    log: createLogger((line) => world.logs.push(line)),
  });
  return { hub, world };
}

const opened = (hub: RoomsHub, personId: string, part: Partial<{ roomId: string; inIt: boolean; print: string }> = {}): FakeSink => {
  const made = sink();
  hub.open({ personId, groupId: 'group', roomId: 'room', inIt: true, print: '1', ...part }, made);
  return made;
};
const wake = (): Promise<unknown> => vi.advanceTimersByTimeAsync(COALESCE_MS + 1);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the rooms’ hub', () => {
  it('says `changed` on opening, reads the room once for what it missed, and says nothing more for the same', async () => {
    const { hub, world } = setUp();
    const ana = opened(hub, 'ana');
    expect(ana.text).toBe(CHANGED);
    await wake();
    expect([world.reads, ana.text]).toEqual([[['ana']], CHANGED]);
    world.readers.set('ana', sees('2'));
    for (let count = 0; count < 5; count += 1) hub.room('room');
    await wake();
    expect([world.reads.length, ana.text]).toEqual([2, CHANGED + CHANGED]);
  });

  it('tells only those for whom something changed', async () => {
    const { hub, world } = setUp();
    const [ana, bob] = [opened(hub, 'ana'), opened(hub, 'bob')];
    await wake();
    world.readers.set('ana', sees('2'));
    hub.room('room');
    await wake();
    expect([ana.text, bob.text]).toEqual([CHANGED + CHANGED, CHANGED]);
  });

  it('closes, telling nothing, a stream whose reader may not see the room, or was in it and is not', async () => {
    const { hub, world } = setUp();
    const [ana, bob, cat] = [opened(hub, 'ana'), opened(hub, 'bob'), opened(hub, 'cat', { inIt: false })];
    world.readers = new Map([['bob', sees('2', { inIt: false })], ['cat', sees('1', { inIt: false })]]);
    hub.group('elsewhere');
    hub.group('group');
    await wake();
    expect([ana, bob, cat].map((one) => [one.text, one.ended])).toEqual([[CHANGED, true], [CHANGED, true], [CHANGED, false]]);
    world.readers.set('cat', sees('2'));
    hub.room('room');
    await wake();
    world.readers.set('cat', sees('3', { inIt: false })); // joined, then left
    hub.room('room');
    await wake();
    expect([cat.text, cat.ended]).toEqual([CHANGED + CHANGED, true]);
    expect(hub.size()).toBe(0);
  });

  it('says `changed` a last time when the room is over, then closes', async () => {
    const { hub, world } = setUp();
    const ana = opened(hub, 'ana');
    world.readers.set('ana', sees('1', { over: true }));
    hub.room('room');
    await wake();
    expect([ana.text, ana.ended]).toEqual([CHANGED + CHANGED, true]);
  });

  it('never reads one room twice at once: news during a read is read after it', async () => {
    const { hub, world } = setUp();
    let release = (): void => undefined;
    const ana = opened(hub, 'ana');
    await wake();
    world.hold = new Promise((resolve) => (release = resolve));
    world.readers.set('ana', sees('2'));
    hub.room('room');
    await wake();
    world.readers.set('ana', sees('3'));
    hub.room('room');
    await wake();
    expect(world.reads).toHaveLength(2);
    world.hold = Promise.resolve();
    release();
    await wake();
    expect([world.reads.length, ana.text]).toEqual([3, CHANGED + CHANGED + CHANGED]);
  });

  it('closes a room’s streams, telling nothing, when it cannot be read; the log holds no id of theirs', async () => {
    const { hub, world } = setUp();
    const [ana, other] = [opened(hub, 'ana'), opened(hub, 'bob', { roomId: 'other' })];
    await wake();
    world.failing = true;
    hub.room('room');
    await wake();
    expect([ana.text, ana.ended, other.ended]).toEqual([CHANGED, true, false]);
    expect(world.logs.join('\n')).toContain('"event":"live.failed"');
    expect(world.logs.join('\n')).not.toContain('ana');
  });

  it('keeps two a person, the oldest going; each says it is alive every 20 seconds and ends after 15 minutes', async () => {
    const { hub } = setUp();
    const [first, second, third] = [opened(hub, 'ana'), opened(hub, 'ana', { roomId: 'other' }), opened(hub, 'ana')];
    expect([first.ended, second.ended, third.ended]).toEqual([true, false, false]);
    await vi.advanceTimersByTimeAsync(KEEP_MS);
    expect(third.text).toBe(CHANGED + KEEP_TEXT);
    await vi.advanceTimersByTimeAsync(STREAM_MOST_MS - KEEP_MS - 1);
    expect(third.ended).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect([second.ended, third.ended, hub.size(), vi.getTimerCount()]).toEqual([true, true, 0, 0]);
  });

  it('reads every room again when the listener is back; closes all, and opens none, once stopped', async () => {
    const { hub, world } = setUp();
    const ana = opened(hub, 'ana');
    await wake();
    world.readers.set('ana', sees('2'));
    hub.back();
    await wake();
    expect(ana.text).toBe(CHANGED + CHANGED);
    hub.room('room');
    hub.stop();
    expect([ana.ended, hub.size(), vi.getTimerCount()]).toEqual([true, 0, 0]);
    expect(opened(hub, 'bob')).toMatchObject({ text: '', ended: true });
  });
});
