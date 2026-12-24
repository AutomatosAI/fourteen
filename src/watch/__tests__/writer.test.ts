// Whose words the workout under way is, told beside the player (docs/watch-link.md, `state`): said by
// the device it began on, sent again when it is learned late, and the same through Carry on here and a
// finish. A room's workout is never called Trainer's because it has no id.

import { beforeEach, describe, expect, it } from 'vitest';

import type { By } from '../../book/schemas';
import { readPlayer, writePlayer } from '../../workouts/kept';
import { playerReducer, type Player, type PlayerAction } from '../../workouts/player';
import { isDraft } from '../../workouts/voice/writer';
import type { MessageOf } from '../messages';
import { ended, EVENING, MINUTE, started, watchKit, type Kit } from './kit';

let kit: Kit;
const RUN = 'run-on-the-watch-01';
const DRAFT = { itemId: null } as const;

const put = async (player: Player) => {
  writePlayer(kit.store, player);
  kit.playerNow();
  await kit.watch.settle();
};
const act = async (action: PlayerAction) => {
  const kept = readPlayer(kit.store, kit.clock.now);
  if (kept !== null) await put(playerReducer(kept, action));
};
const states = () =>
  kit.watch
    .messages()
    .filter((message): message is MessageOf<'state'> => message.kind === 'state')
    .map(({ body }) => body);
const said = () => states().map(({ rev, writer }) => [rev, writer]);
const inContext = () =>
  kit.watch.context().flatMap((each) => (each.kind === 'state' ? [each.body.writer] : []));
const fromWatch = async (writer: By, player = started(EVENING, DRAFT), rev = 0) => {
  const body = { run: RUN, turn: 1, rev, writer, player };
  kit.watch.says.message(kit.asMessage(kit.text('state', body)), false);
  await kit.watch.settle();
};
const beginInRoom = async (roomBy: By) => {
  kit.startedFor.roomAt = EVENING;
  kit.startedFor.roomBy = roomBy;
  await put(started(EVENING, DRAFT));
};

beforeEach(async () => {
  kit = watchKit();
  await kit.opened();
});

describe('a workout begun on the iPhone', () => {
  it('says whose words it is from its first state, once', async () => {
    kit.books.set('item-a', 'chef');
    await put(started(EVENING));
    expect(said()).toEqual([[0, 'chef']]);
    expect(inContext()).toEqual(['chef']);
  });

  it('is Trainer’s when it is a draft, from the first state', async () => {
    await put(started(EVENING, DRAFT));
    expect(said()).toEqual([[0, 'trainer']]);
  });

  it('is as its room says, and never Trainer’s because it has no id', async () => {
    await beginInRoom('app');
    await act({ type: 'pause', now: EVENING + 1_000 });
    expect(said()).toEqual([
      [0, 'app'],
      [1, 'app'],
    ]);
  });

  it('of a person’s own words stays nobody’s, though the room is left halfway', async () => {
    await beginInRoom(null);
    kit.startedFor.roomAt = null;
    await act({ type: 'pause', now: EVENING + 1_000 });
    kit.link.room(null);
    await kit.watch.settle();
    expect(said()).toEqual([
      [0, null],
      [1, null],
    ]);
  });

  it('goes again, once, when the room is read only after the start', async () => {
    await beginInRoom(null);
    kit.startedFor.roomBy = 'trainer';
    kit.link.room({ live: true, people: [] });
    kit.link.room({ live: false, people: [] });
    await kit.watch.settle();
    expect(said()).toEqual([
      [0, null],
      [1, 'trainer'],
    ]);
    expect(inContext()).toEqual(['trainer']);
    expect(kit.link.view.get().wrote).toEqual({ startedAt: EVENING, by: 'trainer' });
    // and what the person was doing is as it was
    expect(states()[1]?.player).toEqual(states()[0]?.player);
  });

  it('goes again when the book is read only after the start', async () => {
    await put(started(EVENING));
    kit.books.set('item-a', 'trainer');
    kit.link.shelve({ next: null, book: [], mine: undefined });
    await kit.watch.settle();
    expect(said()).toEqual([
      [0, null],
      [1, 'trainer'],
    ]);
  });

  it('keeps what it said, though the room has gone since or names another', async () => {
    await beginInRoom('chef');
    kit.startedFor.roomBy = null;
    await act({ type: 'pause', now: EVENING + 1_000 });
    kit.startedFor.roomBy = 'trainer';
    kit.link.room(null);
    await act({ type: 'finish', now: EVENING + 25 * MINUTE });
    expect(said()).toEqual([
      [0, 'chef'],
      [1, 'chef'],
      [2, 'chef'],
    ]);
  });

  it('is not said again once it is over', async () => {
    await beginInRoom(null);
    await act({ type: 'finish', now: EVENING + 25 * MINUTE });
    kit.startedFor.roomBy = 'trainer';
    kit.link.room(null);
    await kit.watch.settle();
    expect(said()).toEqual([
      [0, null],
      [1, null],
    ]);
  });

  it('is never in the player the iPhone keeps', async () => {
    await put(started(EVENING, DRAFT));
    expect(readPlayer(kit.store, kit.clock.now)).toEqual(started(EVENING, DRAFT));
  });

  it('is as it was after the app was closed, and nobody else’s once the person has left', async () => {
    await beginInRoom('chef');
    const again = watchKit({ store: kit.store });
    await again.opened();
    expect(again.link.view.get().wrote).toEqual({ startedAt: EVENING, by: 'chef' });
    again.link.leave('left');
    expect(again.link.view.get().wrote).toBeNull();
  });
});

describe('a workout the watch has', () => {
  it('is as the watch said, for the iPhone’s voice too', async () => {
    await fromWatch('trainer');
    expect(kit.link.view.get().wrote).toEqual({ startedAt: EVENING, by: 'trainer' });
  });

  it('is not the iPhone’s to name: what it reads later changes nothing of the watch’s', async () => {
    await fromWatch(null, started(EVENING));
    kit.books.set('item-a', 'trainer');
    kit.link.room({ live: true, people: [] });
    await kit.watch.settle();
    expect(states()).toEqual([]);
    expect(kit.link.view.get().wrote).toEqual({ startedAt: EVENING, by: null });
  });

  it('stays the same when the iPhone carries it on, and through its finish', async () => {
    await fromWatch('chef');
    kit.watch.state.near = false;
    expect(await kit.link.carryOnHere()).toBe(true);
    kit.playerNow();
    await kit.watch.settle();
    expect(inContext()).toEqual(['chef']);
    await act({ type: 'finish', now: EVENING + 25 * MINUTE });
    expect(kit.watch.context()[1]).toMatchObject({ body: { turn: 2, rev: 1, writer: 'chef' } });
  });

  it('that nobody was named for is not called a draft because the iPhone carried it on', async () => {
    await fromWatch(null);
    kit.watch.state.near = false;
    await kit.link.carryOnHere();
    kit.playerNow();
    await act({ type: 'pause', now: EVENING + 1_000 });
    expect(kit.watch.context()[1]).toMatchObject({ body: { turn: 2, rev: 1, writer: null } });
  });

  it('keeps its writer in its finish', async () => {
    await fromWatch('trainer');
    const player = { ...ended(EVENING), ...DRAFT };
    kit.watch.says.facts(kit.text('finished', { run: RUN, turn: 1, saved: true, player }));
    await kit.watch.settle();
    expect(kit.kept.runs.get().now?.state).toMatchObject({ writer: 'trainer', player });
  });
});

describe('a phone no watch can be paired with', () => {
  it('notes a draft as it begins all the same, for its voice', async () => {
    kit = watchKit();
    kit.watch.state.works = false;
    await kit.opened();
    await put(started(EVENING, DRAFT));
    expect(isDraft(kit.store, started(EVENING, DRAFT))).toBe(true);
    expect(kit.link.view.get().wrote).toBeNull();
    expect(kit.watch.contexts).toEqual([]);
  });
});
