// Every way out of the session, and what the watch is told (docs/watch-link.md, Marks and every way of
// clearing). Written before the link: what crosses, what is kept and what is cleared.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient, createQueryPersister } from '../../api/query-client';
import { advanceGeneration } from '../../session/generation';
import { createLeave } from '../../session/leave';
import { LINK_STORAGE_KEY } from '../kept';
import { leaveWatch, whenLeaving } from '../on-leave';
import { BOB, EVENING, noteInput, started, thing, TOM, watchKit, type Kit } from './kit';
import { writePlayer } from '../../workouts/kept';

let kit: Kit;

/** What src/session/leave.ts does, in its order: the generation, the store emptied, then the watch. */
function leave(how: 'left' | 'ended') {
  advanceGeneration();
  kit.store.keys().forEach((key) => kit.store.removeItem(key));
  kit.link.leave(how);
}
const NO_CLEAR = [expect.objectContaining({ kind: 'note' })];

beforeEach(async () => {
  kit = watchKit();
  await kit.opened();
});

afterEach(() => whenLeaving(null));

describe('signing out, leaving the last group and deleting everything', () => {
  it.each([
    ['signing out', () => leave('left')],
    ['leaving the last group', () => kit.link.noGroup()],
  ])('%s: a clear with no mark, alone, and the mark is forgotten', async (_, go) => {
    expect(kit.watch.context()).toEqual(NO_CLEAR);
    const mark = kit.mark();
    go();
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark: null }]);
    expect(kit.kept.link.get()).toBeNull();
    expect(JSON.stringify(kit.store.keys().map((key) => kit.store.getItem(key)))).not.toContain(
      mark,
    );
    expect(kit.files.size).toBe(0);
  });

  it('a delete of everything goes the same way, though the session ends as one ended for it', async () => {
    whenLeaving({ leave: kit.link.leave, deleting: () => true });
    leaveWatch('ended');
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark: null }]);
    expect(kit.kept.link.get()).toBeNull();
  });

  it('the same person has a new mark after that', async () => {
    const mark = kit.mark();
    leave('left');
    await kit.link.person(TOM);
    expect(kit.mark()).not.toBe(mark);
    expect(kit.kept.link.get()?.handled).toEqual([]);
  });

  it('says so though the watch is away, and again when the first was refused', async () => {
    kit.watch.state.near = false;
    kit.watch.state.ready = false;
    leave('left');
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark: null }]);
  });

  it('tries again when the clear was not taken', async () => {
    kit.watch.state.fails.context = true;
    leave('left');
    await kit.watch.settle();
    expect(kit.watch.context()).toEqual(NO_CLEAR);
    kit.watch.state.fails.context = false;
    kit.watch.says.changed('watch');
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark: null }]);
  });
});

describe('a session that ended by itself', () => {
  it('a clear with the mark; the mark, the facts handled and the print are kept', async () => {
    kit.watch.says.facts(kit.text('dry', { day: '2027-06-17', answer: 'dry' }));
    await kit.watch.settle();
    const before = kit.kept.link.get();
    leave('ended');
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark: before?.mark }]);
    expect(kit.kept.link.get()).toEqual({ ...before, ended: true });
    expect(before?.handled).toHaveLength(1);
    // and nothing else of theirs came back into the store the leave emptied
    expect(
      kit.store
        .keys()
        .filter((key) => key !== LINK_STORAGE_KEY)
        .map((key) => kit.store.getItem(key)),
    ).toEqual([
      '{"rows":[],"last":null}',
      '{"now":null,"past":[],"waiting":[],"shown":null,"draftAt":null}',
    ]);
  });

  it('keeps a print that names nobody', () => {
    expect(kit.store.getItem(LINK_STORAGE_KEY)).not.toContain(TOM);
    expect(kit.kept.link.get()?.print).toMatch(/^[0-9a-f]{64}$/);
  });

  it('the same person is known again: the same mark, and a note once Today is read', async () => {
    const mark = kit.mark();
    leave('ended');
    await kit.link.person(TOM);
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear' }]);
    kit.link.note(noteInput());
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'note', mark }]);
  });

  it('somebody else has a new mark, and nothing of the last person’s', async () => {
    const mark = kit.mark();
    leave('ended');
    await kit.link.person(BOB);
    expect(kit.mark()).not.toBe(mark);
    expect(kit.kept.link.get()).toMatchObject({ handled: [], ended: false });
  });

  it('is said the same way when Clerk says so before the leave has run, and then the leave decides', async () => {
    const mark = kit.mark();
    kit.link.signedOut();
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark }]);
    leave('left');
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark: null }]);
    expect(kit.kept.link.get()).toBeNull();
  });

  it('stays known when the leave ends it a second time', async () => {
    const mark = kit.mark();
    leave('ended');
    leave('ended');
    await kit.link.person(TOM);
    expect(kit.mark()).toBe(mark);
  });
});

describe('a new install, or a launch with nobody signed in', () => {
  it('the first thing sent is a clear with no mark', async () => {
    kit = watchKit();
    kit.link.start();
    await kit.watch.settle();
    expect(kit.watch.contexts).toEqual([]);
    kit.link.signedOut();
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark: null }]);
  });
});

describe('nothing of a person crosses once they are going', () => {
  it('not a note, a workout, a state or a room, from the leave’s first step', async () => {
    const contexts = kit.watch.contexts.length;
    advanceGeneration();
    kit.link.note(noteInput({ week: null }));
    kit.link.shelve({ next: null, book: [thing('Legs')], sources: {} });
    writePlayer(kit.store, started(EVENING));
    kit.playerNow();
    kit.link.room({ live: true, people: [] });
    await kit.watch.settle();
    expect(kit.watch.contexts).toHaveLength(contexts);
    expect(kit.watch.sent).toEqual([]);
    expect(kit.watch.files).toEqual([]);
  });

  it('not a workout still to be handed over when they go', async () => {
    const book = [thing('One'), thing('Two'), thing('Three')];
    kit.link.shelve({ next: null, book, sources: {} });
    const send = kit.watch.wire.sendFile;
    vi.spyOn(kit.watch.files, 'push').mockImplementationOnce((uri: string) => {
      leave('left');
      return Array.prototype.push.call(kit.watch.files, uri);
    });
    await kit.watch.settle();
    expect(send).toBeDefined();
    expect(kit.watch.files).toHaveLength(1);
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark: null }]);
    expect(kit.kept.shelf.get().rows).toEqual([]);
  });

  it('nor does one who left while they were being looked for come back', async () => {
    const coming = kit.link.person(BOB);
    leave('left');
    await coming;
    await kit.watch.settle();
    expect(kit.kept.link.get()).toBeNull();
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark: null }]);
  });

  it('a clear is the last word though a note was still on its way', async () => {
    let arrives: () => void = () => undefined;
    kit.watch.state.slow = new Promise<void>((done) => {
      arrives = done;
    });
    kit.link.note(noteInput({ week: null }));
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'note', body: { week: null } }]);
    leave('left');
    arrives();
    await kit.watch.settle();
    kit.link.front();
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark: null }]);
  });

  it('somebody else is known for that though no leave was seen, and nothing of the last goes to them', async () => {
    const mark = kit.mark();
    kit.link.shelve({ next: null, book: [thing('Legs')], sources: {} });
    await kit.watch.settle();
    const contexts = kit.watch.contexts.length;
    await kit.link.person(BOB);
    await kit.watch.settle();
    expect(kit.mark()).not.toBe(mark);
    expect(kit.watch.contexts.slice(contexts)).toEqual([]);
    expect(kit.kept.note.get()).toBeNull();
    expect(kit.kept.shelf.get().rows).toEqual([]);
  });
});

describe('the one leave path, as the app runs it', () => {
  const leaving = () => {
    whenLeaving({ leave: kit.link.leave, deleting: () => false });
    const keys = { keys: async () => [], remove: async () => undefined };
    return createLeave({
      queryClient: createQueryClient(),
      persister: createQueryPersister(kit.store),
      provider: { signOut: async () => undefined },
      keys,
      storage: () => kit.store,
      storagePersistent: () => true,
    });
  };

  it('Sign out: everything goes, and the store holds nothing of whose it was', async () => {
    await leaving().signOut();
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark: null }]);
    expect(kit.store.getItem(LINK_STORAGE_KEY)).toBeNull();
  });

  it('an ended session: the mark is still there once the store has been emptied', async () => {
    const mark = kit.mark();
    await leaving().endSession();
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark }]);
    expect(kit.kept.link.get()).toMatchObject({ mark, ended: true });
  });
});

describe('leaveWatch', () => {
  it('never stops the leave, and logs only what kind of failure it was', () => {
    whenLeaving({
      leave: () => {
        throw new TypeError('Tom could not be cleared');
      },
      deleting: () => false,
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(() => leaveWatch('left')).not.toThrow();
    expect(warn).toHaveBeenCalledWith('[watch] the watch was not cleared', 'TypeError');
    warn.mockRestore();
  });

  it('does nothing where there is no link', () => {
    whenLeaving(null);
    expect(() => leaveWatch('ended')).not.toThrow();
  });
});
