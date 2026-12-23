// The facts the watch sends (docs/watch-link.md, Facts, sent and handled): kept before they are named
// as handled, taken once, in order, and only for the person they are of.

import { beforeEach, describe, expect, it } from 'vitest';

import { advanceGeneration } from '../../session/generation';
import { keepWaiting, readWaiting } from '../../today/outbox';
import { readPlayer, writePlayer } from '../../workouts/kept';
import {
  BOB,
  ended,
  EVENING,
  MINUTE,
  noteInput,
  started,
  thing,
  TOM,
  watchKit,
  type Kit,
} from './kit';

let kit: Kit;
const DAY = '2027-06-17';
const ID = 'fact-0000-0000-0001';

const handled = () => {
  const [note] = kit.watch.context();
  return note?.kind === 'note' ? note.body.handled : null;
};
const dry = (answer: 'dry' | 'drink', stamp = {}) => kit.text('dry', { day: DAY, answer }, stamp);

beforeEach(async () => {
  kit = watchKit();
  await kit.opened();
});

describe('a dry answer', () => {
  it('goes into the phone’s own outbox, given when it was tapped, and is named as handled', async () => {
    const at = EVENING - 90_000;
    kit.watch.says.facts(dry('drink', { id: ID, at }));
    await kit.watch.settle();
    const givenAt = new Date(at).toISOString();
    expect(readWaiting(kit.store)).toEqual([{ date: DAY, answer: 'drink', givenAt }]);
    expect(handled()).toEqual([ID]);
    expect(kit.phone.dry).toBe(1);
  });

  it('takes the question away before the server has it, and no answer crosses back', async () => {
    kit.watch.says.facts(dry('dry', { id: ID }));
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ body: { askDry: null } }]);
    expect(kit.watch.contexts.at(-1)?.fourteen[0]).not.toMatch(/"(dry|drink)"/);
  });

  it('changes nothing the second time, and stays named', async () => {
    kit.watch.says.facts(dry('dry', { id: ID }));
    await kit.watch.settle();
    kit.store.removeItem('fourteen.dry-answers-waiting');
    kit.watch.says.facts(dry('dry', { id: ID }));
    await kit.watch.settle();
    expect(readWaiting(kit.store)).toEqual([]);
    expect(handled()).toEqual([ID]);
  });

  it('gives way to an answer given later on the phone, and is handled all the same', async () => {
    const givenAt = new Date(EVENING).toISOString();
    keepWaiting(kit.store, { date: DAY, answer: 'drink', givenAt });
    kit.watch.says.facts(dry('dry', { id: ID, at: EVENING - 1 }));
    await kit.watch.settle();
    expect(readWaiting(kit.store)).toEqual([{ date: DAY, answer: 'drink', givenAt }]);
    expect(handled()).toEqual([ID]);
  });

  it('gives way to one the server had later', async () => {
    const answeredAt = new Date(EVENING).toISOString();
    kit.link.note(noteInput({ dry: { today: { date: DAY, answer: 'drink', answeredAt } } }));
    kit.watch.says.facts(dry('dry', { id: ID, at: EVENING - 1 }));
    await kit.watch.settle();
    expect(readWaiting(kit.store)).toEqual([]);
    expect(handled()).toEqual([ID]);
  });

  it('takes the later of two that came out of order', async () => {
    kit.watch.says.facts(dry('drink', { at: EVENING - 1 }), dry('dry', { at: EVENING - 5_000 }));
    await kit.watch.settle();
    expect(readWaiting(kit.store)).toMatchObject([{ answer: 'drink' }]);
    expect(handled()).toHaveLength(2);
  });
});

describe('what is not kept is not called handled', () => {
  it('when the phone’s store is memory alone', async () => {
    kit.phone.persistent = false;
    kit.watch.says.facts(dry('dry'));
    await kit.watch.settle();
    expect(handled()).toEqual([]);
    expect(readWaiting(kit.store)).toEqual([]);
  });

  it('when the store refuses it', async () => {
    const full = {
      ...kit.store,
      setItem: () => {
        throw new Error('disk');
      },
    };
    const other = watchKit({ store: full });
    other.link.start();
    other.watch.says.facts(dry('dry'));
    await other.watch.settle();
    expect(other.kept.link.get()?.handled).toEqual([]);
    expect(other.watch.contexts).toEqual([]);
  });

  it('when it is of another version: the watch keeps it', async () => {
    const newer = dry('dry').replace('"v":1', '"v":2');
    kit.watch.says.facts(newer);
    await kit.watch.settle();
    expect(handled()).toEqual([]);
    expect(readWaiting(kit.store)).toEqual([]);
  });
});

describe('whose fact it is', () => {
  it('one for anybody else is never handled and never named', async () => {
    kit.watch.says.facts(dry('dry', { mark: 'somebody-else-s-mark' }));
    await kit.watch.settle();
    expect(readWaiting(kit.store)).toEqual([]);
    expect(handled()).toEqual([]);
  });

  it('none is taken from the moment they start to leave, nor with nobody here', async () => {
    const late = dry('dry');
    advanceGeneration();
    kit.watch.says.facts(late);
    expect(readWaiting(kit.store)).toEqual([]);
    kit.link.leave('ended');
    kit.watch.says.facts(late);
    expect(readWaiting(kit.store)).toEqual([]);
    await kit.link.person(TOM);
    kit.watch.says.facts(late);
    expect(readWaiting(kit.store)).toHaveLength(1);
  });

  it('one left on the watch by the last person is not the next one’s', async () => {
    const theirs = dry('drink');
    advanceGeneration();
    kit.link.leave('ended');
    await kit.link.person(BOB);
    kit.watch.says.facts(theirs);
    expect(readWaiting(kit.store)).toEqual([]);
  });

  it('is handled in the background too, before anybody has said who is signed in', async () => {
    const text = dry('dry', { id: ID });
    const later = watchKit({ store: kit.store });
    later.link.start();
    later.watch.says.facts(text);
    await later.watch.settle();
    expect(readWaiting(kit.store)).toHaveLength(1);
    expect(later.watch.context()).toMatchObject([{ kind: 'note', body: { handled: [ID] } }]);
  });
});

describe('a workout the watch had', () => {
  const RUN = 'run-0000-0000-0001';
  const fact = (at: number, more: object = {}, stamp = {}) =>
    kit.text('finished', { run: RUN, turn: 1, saved: false, player: ended(at), ...more }, stamp);
  const EARLIER = EVENING - 60 * MINUTE;

  it('is the finished workout here, does what a finish does, once, and is handled', async () => {
    kit.watch.says.facts(fact(EARLIER, {}, { id: ID }), fact(EARLIER, {}, { id: ID }));
    await kit.watch.settle();
    expect(readPlayer(kit.store, EVENING)).toEqual(ended(EARLIER));
    expect(kit.phone.results).toEqual([[ended(EARLIER), false]]);
    expect(handled()).toEqual([ID]);
  });

  it('is done once though it comes again under another id', async () => {
    kit.watch.says.facts(fact(EARLIER));
    kit.watch.says.facts(fact(EARLIER));
    expect(kit.phone.results).toHaveLength(1);
  });

  it('is known to be in Apple Health when the watch saved it', async () => {
    kit.watch.says.facts(fact(EARLIER, { saved: true }));
    expect(kit.link.savedByWatch(ended(EARLIER))).toBe(true);
    expect(kit.link.savedByWatch(ended(EVENING))).toBe(false);
  });

  it('is not sent back to the watch as the iPhone’s own', async () => {
    kit.watch.says.facts(fact(EARLIER));
    kit.playerNow();
    await kit.watch.settle();
    expect(kit.watch.context()).toHaveLength(1);
    expect(kit.watch.messages()).toEqual([]);
  });

  it('waits while the iPhone has a workout of its own, kept and handled', async () => {
    writePlayer(kit.store, started(EVENING));
    kit.playerNow();
    kit.watch.says.facts(fact(EARLIER, {}, { id: ID }));
    await kit.watch.settle();
    expect(readPlayer(kit.store, EVENING)?.startedAt).toBe(EVENING);
    expect(kit.phone.results).toHaveLength(1);
    expect(handled()).toEqual([ID]);
    kit.store.removeItem('fourteen.workout');
    kit.playerNow();
    expect(readPlayer(kit.store, EVENING)).toEqual(ended(EARLIER));
  });

  it('changes nothing when the iPhone had carried it on, and is handled all the same', async () => {
    const run = kit.text('state', {
      run: RUN,
      turn: 1,
      rev: 0,
      writer: null,
      player: started(EARLIER),
    });
    kit.watch.says.message(kit.asMessage(run), false);
    kit.watch.state.near = false;
    expect(await kit.link.carryOnHere()).toBe(true);
    const mine = readPlayer(kit.store, EVENING);
    kit.watch.says.facts(fact(EARLIER, {}, { id: ID }));
    await kit.watch.settle();
    expect(kit.phone.results).toEqual([]);
    expect(readPlayer(kit.store, EVENING)).toEqual(mine);
    expect(handled()).toEqual([ID]);
  });

  it('says it was the programme followed when that is the one the watch was given', async () => {
    const programme = { id: 'p-1', session: 0, weeks: 4 };
    kit.link.shelve({ next: thing('Legs', { programme }), book: [], mine: undefined });
    kit.watch.says.facts(fact(EARLIER, { player: { ...ended(EARLIER), programme } }));
    expect(kit.phone.results).toEqual([[{ ...ended(EARLIER), programme }, true]]);
  });

  it('is kept but not shown once its day has gone', async () => {
    const old = EVENING - 3 * 24 * 60 * MINUTE;
    kit.watch.says.facts(fact(old, {}, { id: ID }));
    await kit.watch.settle();
    expect(readPlayer(kit.store, EVENING)).toBeNull();
    expect(kit.phone.results).toHaveLength(1);
    expect(handled()).toEqual([ID]);
  });
});
