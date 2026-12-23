// A group's dinners' ticks waiting on the phone (PRD-009 US-904): kept across a restart, the latest
// wins, sent once, dropped when the server will never take one, and nothing after the person left.

import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { ApiError } from '../../api/errors';
import { readKept, writeKept } from '../../lib/kept';
import { PHONE_CHOICES } from '../../session/leave';
import { memoryStorage } from '../../storage/encrypted-storage';
import {
  createTapper,
  createTickSender,
  overlaid,
  stampAt,
  tickFor,
  TICKS_OUTBOX_KEY,
  waitingFor,
  WaitingTicksSchema,
  withoutGroup,
  withTick,
  type TickBox,
  type WaitingTick,
} from '../outbox';
import type { ListItem } from '../schemas';

const tick = (over: Partial<WaitingTick> = {}): WaitingTick => ({
  owner: 'me',
  groupId: 'g-1',
  week: '2027-02-01',
  itemId: 'i-1',
  ticked: true,
  at: '2027-02-02T10:00:00.000Z',
  ...over,
});

const item = (over: Partial<ListItem> = {}): ListItem => ({
  id: 'i-1',
  aisle: 'other',
  item: 'Foil',
  amount: null,
  ticked: null,
  changedAt: null,
  addedBy: null,
  ...over,
});

/** A box over a phone's store; a second one over the same store is the app opened again. */
function boxOver(store = memoryStorage()): TickBox {
  const none: readonly WaitingTick[] = [];
  return {
    get: () => readKept(store, TICKS_OUTBOX_KEY, WaitingTicksSchema, none),
    set: (next) => void writeKept(store, TICKS_OUTBOX_KEY, z.unknown().parse(next)),
  };
}

const refused = (status: number, code: string) => new ApiError('server', { status, code });
const offline = new ApiError('network');

function ports(box: TickBox, send: (entry: WaitingTick) => Promise<ListItem>) {
  return {
    box,
    owner: 'me',
    send: vi.fn(send),
    sent: vi.fn(),
    gone: vi.fn(),
    live: () => true,
  };
}

describe('a tick waiting on the phone', () => {
  it('is still there after the app was closed, and is sent then', async () => {
    const store = memoryStorage();
    const before = boxOver(store);
    before.set(withTick(before.get(), tick()));
    const after = ports(boxOver(store), async () => item());
    expect(await createTickSender()(after)).toEqual({ ended: 'done' });
    expect(after.send).toHaveBeenCalledWith(tick());
    expect(after.sent).toHaveBeenCalledWith(tick(), item());
    expect(boxOver(store).get()).toEqual([]);
  });

  it('gives way to a later one of the same thing, never to an older one', () => {
    const later = tick({ ticked: false, at: '2027-02-02T11:00:00.000Z' });
    expect(withTick([tick()], later)).toEqual([later]);
    expect(withTick([later], tick())).toEqual([later]);
    expect(withTick([tick()], tick({ groupId: 'g-2' }))).toHaveLength(2);
  });

  it('goes to the group it was made in, whichever is on screen now', async () => {
    const box = boxOver();
    box.set([tick(), tick({ groupId: 'g-2', itemId: 'i-2' })]);
    const to = ports(box, async (entry) => item({ id: entry.itemId }));
    await createTickSender()(to);
    expect(to.send.mock.calls.map(([entry]) => entry.groupId)).toEqual(['g-1', 'g-2']);
  });

  it('is not sent for someone else', async () => {
    const box = boxOver();
    box.set([tick({ owner: 'them' })]);
    const to = ports(box, async () => item());
    await createTickSender()(to);
    expect(to.send).not.toHaveBeenCalled();
  });

  it('keeps a newer one made while the older was on its way, and sends it too', async () => {
    const box = boxOver();
    box.set([tick()]);
    const newer = tick({ ticked: false, at: '2027-02-02T11:00:00.000Z' });
    const to = ports(box, async (entry) => {
      if (entry.ticked) box.set(withTick(box.get(), newer));
      return item();
    });
    const send = createTickSender();
    const first = send(to);
    expect(send(to)).toBe(first);
    await first;
    expect(to.send.mock.calls.map(([entry]) => entry.ticked)).toEqual([true, false]);
    expect(box.get()).toEqual([]);
  });

  it.each([
    ['no signal', offline],
    ['a server error', refused(503, 'not_ready')],
    ['a limit', new ApiError('limit', { status: 429 })],
    ['delete all under way', refused(409, 'erase_in_progress')],
  ])('stays for %s, and the rest wait with it', async (_name, error) => {
    const box = boxOver();
    box.set([tick(), tick({ itemId: 'i-2' })]);
    const to = ports(box, async () => Promise.reject(error));
    expect(await createTickSender()(to)).toEqual({ ended: 'kept' });
    expect(to.send).toHaveBeenCalledTimes(1);
    expect(box.get()).toHaveLength(2);
  });

  it('waits for the limit to lift before it is sent again', async () => {
    vi.useFakeTimers({ now: Date.parse('2027-02-02T10:00:00.000Z') });
    const box = boxOver();
    box.set([tick()]);
    const limit = new ApiError('limit', { status: 429, retryAt: Date.now() + 20_000 });
    const to = ports(box, async () => item());
    to.send.mockRejectedValueOnce(limit);
    const send = createTickSender();
    expect(await send(to)).toEqual({ ended: 'kept' });
    vi.advanceTimersByTime(19_000);
    expect(await send(to)).toEqual({ ended: 'kept' });
    expect(to.send).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_000);
    expect(await send(to)).toEqual({ ended: 'done' });
    expect(box.get()).toEqual([]);
    vi.useRealTimers();
  });

  it('stays, and says so, when the wording is wanted', async () => {
    const box = boxOver();
    box.set([tick()]);
    const to = ports(box, async () => Promise.reject(refused(403, 'shared_consent_required')));
    expect(await createTickSender()(to)).toEqual({ ended: 'consent' });
    expect(box.get()).toHaveLength(1);
  });

  it.each([
    ['a thing taken off the list', 'item_not_found', 404],
    ['dinners taken back, or a block', 'not_found', 404],
    ['a group left', 'no_group', 404],
    ['a tick the server cannot read', 'invalid_request', 400],
  ])('is dropped for %s, and the next still goes', async (_name, code, status) => {
    const box = boxOver();
    box.set([tick(), tick({ itemId: 'i-2' })]);
    const to = ports(box, async (entry) =>
      entry.itemId === 'i-1' ? Promise.reject(refused(status, code)) : item({ id: 'i-2' }),
    );
    expect(await createTickSender()(to)).toEqual({ ended: 'done' });
    expect(to.gone).toHaveBeenCalledWith(tick());
    expect(box.get()).toEqual([]);
  });

  it('writes and tells nothing once the person has left', async () => {
    const box = boxOver();
    box.set([tick()]);
    let here = true;
    const to = {
      ...ports(box, async () => {
        here = false;
        box.set([]);
        return item();
      }),
      live: () => here,
    };
    await createTickSender()(to);
    expect(to.sent).not.toHaveBeenCalled();
    expect(box.get()).toEqual([]);
  });

  it('goes with the group left, and with the rest on signing out', () => {
    const other = tick({ groupId: 'g-2' });
    expect(withoutGroup([tick(), other], 'g-1')).toEqual([other]);
    expect(PHONE_CHOICES).not.toContain(TICKS_OUTBOX_KEY);
  });
});

describe('what the list shows while a tick waits', () => {
  const you = { memberId: 'm-me', displayName: 'Ann', you: true };
  const tom = { memberId: 'm-tom', displayName: 'Tom', you: false };
  const shown = (items: readonly ListItem[], waiting: readonly WaitingTick[]) =>
    overlaid(items, waitingFor(waiting, 'me', 'g-1', '2027-02-01'), you);

  it('shows it at once, as the person’s', () => {
    expect(shown([item()], [tick()])[0]?.ticked).toEqual({ member: you, at: tick().at });
    const ticked = item({ ticked: { member: tom, at: '2027-02-02T09:00:00.000Z' } });
    expect(shown([ticked], [tick({ ticked: false })])[0]?.ticked).toBeNull();
  });

  it('keeps the first name on a thing ticked already', () => {
    const ticked = item({ ticked: { member: tom, at: '2027-02-02T09:00:00.000Z' } });
    expect(shown([ticked], [tick()])[0]?.ticked?.member).toEqual(tom);
  });

  it('gives way to a later tick from another phone', () => {
    const later = item({ ticked: { member: tom, at: '2027-02-02T12:00:00.000Z' } });
    expect(shown([later], [tick({ ticked: false })])[0]).toEqual(later);
  });

  it('gives way to a later untick from another phone', () => {
    const later = item({ changedAt: '2027-02-02T12:00:00.000Z' });
    expect(shown([later], [tick()])[0]).toEqual(later);
    const earlier = item({ changedAt: '2027-02-02T09:00:00.000Z' });
    expect(shown([earlier], [tick()])[0]?.ticked?.member).toEqual(you);
  });

  it('adds no line for a thing no longer on the list, and none from another week or group', () => {
    expect(shown([item({ id: 'i-9' })], [tick()])).toEqual([item({ id: 'i-9' })]);
    expect(shown([item()], [tick({ week: '2027-02-08' }), tick({ groupId: 'g-2' })])).toEqual([
      item(),
    ]);
  });

  it('is stamped after the tick it answers, so a slow clock does not lose it', () => {
    const now = Date.parse('2027-02-02T10:00:00.000Z');
    expect(stampAt(now, null)).toBe('2027-02-02T10:00:00.000Z');
    expect(stampAt(now, '2027-02-02T10:00:05.000Z')).toBe('2027-02-02T10:00:05.001Z');
    expect(stampAt(now, '2027-02-02T09:00:00.000Z')).toBe('2027-02-02T10:00:00.000Z');
  });
});

describe('a tap on a slow phone', () => {
  const now = Date.parse('2027-02-02T10:00:00.000Z');
  const ahead = '2027-02-02T10:00:05.000Z';

  it('is later than the tick shown, and than the last tap this phone made', () => {
    const ticked = item({ ticked: { member: null, at: ahead } });
    const off = tickFor(ticked, null, now);
    expect(off).toEqual({ ticked: false, at: '2027-02-02T10:00:05.001Z' });
    expect(tickFor(item(), off.at, now + 1000)).toEqual({
      ticked: true,
      at: '2027-02-02T10:00:05.002Z',
    });
  });

  it('is later than the untick shown, also one from another phone', () => {
    expect(tickFor(item({ changedAt: ahead }), null, now)).toEqual({
      ticked: true,
      at: '2027-02-02T10:00:05.001Z',
    });
  });

  it('is the phone’s own moment otherwise', () => {
    expect(tickFor(item(), '2027-02-02T09:00:00.000Z', now)).toEqual({
      ticked: true,
      at: '2027-02-02T10:00:00.000Z',
    });
  });
});

describe('taps on one line, one after another', () => {
  const now = Date.parse('2027-02-02T10:00:00.000Z');
  const on = { owner: 'me', groupId: 'g-1', week: '2027-02-01' };
  const ahead = item({ ticked: { member: null, at: '2027-02-02T10:00:05.000Z' } });

  it('are each later than the one before, also after the untick has gone', async () => {
    const box = boxOver();
    const tap = createTapper(box);
    tap(on, ahead, now);
    await createTickSender()(ports(box, async () => item()));
    // a server before `changedAt` says nothing of when a line was unticked
    tap(on, item(), now + 1000);
    expect(box.get()).toEqual([tick({ at: '2027-02-02T10:00:05.002Z' })]);
  });

  it('are later than one still waiting after the app was closed', () => {
    const store = memoryStorage();
    createTapper(boxOver(store))(on, ahead, now);
    createTapper(boxOver(store))(on, item(), now + 1000);
    expect(boxOver(store).get()).toEqual([tick({ at: '2027-02-02T10:00:05.002Z' })]);
  });

  it('owe nothing to another person’s taps', () => {
    const box = boxOver();
    const tap = createTapper(box);
    tap({ ...on, owner: 'them' }, ahead, now);
    tap(on, item(), now + 1000);
    expect(box.get().at(-1)?.at).toBe('2027-02-02T10:00:01.000Z');
  });
});

describe('a tick the server has answered', () => {
  it('stays on the phone until the list holds the answer, so it never blinks off', async () => {
    const box = boxOver();
    box.set([tick()]);
    let heldMeanwhile = 0;
    const to = {
      ...ports(box, async () => item()),
      sent: vi.fn(async () => {
        heldMeanwhile = box.get().length;
      }),
    };
    await createTickSender()(to);
    expect(heldMeanwhile).toBe(1);
    expect(box.get()).toEqual([]);
  });
});
