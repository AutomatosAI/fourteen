// The Asks, both ways (docs/watch-link.md, `act`, `pint` and `answer`): answered now or refused now,
// and never kept. The last test holds the rule: whatever becomes of an Ask, nothing of it is left on
// the phone and nothing of it is sent later.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../api/errors';
import type { SendResult } from '../../coaches/turns';
import { advanceGeneration } from '../../session/generation';
import { readPlayer, writePlayer } from '../../workouts/kept';
import { playerReducer } from '../../workouts/player';
import { resultOf } from '../asks';
import { makeMessage, pack, writeMessage, type Message } from '../messages';
import { ASK_LATE_MS, ASK_WAIT_MS } from '../messages-rules';
import { EVENING, GROUP, started, TOM, watchKit, type Kit } from './kit';

let kit: Kit;
const result = (replies: readonly (readonly Message[])[]) =>
  replies.map((reply) =>
    reply.map((each) => (each.kind === 'answer' ? each.body.result : each.kind)),
  );
const pint = (stamp = {}) => kit.asMessage(kit.text('pint', { group: GROUP.id }, stamp));
const runHere = () => kit.kept.runs.get().now?.state.run ?? 'none';
const act = (
  action: 'done' | 'skip' | 'pause' | 'resume' | 'finish',
  step: number | null,
  stamp = {},
  run = runHere(),
) => kit.asMessage(kit.text('act', { run, action, step }, stamp));

/** The iPhone has a workout under way. */
function training() {
  writePlayer(kit.store, started(EVENING));
  kit.playerNow();
}

beforeEach(async () => {
  vi.useFakeTimers();
  kit = watchKit();
  await kit.opened();
});
afterEach(() => vi.useRealTimers());

describe('the pint button from the watch', () => {
  it.each<[string, SendResult, string]>([
    ['the server has it', { kind: 'sent' }, 'done'],
    ['Auto is still answering', { kind: 'busy' }, 'busy'],
    ['no signal', { kind: 'refused', error: new ApiError('network') }, 'no_signal'],
    ['the server said no', { kind: 'refused', error: new ApiError('server') }, 'refused'],
    ['screened', { kind: 'screened', topic: 'crisis' as never }, 'refused'],
  ])('%s', async (_, sent, answer) => {
    const press = vi.fn(async () => sent);
    kit.link.setPress(press);
    const { replies } = kit.watch.says.message(pint());
    await kit.watch.settle();
    expect(press).toHaveBeenCalledExactlyOnceWith(GROUP.id);
    expect(result(replies)).toEqual([[answer]]);
    expect(resultOf(sent)).toBe(answer);
  });

  it('is not sent when it is over ten seconds old', async () => {
    const press = vi.fn(async () => ({ kind: 'sent' }) as const);
    kit.link.setPress(press);
    const { replies } = kit.watch.says.message(pint({ at: EVENING - ASK_LATE_MS - 1 }));
    await kit.watch.settle();
    expect(result(replies)).toEqual([['late']]);
    expect(press).not.toHaveBeenCalled();
  });

  it('waits for the app to start, and is sent if that was in time', async () => {
    const { replies } = kit.watch.says.message(pint());
    await kit.watch.settle();
    expect(replies).toEqual([]);
    kit.clock.now += 4_000;
    const press = vi.fn(async () => ({ kind: 'sent' }) as const);
    kit.link.setPress(press);
    await kit.watch.settle();
    expect(result(replies)).toEqual([['done']]);
  });

  it('is late when the app was too slow, and a session that comes after sends nothing', async () => {
    const { replies } = kit.watch.says.message(pint());
    kit.clock.now += ASK_LATE_MS + 1;
    await vi.advanceTimersByTimeAsync(ASK_LATE_MS);
    expect(result(replies)).toEqual([['late']]);
    const press = vi.fn(async () => ({ kind: 'sent' }) as const);
    kit.link.setPress(press);
    await kit.watch.settle();
    expect(press).not.toHaveBeenCalled();
  });

  it('is looked at again just before it goes: too old, or the person gone', async () => {
    const press = vi.fn(async () => ({ kind: 'sent' }) as const);
    const slow = kit.watch.says.message(pint());
    kit.clock.now += ASK_LATE_MS + 1;
    kit.link.setPress(press);
    await kit.watch.settle();
    expect(result(slow.replies)).toEqual([['late']]);
    kit.link.setPress(null);
    const gone = kit.watch.says.message(pint());
    advanceGeneration();
    kit.link.setPress(press);
    await kit.watch.settle();
    expect(result(gone.replies)).toEqual([['signed_out']]);
    expect(press).not.toHaveBeenCalled();
  });

  it('is refused for somebody else, and with nobody here, with no mark in the answer', async () => {
    const theirs = kit.watch.says.message(pint({ mark: 'somebody-else-s-mark' }));
    await kit.watch.settle();
    expect(result(theirs.replies)).toEqual([['signed_out']]);
    const mine = pint();
    advanceGeneration();
    kit.link.leave('left');
    const nobody = kit.watch.says.message(mine);
    await kit.watch.settle();
    expect(nobody.replies).toMatchObject([[{ mark: null, body: { result: 'signed_out' } }]]);
  });

  it('is answered when it cannot be read', async () => {
    const newer = kit.text('pint', { group: GROUP.id }).replace('"v":1', '"v":2');
    for (const payload of [pack([newer]), { fourteen: ['not json'] }, { other: 1 }, null]) {
      const { replies } = kit.watch.says.message(payload);
      await kit.watch.settle();
      expect(result(replies)).toEqual([['unread']]);
    }
  });
});

describe('an action from the watch on the iPhone’s workout', () => {
  it('is applied at the iPhone’s own now, and answered with the workout as it is', async () => {
    training();
    kit.clock.now += 5_000;
    const { replies } = kit.watch.says.message(act('pause', null, { at: EVENING + 4_000 }));
    expect(readPlayer(kit.store, kit.clock.now)?.pausedAt).toBe(EVENING + 5_000);
    expect(replies).toMatchObject([
      [
        { kind: 'answer', body: { result: 'done' } },
        { kind: 'state', body: { turn: 1, rev: 1, player: { pausedAt: EVENING + 5_000 } } },
      ],
    ]);
  });

  it('answers done, with the same state, when the step has gone', async () => {
    training();
    kit.clock.now += 3_000;
    kit.watch.says.message(act('skip', 0));
    const again = kit.watch.says.message(act('skip', 0));
    expect(again.replies).toMatchObject([[{ body: { result: 'done' } }, { body: { rev: 1 } }]]);
    expect(readPlayer(kit.store, kit.clock.now)?.index).toBe(1);
  });

  it('is not here for another workout, for none, and for one the watch has', async () => {
    const other = kit.watch.says.message(act('pause', null, {}, 'run-of-another-0001'));
    training();
    const wrong = kit.watch.says.message(act('pause', null, {}, 'run-of-another-0001'));
    expect(result([...other.replies, ...wrong.replies])).toEqual([['not_here'], ['not_here']]);
    expect(readPlayer(kit.store, EVENING)?.pausedAt).toBeNull();
  });

  it('is late when it is old, and changes nothing', () => {
    training();
    const { replies } = kit.watch.says.message(act('finish', null, { at: EVENING - 10_001 }));
    expect(result(replies)).toEqual([['late']]);
    expect(readPlayer(kit.store, EVENING)?.finishedAt).toBeNull();
  });
});

describe('an action from the iPhone on the watch’s workout', () => {
  const RUN = 'run-on-the-watch-01';
  const watchs = (rev: number, player = started(EVENING)) =>
    kit.text('state', { run: RUN, turn: 1, rev, writer: null, player });
  beforeEach(() => {
    kit.watch.says.message(kit.asMessage(watchs(0)), false);
  });

  const answer = (...texts: readonly string[]) => {
    const said = makeMessage(
      'answer',
      { id: kit.uuid(), mark: kit.mark(), at: EVENING },
      { result: 'done' },
    );
    return pack([writeMessage(said, 'watch') ?? '', ...texts]);
  };

  it('is asked of it, and its answer’s state is shown', async () => {
    const paused = playerReducer(started(EVENING), { type: 'pause', now: EVENING + 1 });
    kit.watch.state.reply = async () => answer(watchs(1, paused));
    const asked = await kit.link.ask({ action: 'pause', step: null });
    expect(asked).toMatchObject({ kind: 'answer', result: 'done' });
    expect(kit.watch.messages().at(-1)).toMatchObject({
      kind: 'act',
      body: { run: RUN, action: 'pause', step: null },
    });
    expect(kit.link.view.get().workout?.player.pausedAt).toBe(EVENING + 1);
  });

  it('is refused at once when the watch is away, and nothing is sent when it is back', async () => {
    kit.watch.state.near = false;
    expect(await kit.link.ask({ action: 'finish', step: null })).toEqual({ kind: 'away' });
    kit.watch.state.near = true;
    kit.watch.says.changed('near');
    kit.link.front();
    await kit.watch.settle();
    expect(kit.watch.everything()).not.toContain('\\"kind\\":\\"act\\"');
  });

  it('is away when the message failed for that, and unknown when it did not', async () => {
    kit.watch.state.fails.message = true;
    expect(await kit.link.ask({ action: 'pause', step: null })).toEqual({ kind: 'silent' });
    const near = vi.spyOn(kit.watch.state, 'near', 'get');
    near.mockReturnValueOnce(true).mockReturnValue(false);
    expect(await kit.link.ask({ action: 'pause', step: null })).toEqual({ kind: 'away' });
  });

  it('is given up after twenty seconds, never asked again', async () => {
    kit.watch.state.reply = () => new Promise(() => undefined);
    const asked = kit.link.ask({ action: 'done', step: 0 });
    await vi.advanceTimersByTimeAsync(ASK_WAIT_MS);
    expect(await asked).toEqual({ kind: 'silent' });
    await vi.advanceTimersByTimeAsync(ASK_WAIT_MS * 3);
    expect(kit.watch.messages().filter((each) => each.kind === 'act')).toHaveLength(1);
  });

  it('reads an answer that cannot be read as that', async () => {
    kit.watch.state.reply = async () => ({ fourteen: ['?'] });
    expect(await kit.link.ask({ action: 'pause', step: null })).toEqual({
      kind: 'answer',
      result: 'unread',
      state: null,
    });
  });
});

describe('no Ask is ever kept', () => {
  it('whatever becomes of it, neither the store nor a later message has anything of it', async () => {
    const id = 'the-id-of-that-ask-01';
    const kept = () =>
      kit.store
        .keys()
        .map((key) => kit.store.getItem(key))
        .join('\n');
    const before = kept();
    const press = vi.fn(async () => ({ kind: 'refused', error: new ApiError('network') }) as const);
    const asks = [
      () => pint({ id }),
      () => pint({ id, at: EVENING - 60_000 }),
      () => pint({ id, mark: 'somebody-else-s-mark' }),
      () => act('finish', null, { id }, 'run-of-another-0001'),
    ];
    kit.link.setPress(press);
    for (const ask of asks) kit.watch.says.message(ask());
    kit.link.setPress(null);
    kit.watch.says.message(pint({ id }));
    await vi.advanceTimersByTimeAsync(ASK_LATE_MS);
    kit.watch.state.near = false;
    await kit.link.ask({ action: 'pause', step: null });
    const pressed = press.mock.calls.length;

    // the signal comes back, the watch comes near, the app comes to the front, the person signs in
    kit.link.setPress(press);
    kit.watch.state.near = true;
    kit.watch.says.changed('near');
    kit.watch.says.changed('watch');
    kit.link.front();
    await kit.link.person(TOM);
    await vi.advanceTimersByTimeAsync(ASK_WAIT_MS * 10);
    expect(press).toHaveBeenCalledTimes(pressed);
    expect(kept()).toBe(before);
    expect(kept()).not.toContain(id);
    expect(kit.watch.everything()).not.toMatch(/\\"kind\\":\\"(act|pint)\\"/);
  });
});
