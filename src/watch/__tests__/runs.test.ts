// The workout under way, both ways (docs/watch-link.md, Either way): the iPhone's as it changes, the
// watch's as it comes, and which of the two stands.

import { beforeEach, describe, expect, it } from 'vitest';

import { readPlayer, writePlayer } from '../../workouts/kept';
import { playerReducer, type Player, type PlayerAction } from '../../workouts/player';
import type { Message } from '../messages';
import { EVENING, MINUTE, started, watchKit, type Kit } from './kit';

let kit: Kit;
const RUN = 'run-on-the-watch-01';
const states = () =>
  kit.watch
    .messages()
    .filter((message): message is Extract<Message, { kind: 'state' }> => message.kind === 'state');
const mine = () => readPlayer(kit.store, kit.clock.now);
const act = (action: PlayerAction) => {
  const kept = mine();
  if (kept !== null) writePlayer(kit.store, playerReducer(kept, action));
  kit.playerNow();
};
const start = (at = EVENING) => {
  writePlayer(kit.store, started(at));
  kit.playerNow();
};
const fromWatch = async (
  player: Player,
  more: Partial<{ run: string; turn: number; rev: number }> = {},
) => {
  const text = kit.text('state', { run: RUN, turn: 1, rev: 0, writer: null, player, ...more });
  kit.watch.says.message(kit.asMessage(text), false);
  await kit.watch.settle();
  return text;
};
const contextKinds = () => kit.watch.context().map((message) => message.kind);

beforeEach(async () => {
  kit = watchKit();
  await kit.opened();
});

describe('the iPhone has it', () => {
  it('is sent as it starts and as the person changes it, one rev at a time', async () => {
    start();
    act({ type: 'skip', now: EVENING + 1_000, step: 0 });
    act({ type: 'pause', now: EVENING + 2_000 });
    await kit.watch.settle();
    expect(states().map(({ body: { turn, rev } }) => [turn, rev])).toEqual([
      [1, 0],
      [1, 1],
      [1, 2],
    ]);
    expect(new Set(states().map(({ body }) => body.run)).size).toBe(1);
  });

  it('is not sent for a clock that ran out, until that ends it', async () => {
    start();
    act({ type: 'tick', now: EVENING + 61_000 });
    await kit.watch.settle();
    expect(mine()?.index).toBe(1);
    expect(states()).toHaveLength(1);
  });

  it('keeps run, turn and rev out of the player it keeps', () => {
    start();
    expect(mine()).toEqual(started(EVENING));
  });

  it('is gone from the context when it is put away unfinished', async () => {
    start();
    await kit.watch.settle();
    expect(contextKinds()).toEqual(['note', 'state']);
    const before = kit.watch.context()[0];
    kit.clock.now += 1_000;
    kit.store.removeItem('fourteen.workout');
    kit.playerNow();
    await kit.watch.settle();
    expect(contextKinds()).toEqual(['note']);
    // the watch ends a workout only for a note made after it began, so this one is made anew
    expect(kit.watch.context()[0]).toMatchObject({ at: kit.clock.now, body: before?.body });
    expect(kit.watch.context()[0]?.id).not.toBe(before?.id);
  });

  it('is the same run after the app was closed', async () => {
    start();
    const { now } = kit.kept.runs.get();
    const again = watchKit({ store: kit.store });
    await again.opened();
    again.playerNow();
    await again.watch.settle();
    expect(again.kept.runs.get().now).toEqual(now);
    expect(again.watch.messages()).toEqual([]);
  });
});

describe('the watch has it', () => {
  it('is shown, and is not the iPhone’s to send', async () => {
    await fromWatch(started(EVENING));
    expect(kit.link.view.get().workout).toEqual({ run: RUN, player: started(EVENING) });
    expect(contextKinds()).toEqual(['note']);
    expect(mine()).toBeNull();
  });

  it('is not put back by an older word of it', async () => {
    const paused = playerReducer(started(EVENING), { type: 'pause', now: EVENING + 5 });
    await fromWatch(paused, { rev: 3 });
    await fromWatch(started(EVENING), { rev: 2 });
    expect(kit.link.view.get().workout?.player.pausedAt).toBe(EVENING + 5);
  });

  it('is not shown once its context has none', async () => {
    await fromWatch(started(EVENING));
    kit.watch.says.context([kit.text('held', { workouts: [] })]);
    expect(kit.link.view.get().workout).toBeNull();
  });

  it('is read from the context that waited while the app was closed', async () => {
    const text = kit.text('state', {
      run: RUN,
      turn: 1,
      rev: 0,
      writer: null,
      player: started(EVENING),
    });
    const again = watchKit({ store: kit.store });
    again.watch.state.contextOnWatch = { fourteen: [kit.text('held', { workouts: [] }), text] };
    again.link.start();
    await again.watch.settle();
    expect(again.link.view.get().workout?.run).toBe(RUN);
  });

  it('for somebody else, is nothing here', async () => {
    const text = kit.text(
      'state',
      { run: RUN, turn: 1, rev: 0, writer: null, player: started(EVENING) },
      { mark: 'somebody-else-s-mark' },
    );
    kit.watch.says.message(kit.asMessage(text), false);
    kit.watch.says.context([text]);
    expect(kit.link.view.get().workout).toBeNull();
  });
});

describe('both have one', () => {
  it('the iPhone gives way to a later one, whole, and says so', async () => {
    start(EVENING - 10 * MINUTE);
    await kit.watch.settle();
    await fromWatch(started(EVENING));
    expect(mine()).toBeNull();
    expect(kit.link.view.get()).toMatchObject({ gaveWay: true, workout: { run: RUN } });
    expect(contextKinds()).toEqual(['note']);
  });

  it('one carried on from the watch took no other’s place, and nobody is told that it did', async () => {
    start();
    await kit.watch.settle();
    const run = kit.watch.context().flatMap((each) => (each.kind === 'state' ? [each.body] : []));
    const taken = {
      run: run[0]?.run ?? '',
      turn: 2,
      rev: 0,
      writer: null,
      player: started(EVENING),
    };
    kit.watch.says.message(kit.asMessage(kit.text('state', taken)), false);
    await kit.watch.settle();
    expect(mine()).toBeNull();
    expect(kit.link.view.get()).toMatchObject({ gaveWay: false, workout: { run: taken.run } });
  });

  it('a finish waiting for its check-in is never taken away by the watch’s', async () => {
    start(EVENING - 30 * MINUTE);
    act({ type: 'finish', now: EVENING - 5 * MINUTE });
    await fromWatch(started(EVENING));
    expect(mine()?.finishedAt).toBe(EVENING - 5 * MINUTE);
    expect(kit.link.view.get()).toMatchObject({ gaveWay: false, workout: { run: RUN } });
    // and it does not take the watch's place when it is looked at again
    kit.playerNow();
    expect(kit.link.view.get().workout?.run).toBe(RUN);
  });

  it('the iPhone sends its own back to one that does not stand, once for each', async () => {
    start();
    await kit.watch.settle();
    await fromWatch(started(EVENING - 10 * MINUTE));
    expect(states()).toHaveLength(2);
    expect(states()[1]).toEqual(states()[0]);
    expect(mine()).toEqual(started(EVENING));
    expect(kit.link.view.get().workout).toBeNull();
  });

  it('the watch’s, still going, takes the place of a later one that is finished here', async () => {
    start(EVENING - 10 * MINUTE);
    act({ type: 'finish', now: EVENING - 2 * MINUTE });
    await fromWatch(started(EVENING - 20 * MINUTE));
    expect(kit.link.view.get()).toMatchObject({ gaveWay: false, workout: { run: RUN } });
    // and what was done here still waits for its check-in
    expect(mine()?.finishedAt).toBe(EVENING - 2 * MINUTE);
  });

  it('one going here is not replaced by a later one the watch has finished', async () => {
    start(EVENING - 20 * MINUTE);
    await kit.watch.settle();
    const over = playerReducer(started(EVENING - 10 * MINUTE), {
      type: 'finish',
      now: EVENING - 2 * MINUTE,
    });
    await fromWatch(over, { rev: 1 });
    expect(mine()).toEqual(started(EVENING - 20 * MINUTE));
    expect(states()).toHaveLength(2);
  });

  it('two of the watch’s own have not met: the one it began later is shown, though it is over', async () => {
    await fromWatch(started(EVENING - 20 * MINUTE));
    const over = playerReducer(started(EVENING - 10 * MINUTE), {
      type: 'finish',
      now: EVENING - 2 * MINUTE,
    });
    await fromWatch(over, { run: 'run-on-the-watch-02', rev: 1 });
    expect(kit.kept.runs.get().now?.state.run).toBe('run-on-the-watch-02');
    expect(kit.link.view.get().workout).toBeNull();
    await fromWatch(started(EVENING - 20 * MINUTE), { rev: 3 });
    expect(kit.link.view.get().workout).toBeNull();
  });

  it('one started here after the watch’s is the one that stands', async () => {
    await fromWatch(started(EVENING - 10 * MINUTE));
    start();
    await kit.watch.settle();
    expect(kit.link.view.get().workout).toBeNull();
    expect(contextKinds()).toEqual(['note', 'state']);
  });
});

describe('carry on here', () => {
  it('is only for when the watch is away', async () => {
    await fromWatch(started(EVENING));
    expect(await kit.link.carryOnHere()).toBe(false);
    expect(mine()).toBeNull();
  });

  it('takes the workout as it was, one turn on, and the watch’s older one does not come back', async () => {
    await fromWatch(started(EVENING), { rev: 4 });
    kit.watch.state.near = false;
    expect(await kit.link.carryOnHere()).toBe(true);
    kit.playerNow();
    await kit.watch.settle();
    expect(mine()).toEqual(started(EVENING));
    expect(kit.watch.context()[1]).toMatchObject({ body: { run: RUN, turn: 2, rev: 0 } });
    await fromWatch(started(EVENING), { rev: 9 });
    expect(mine()).toEqual(started(EVENING));
    expect(kit.kept.runs.get().now?.owner).toBe('phone');
  });

  it('nor after it was put away here', async () => {
    await fromWatch(started(EVENING));
    kit.watch.state.near = false;
    await kit.link.carryOnHere();
    kit.store.removeItem('fourteen.workout');
    kit.playerNow();
    await fromWatch(started(EVENING), { rev: 9 });
    expect(kit.link.view.get().workout).toBeNull();
  });
});
