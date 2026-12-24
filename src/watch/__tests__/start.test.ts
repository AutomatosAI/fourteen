// A start on the iPhone opens the watch app (PRD-009 US-908), once, and nothing else does; and the
// workout of a room is never offered again as an agent's own (docs/watch-link.md, `workout`).

import { beforeEach, describe, expect, it } from 'vitest';

import { readPlayer, writePlayer } from '../../workouts/kept';
import { playerReducer, type Player, type PlayerAction } from '../../workouts/player';
import { ended, EVENING, MINUTE, started, watchKit, type Kit } from './kit';

let kit: Kit;
const RUN = 'run-on-the-watch-01';

const put = async (player: Player) => {
  writePlayer(kit.store, player);
  kit.playerNow();
  await kit.watch.settle();
};
const act = async (action: PlayerAction) => {
  const kept = readPlayer(kit.store, kit.clock.now);
  if (kept !== null) await put(playerReducer(kept, action));
};
const fromWatch = async (player: Player, more: Partial<{ turn: number; rev: number }> = {}) => {
  const text = kit.text('state', { run: RUN, turn: 1, rev: 0, writer: null, player, ...more });
  kit.watch.says.message(kit.asMessage(text), false);
  await kit.watch.settle();
};
const places = () => kit.kept.shelf.get().rows.map((row) => row.as);

beforeEach(async () => {
  kit = watchKit();
  await kit.opened();
});

describe('a start on the iPhone', () => {
  it('opens the watch app with the kind of workout, once', async () => {
    await put(started(EVENING));
    expect(kit.startedFor.types).toEqual(['strength']);
    await act({ type: 'skip', now: EVENING + 1_000, step: 0 });
    await act({ type: 'pause', now: EVENING + 2_000 });
    await act({ type: 'resume', now: EVENING + 3_000 });
    await act({ type: 'finish', now: EVENING + MINUTE });
    kit.link.front();
    kit.playerNow();
    await kit.watch.settle();
    expect(kit.startedFor.types).toEqual(['strength']);
    await put(started(EVENING + 2 * MINUTE, { type: 'run' }));
    expect(kit.startedFor.types).toEqual(['strength', 'run']);
  });

  it('is not one: carrying the watch’s on, what was found at sign-in, or the app opened again', async () => {
    await fromWatch(started(EVENING));
    kit.watch.state.near = false;
    expect(await kit.link.carryOnHere()).toBe(true);
    kit.playerNow();
    await kit.watch.settle();
    expect(kit.startedFor.types).toEqual([]);
    const again = watchKit({ store: kit.store });
    await again.opened();
    again.playerNow();
    await again.watch.settle();
    expect(again.startedFor.types).toEqual([]);
  });

  it('is told to the watch though its app would never open', async () => {
    kit.watch.state.near = false;
    await put(started(EVENING));
    expect(kit.watch.context().map((message) => message.kind)).toEqual(['note', 'state']);
  });
});

describe('a workout of a room', () => {
  const inRoom = { itemId: null } as const;

  // the book has been read, so what was done last is on the shelf when it may cross
  beforeEach(() => kit.link.shelve({ next: null, book: [], mine: undefined }));

  it('done here, is not offered on the watch as Trainer’s; a draft is', async () => {
    const at = EVENING - 25 * MINUTE;
    kit.startedFor.roomAt = at;
    await put(started(at, inRoom));
    await put({ ...ended(at), ...inRoom });
    expect(places()).toEqual([]);
    // the room left before the workout ended, and one that was not seen as it began: nobody can tell
    await put(started(at + 1, inRoom));
    kit.startedFor.roomAt = at + 2;
    await put(started(at + 2, inRoom));
    kit.startedFor.roomAt = null;
    await put({ ...ended(at + 2), ...inRoom });
    expect(places()).toEqual([]);
    await put(started(EVENING, inRoom));
    await act({ type: 'finish', now: EVENING + 25 * MINUTE });
    expect(places()).toEqual(['last']);
  });

  it('done on the watch, is not either', async () => {
    const player = { ...ended(EVENING), ...inRoom };
    kit.watch.says.facts(kit.text('finished', { run: RUN, turn: 2, saved: true, player }));
    await kit.watch.settle();
    expect(places()).toEqual([]);
  });
});

describe('what a room is told of the watch’s workout', () => {
  it('is there until the watch has none, its finish too', async () => {
    await fromWatch(started(EVENING));
    expect(kit.link.view.get().latest?.player).toEqual(started(EVENING));
    const over = ended(EVENING);
    await fromWatch(over, { rev: 1 });
    expect(kit.link.view.get()).toMatchObject({ workout: null, latest: { player: over } });
    kit.watch.says.context([kit.text('held', { workouts: [] })]);
    expect(kit.link.view.get().latest).toBeNull();
  });

  it('is there as the app opens, before anything has been heard', async () => {
    await fromWatch(started(EVENING));
    const again = watchKit({ store: kit.store });
    expect(again.link.view.get().latest?.run).toBe(RUN);
    kit.link.leave('left');
    expect(watchKit({ store: kit.store }).link.view.get().latest).toBeNull();
  });
});
