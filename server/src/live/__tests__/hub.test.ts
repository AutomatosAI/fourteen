// The live chat's hub (live/hub.ts), on fake timers and a fake audience: what each stream is told
// and when; one read of the audience per group per wake; a stream whose person left or is deleting
// closed and never told; a burst as one `changed`; the keep-alive, 15 minutes at most, two a
// person; `answering` on opening only while it is fresh; the listener coming back; stop.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createLogger } from '../../logger.js';
import type { Notice } from '../channel.js';
import { ANSWERING_MOST_MS, COALESCE_MS, createHub, KEEP_MS, KEEP_TEXT, STREAM_MOST_MS, type LiveHub } from '../hub.js';

const G1 = '11111111-1111-4111-8111-111111111111';
const G2 = '22222222-2222-4222-8222-222222222222';
const CHANGED = 'event: changed\ndata: {}\n\n';
const answering = (coach: string, on: boolean) => `event: answering\ndata: {"coach":"${coach}","on":${on}}\n\n`;

type FakeSink = { text: string; ended: boolean; write: (text: string) => void; end: () => void };

function sink(): FakeSink {
  const made: FakeSink = {
    text: '',
    ended: false,
    write: (text) => {
      made.text += text;
    },
    end: () => {
      made.ended = true;
    },
  };
  return made;
}

type World = { members: Map<string, Set<string>>; reads: string[]; failing: boolean; logs: string[] };

function setUp(): { hub: LiveHub; world: World } {
  const world: World = { members: new Map([[G1, new Set(['ana', 'bob'])], [G2, new Set(['zed'])]]), reads: [], failing: false, logs: [] };
  const hub = createHub({
    store: {
      audienceOf: (groupId) => {
        world.reads.push(groupId);
        if (world.failing) return Promise.reject(new Error('down'));
        return Promise.resolve(new Set(world.members.get(groupId) ?? []));
      },
    },
    log: createLogger((line) => world.logs.push(line)),
    now: () => Date.now(),
  });
  return { hub, world };
}

const changed = (groupId: string): Notice => ({ kind: 'changed', groupId });

/** Lets the coalescing wait pass and the wake's read settle. */
async function wake(): Promise<void> {
  await vi.advanceTimersByTimeAsync(COALESCE_MS + 1);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-01-12T10:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the live hub', () => {
  it('sends `changed` on opening, then once for a burst, after one read of the audience', async () => {
    const { hub, world } = setUp();
    const ana = sink();
    const bob = sink();
    hub.open({ personId: 'ana', groupId: G1 }, ana);
    hub.open({ personId: 'bob', groupId: G1 }, bob);
    expect(ana.text).toBe(CHANGED);
    for (let count = 0; count < 5; count += 1) hub.notice(changed(G1));
    await wake();
    expect(world.reads).toEqual([G1]);
    expect(ana.text).toBe(CHANGED + CHANGED);
    expect(bob.text).toBe(CHANGED + CHANGED);
  });

  it('tells only the group the notice names, and reads nothing for a group with no stream', async () => {
    const { hub, world } = setUp();
    const ana = sink();
    const zed = sink();
    hub.open({ personId: 'ana', groupId: G1 }, ana);
    hub.open({ personId: 'zed', groupId: G2 }, zed);
    hub.notice(changed(G2));
    hub.notice(changed('33333333-3333-4333-8333-333333333333'));
    await wake();
    expect(world.reads).toEqual([G2]);
    expect(ana.text).toBe(CHANGED);
    expect(zed.text).toBe(CHANGED + CHANGED);
  });

  it('closes, never tells, a stream whose person is no longer a current member or is deleting', async () => {
    const { hub, world } = setUp();
    const ana = sink();
    const bob = sink();
    hub.open({ personId: 'ana', groupId: G1 }, ana);
    hub.open({ personId: 'bob', groupId: G1 }, bob);
    world.members.set(G1, new Set(['ana']));
    hub.notice({ kind: 'answering', groupId: G1, coach: 'chef', on: true });
    await wake();
    expect(bob.ended).toBe(true);
    expect(bob.text).toBe(CHANGED);
    expect(ana.text).toBe(CHANGED + answering('chef', true));
    expect(hub.size()).toBe(1);
  });

  it('closes the group’s streams, telling nothing, when the audience cannot be read', async () => {
    const { hub, world } = setUp();
    const ana = sink();
    hub.open({ personId: 'ana', groupId: G1 }, ana);
    world.failing = true;
    hub.notice(changed(G1));
    await wake();
    expect(ana.ended).toBe(true);
    expect(ana.text).toBe(CHANGED);
    expect(world.logs.join('\n')).toContain('"event":"live.failed"');
  });

  it('says who is answering on opening while it is fresh, and nobody after 3 minutes', async () => {
    const { hub } = setUp();
    const ana = sink();
    hub.open({ personId: 'ana', groupId: G1 }, ana);
    hub.notice({ kind: 'answering', groupId: G1, coach: 'chef', on: true });
    hub.notice({ kind: 'answering', groupId: G1, coach: 'auto', on: true });
    hub.notice({ kind: 'answering', groupId: G1, coach: 'auto', on: false });
    await wake();
    expect(ana.text).toBe(CHANGED + answering('chef', true) + answering('auto', false));
    const bob = sink();
    hub.open({ personId: 'bob', groupId: G1 }, bob);
    expect(bob.text).toBe(CHANGED + answering('chef', true));
    await vi.advanceTimersByTimeAsync(ANSWERING_MOST_MS);
    const late = sink();
    hub.open({ personId: 'bob', groupId: G1 }, late);
    expect(late.text).toBe(CHANGED);
  });

  it('keeps the line open every 20 seconds and ends a stream after 15 minutes', async () => {
    const { hub } = setUp();
    const ana = sink();
    hub.open({ personId: 'ana', groupId: G1 }, ana);
    await vi.advanceTimersByTimeAsync(KEEP_MS);
    expect(ana.text).toBe(CHANGED + KEEP_TEXT);
    await vi.advanceTimersByTimeAsync(STREAM_MOST_MS - KEEP_MS - 1);
    expect(ana.ended).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(ana.ended).toBe(true);
    expect(hub.size()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('holds two streams a person: a third closes the oldest', () => {
    const { hub } = setUp();
    const [first, second, third] = [sink(), sink(), sink()];
    hub.open({ personId: 'ana', groupId: G1 }, first);
    hub.open({ personId: 'ana', groupId: G1 }, second);
    hub.open({ personId: 'ana', groupId: G1 }, third);
    expect([first.ended, second.ended, third.ended]).toEqual([true, false, false]);
    expect(hub.size()).toBe(2);
  });

  it('forgets a stream the phone closed, and tells it nothing more', async () => {
    const { hub } = setUp();
    const ana = sink();
    const close = hub.open({ personId: 'ana', groupId: G1 }, ana);
    close();
    hub.notice(changed(G1));
    await wake();
    expect(ana.text).toBe(CHANGED);
    expect(hub.size()).toBe(0);
  });

  it('tells every stream `changed` when the listener comes back', async () => {
    const { hub } = setUp();
    const ana = sink();
    const zed = sink();
    hub.open({ personId: 'ana', groupId: G1 }, ana);
    hub.open({ personId: 'zed', groupId: G2 }, zed);
    hub.back();
    await wake();
    expect([ana.text, zed.text]).toEqual([CHANGED + CHANGED, CHANGED + CHANGED]);
  });

  it('ends every stream and timer when it stops, and ends a stream opened after at once', async () => {
    const { hub } = setUp();
    const ana = sink();
    hub.open({ personId: 'ana', groupId: G1 }, ana);
    hub.notice(changed(G1));
    hub.stop();
    expect(ana.ended).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    const late = sink();
    hub.open({ personId: 'bob', groupId: G1 }, late);
    expect(late.ended).toBe(true);
    expect(late.text).toBe('');
  });
});
