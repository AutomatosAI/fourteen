// What the iPhone leaves for the watch, and when (docs/watch-link.md, How it is carried and `note`):
// the context is the whole of how things are, sent when it changes and not before Today is read; the
// workouts go as files, each once, under names no two share.

import { beforeEach, describe, expect, it } from 'vitest';

import { writePlayer } from '../../workouts/kept';
import { playerReducer } from '../../workouts/player';
import { readMessage, type Message } from '../messages';
import { SAID_AGAIN_MS } from '../send';
import { SENT_AGAIN_MS } from '../shelf';
import { ended, EVENING, MINUTE, noteInput, started, thing, watchKit, type Kit } from './kit';

let kit: Kit;
const kinds = () => kit.watch.context().map((message) => message.kind);
const note = () => kit.watch.context()[0] as Extract<Message, { kind: 'note' }>;
const names = () => kit.watch.files.map((uri) => uri.split('/').pop());
const shelve = async (...titles: readonly string[]) => {
  kit.link.shelve({ next: null, book: titles.map((title) => thing(title)), mine: undefined });
  await kit.watch.settle();
};
const held = async (ids: readonly string[], at = kit.clock.now) => {
  kit.watch.says.context([kit.text('held', { workouts: [...ids] }, { at })]);
  await kit.watch.settle();
};

beforeEach(() => {
  kit = watchKit();
});

describe('the note', () => {
  it('is not sent before Today has been read for the person: what the watch had stays', async () => {
    kit.link.start();
    await kit.link.person('user_tom');
    await kit.watch.settle();
    expect(kit.watch.contexts).toEqual([]);
  });

  it('is sent though Today was read before it was known whose it is', async () => {
    kit.link.start();
    kit.link.note(noteInput());
    await kit.watch.settle();
    expect(kit.watch.contexts).toEqual([]);
    await kit.link.person('user_tom');
    await kit.watch.settle();
    expect(kinds()).toEqual(['note']);
  });

  it('is sent once for the same figures, and again when one changes', async () => {
    await kit.opened();
    kit.link.note(noteInput());
    kit.link.front();
    await kit.watch.settle();
    expect(kit.watch.contexts).toHaveLength(1);
    kit.link.note(noteInput({ group: { trainedToday: [] } }));
    await kit.watch.settle();
    expect(kit.watch.contexts).toHaveLength(2);
    expect(note().body.trainedToday).toBe(0);
  });

  it('is made again on coming to the front with one over twelve hours old', async () => {
    await kit.opened();
    const before = note();
    kit.clock.now += SAID_AGAIN_MS + 1;
    kit.link.front();
    await kit.watch.settle();
    expect(note()).toMatchObject({ at: kit.clock.now, body: before.body });
    expect(note().id).not.toBe(before.id);
  });

  it('is told to another watch, or one that has just been given Fourteen', async () => {
    kit.watch.state.ready = false;
    await kit.opened();
    expect(kit.watch.contexts).toEqual([]);
    kit.watch.state.ready = true;
    kit.watch.says.changed('watch');
    await kit.watch.settle();
    expect(kinds()).toEqual(['note']);
    kit.watch.says.changed('watch');
    await kit.watch.settle();
    expect(kit.watch.contexts).toHaveLength(2);
  });
});

describe('the workouts', () => {
  beforeEach(() => kit.opened());

  it('are named in the note, which goes first, and each is a file of its own', async () => {
    await shelve('Legs', 'Push');
    const ids = note().body.workouts.map((row) => row.id);
    expect(names()).toEqual(ids.map((id) => `${id}.json`));
    expect(new Set(names()).size).toBe(2);
    for (const id of ids) {
      expect(readMessage(kit.files.get(id), 'phone').message).toMatchObject({
        kind: 'workout',
        id,
      });
    }
  });

  it('go only when one is new or changed', async () => {
    await shelve('Legs', 'Push');
    await shelve('Legs', 'Push');
    expect(names()).toHaveLength(2);
    await shelve('Push', 'Pull');
    expect(names()).toHaveLength(3);
    expect(new Set(names()).size).toBe(3);
  });

  it('are at most eleven', async () => {
    await shelve(...Array.from({ length: 20 }, (_, at) => `Workout ${at}`));
    expect(note().body.workouts).toHaveLength(11);
    expect(names()).toHaveLength(11);
  });

  it('go again when the watch says it does not have one, and not while it is on its way', async () => {
    await shelve('Legs', 'Push');
    const [legs, push] = note().body.workouts.map((row) => row.id);
    kit.clock.now += MINUTE;
    await held([legs ?? '']);
    expect(names()).toHaveLength(2);
    kit.watch.state.going = [];
    // it went a moment ago: not again and again, were the watch to refuse it each time
    kit.clock.now += MINUTE;
    await held([legs ?? '']);
    expect(names()).toHaveLength(2);
    kit.clock.now += SENT_AGAIN_MS;
    await held([legs ?? '']);
    expect(names()).toHaveLength(3);
    expect(names().at(-1)).toBe(`${push}.json`);
  });

  it('do not go again for a word the watch said before they had arrived', async () => {
    await shelve('Legs', 'Push');
    const before = kit.clock.now + 1;
    kit.clock.now += MINUTE;
    kit.watch.files.forEach((uri) => kit.watch.says.file(uri, true));
    await held([], before);
    expect(names()).toHaveLength(2);
    expect(kit.files.size).toBe(0);
  });

  it('go again after one was lost on its way, or not taken', async () => {
    kit.watch.state.fails.file = true;
    await shelve('Legs');
    expect(names()).toEqual([]);
    expect(kit.files.size).toBe(0);
    kit.watch.state.fails.file = false;
    kit.link.front();
    await kit.watch.settle();
    expect(names()).toHaveLength(1);
    kit.watch.says.file(kit.watch.files[0] ?? '', false);
    kit.link.front();
    await kit.watch.settle();
    expect(names()).toHaveLength(2);
  });

  it('are known after the app was closed, by the same names, and none goes twice', async () => {
    await shelve('Legs');
    const ids = note().body.workouts;
    const again = watchKit({ store: kit.store });
    await again.opened();
    again.link.shelve({ next: null, book: [thing('Legs')], mine: undefined });
    await again.watch.settle();
    expect(again.watch.files).toEqual([]);
    expect(again.watch.context()).toMatchObject([{ body: { workouts: ids } }]);
  });
});

describe('the workout under way and its room', () => {
  beforeEach(() => kit.opened());
  const others = [
    { displayName: 'Tom', you: true, state: 'going', step: 3, steps: 8 },
    { displayName: 'Émile Zola', you: false, state: 'paused', step: 9, steps: 8 },
  ] as const;

  it('is in the context after the note, and the room after that', async () => {
    kit.link.room({ live: true, people: others });
    await kit.watch.settle();
    expect(kinds()).toEqual(['note']);
    writePlayer(kit.store, started(EVENING));
    kit.playerNow();
    await kit.watch.settle();
    expect(kinds()).toEqual(['note', 'state', 'room']);
    const room = kit.watch.context()[2];
    expect(room?.body).toMatchObject({
      live: true,
      people: [{ initial: 'É', state: 'paused', step: 8, steps: 8 }],
    });
    expect(JSON.stringify(room)).not.toMatch(/mile|Zola|Tom/);
  });

  it('the room is there with no workout beside it while the watch has that', async () => {
    kit.link.room({ live: true, people: others });
    const run = 'run-on-the-watch-01';
    const state = kit.text('state', {
      run,
      turn: 1,
      rev: 0,
      writer: null,
      player: started(EVENING),
    });
    kit.watch.says.message(kit.asMessage(state), false);
    kit.link.room({ live: false, people: others });
    await kit.watch.settle();
    expect(kinds()).toEqual(['note', 'room']);
    expect(kit.watch.context()[1]).toMatchObject({ body: { run, live: false } });
    const over = playerReducer(started(EVENING), { type: 'finish', now: EVENING + MINUTE });
    kit.watch.says.context([
      kit.text('state', { run, turn: 1, rev: 1, writer: null, player: over }),
    ]);
    await kit.watch.settle();
    expect(kinds()).toEqual(['note']);
  });

  it('the room is said as it changes, and leaves when it is over', async () => {
    writePlayer(kit.store, started(EVENING));
    kit.playerNow();
    kit.link.room({ live: true, people: others });
    kit.link.room({ live: true, people: others });
    kit.link.room({ live: false, people: others });
    await kit.watch.settle();
    expect(kit.watch.messages().filter((message) => message.kind === 'room')).toHaveLength(2);
    kit.link.room(null);
    await kit.watch.settle();
    expect(kinds()).toEqual(['note', 'state']);
  });

  it('a finish stays until its day is over', async () => {
    const at = EVENING - 30 * MINUTE;
    writePlayer(kit.store, started(at));
    kit.clock.now = at;
    kit.playerNow();
    kit.clock.now = EVENING;
    writePlayer(kit.store, ended(at));
    kit.playerNow();
    kit.store.removeItem('fourteen.workout');
    kit.playerNow();
    await kit.watch.settle();
    expect(kit.watch.context()[1]).toMatchObject({
      body: { rev: 1, player: { finishedAt: EVENING - 5 * MINUTE } },
    });
    kit.clock.now += 24 * 60 * MINUTE;
    kit.link.front();
    await kit.watch.settle();
    expect(kinds()).toEqual(['note']);
  });
});

describe('a phone with no watch', () => {
  it('sends nothing, keeps nothing and says no to everything', async () => {
    kit.watch.state.works = false;
    kit.link.start();
    await kit.link.person('user_tom');
    kit.link.note(noteInput());
    kit.link.shelve({ next: null, book: [thing('Legs')], mine: undefined });
    kit.link.room({ live: true, people: [] });
    kit.link.front();
    kit.link.signedOut();
    kit.link.leave('left');
    await kit.watch.settle();
    expect(kit.watch.contexts).toEqual([]);
    expect(kit.watch.sent).toEqual([]);
    expect(kit.store.keys()).toEqual([]);
    expect(await kit.link.ask({ action: 'pause', step: null })).toEqual({ kind: 'away' });
    expect(await kit.link.carryOnHere()).toBe(false);
  });
});
