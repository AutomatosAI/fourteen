// Where the person is in their programmes (PRD-004 US-412): a hit moves its session up a step, once
// a week at most, to the weeks less one; one not hit stays; a step back is by hand; the next session
// is the one after the last finished; and what the phone keeps reads back, or as nothing.

import { describe, expect, it } from 'vitest';

import { readKept, writeKept } from '../../../lib/kept';
import { memoryStorage } from '../../../storage/encrypted-storage';
import { PROGRAMME } from '../../__tests__/fixtures';
import {
  followedOf,
  nextIndex,
  NO_STEPS,
  RECORDS_MOST,
  recordOf,
  stepOf,
  STEPS_STORAGE_KEY,
  StepsSchema,
  weekOfProgramme,
  withFinished,
  withKept,
  withoutProgramme,
  withStarted,
  withSteppedBack,
  type Steps,
} from '../record';

const ID = 'p-1';
const KEPT = withKept(NO_STEPS, ID, { type: 'strength', replyId: 'r-1', now: 1 });

type Done = Readonly<{ day: string; now: number; hit?: boolean; session?: number; id?: string }>;
const finish = (steps: Steps, { hit = true, session = 0, id = ID, ...at }: Done) =>
  withFinished(steps, { id, session, weeks: PROGRAMME.weeks, hit, ...at });
const step = (steps: Steps, session = 0) => stepOf(recordOf(steps, ID), PROGRAMME, session);

describe('stepping up', () => {
  it('a hit moves that session up one step, and no other', () => {
    const steps = finish(KEPT, { day: '2026-12-14', now: 10 });
    expect([step(steps), step(steps, 1)]).toEqual([1, 0]);
    expect(step(KEPT)).toBe(0);
  });

  it('at most once a week, Monday to Sunday', () => {
    const monday = finish(KEPT, { day: '2026-12-14', now: 10 });
    const sunday = finish(monday, { day: '2026-12-20', now: 20 });
    expect(step(sunday)).toBe(1);
    expect(step(finish(sunday, { day: '2026-12-21', now: 30 }))).toBe(2);
  });

  it('up to the weeks less one', () => {
    const weeks = ['2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11'];
    const steps = weeks.reduce((was, day, at) => finish(was, { day, now: at + 10 }), KEPT);
    expect(step(steps)).toBe(3);
  });

  it('one not hit stays where it is, and a hit later that week still counts', () => {
    const missed = finish(KEPT, { day: '2026-12-14', now: 10, hit: false });
    expect(step(missed)).toBe(0);
    expect(step(finish(missed, { day: '2026-12-16', now: 20 }))).toBe(1);
  });

  it('steps back by hand, never under the first, and not up again in that week', () => {
    const up = finish(KEPT, { day: '2026-12-14', now: 10 });
    const back = withSteppedBack(up, ID, 0, PROGRAMME);
    expect(step(back)).toBe(0);
    expect(withSteppedBack(back, ID, 0, PROGRAMME)).toBe(back);
    expect(step(finish(back, { day: '2026-12-17', now: 20 }))).toBe(0);
    expect(step(finish(back, { day: '2026-12-22', now: 30 }))).toBe(1);
  });
});

describe('the programme followed', () => {
  it('is the one kept or started last, else the newest there is', () => {
    const items = [{ id: 'p-2' }, { id: ID }];
    expect(followedOf(NO_STEPS, items)).toEqual({ id: 'p-2' });
    expect(followedOf(KEPT, items)).toEqual({ id: ID });
    const other = withStarted(KEPT, 'p-2', { now: 5, day: '2026-12-14' });
    expect(followedOf(other, items)).toEqual({ id: 'p-2' });
    expect(followedOf(other, [{ id: ID }])).toEqual({ id: ID });
    expect(followedOf(NO_STEPS, [])).toBeNull();
  });

  it('rotates: the session after the last finished, hit or not', () => {
    const next = (steps: Steps) => nextIndex(recordOf(steps, ID), 3);
    expect(nextIndex(null, 3)).toBe(0);
    const first = finish(KEPT, { day: '2026-12-14', now: 10, hit: false });
    expect(next(first)).toBe(1);
    const third = finish(first, { day: '2026-12-15', now: 20, session: 2 });
    expect(next(third)).toBe(0);
    expect(nextIndex(recordOf(first, ID), 1)).toBe(0);
  });

  it('says which week it is from the first session started, and when its weeks are over', () => {
    const week = (steps: Steps, today: string) =>
      weekOfProgramme(recordOf(steps, ID), PROGRAMME, today);
    expect(week(KEPT, '2026-12-17')).toBeNull();
    const begun = withStarted(KEPT, ID, { now: 5, day: '2026-12-17' });
    expect(week(begun, '2026-12-20')).toEqual({ week: 1, over: false });
    expect(week(begun, '2026-12-21')).toEqual({ week: 2, over: false });
    expect(week(begun, '2027-01-10')).toEqual({ week: 4, over: false });
    expect(week(begun, '2027-01-11')).toEqual({ week: 4, over: true });
    const again = withStarted(begun, ID, { now: 9, day: '2026-12-30' });
    expect(recordOf(again, ID)?.startedOn).toBe('2026-12-17');
  });

  it('kept again, stays where the person was in it', () => {
    const up = finish(KEPT, { day: '2026-12-14', now: 10 });
    const again = withKept(up, ID, { type: 'yoga', replyId: null, now: 50 });
    expect(step(again)).toBe(1);
    expect(recordOf(again, ID)).toMatchObject({ type: 'strength', replyId: 'r-1' });
  });

  it('deleted, is forgotten, and its workout finishing after writes nothing', () => {
    const gone = withoutProgramme(KEPT, ID);
    expect(gone).toEqual(NO_STEPS);
    expect(finish(gone, { day: '2026-12-14', now: 10 })).toBe(gone);
  });
});

describe('what the phone keeps', () => {
  it('reads back, and anything else as nothing', () => {
    const store = memoryStorage();
    const steps = finish(KEPT, { day: '2026-12-14', now: 10, session: 1 });
    writeKept(store, STEPS_STORAGE_KEY, steps);
    expect(readKept(store, STEPS_STORAGE_KEY, StepsSchema, NO_STEPS)).toEqual(steps);
    store.setItem(STEPS_STORAGE_KEY, JSON.stringify({ following: 3 }));
    expect(readKept(store, STEPS_STORAGE_KEY, StepsSchema, NO_STEPS)).toBe(NO_STEPS);
  });

  it('holds the programmes touched last, and reads no name the object answers to', () => {
    const many = Array.from({ length: RECORDS_MOST + 2 }, (_, at) => at).reduce(
      (was, at) => withStarted(was, `p-${at}`, { now: at, day: '2026-12-14' }),
      NO_STEPS,
    );
    expect(Object.keys(many.programmes)).toHaveLength(RECORDS_MOST);
    expect(recordOf(many, 'p-0')).toBeNull();
    expect(recordOf(many, 'constructor')).toBeNull();
  });
});
