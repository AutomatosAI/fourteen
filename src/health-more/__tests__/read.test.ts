// US-210's figures read from the phone's store into what a card shows, over the fake store: steps
// today and from Monday, the newest session this week with a distance, last night's sleep and the
// latest resting heart rate with "Since you stopped"; nothing when the store does not allow a kind,
// has none, fails, or the person left while it was read.

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { addDays } from '../../lib/calendar';
import { logger } from '../../lib/logger';
import { fakePort, workout } from '../../health/__tests__/fake-port';
import type { DayFigure } from '../../health/types';
import { readKind, type ReadContext } from '../read';

const TODAY = '2027-01-20';
const at = (day: number, hour: number) => new Date(2027, 0, day, hour);

const days = (first: string, count: number, value: number): DayFigure[] =>
  Array.from({ length: count }, (_, index) => ({ day: addDays(first, index), value }));

function context(port: ReturnType<typeof fakePort>, live = true): ReadContext {
  return {
    port,
    today: TODAY,
    nowMs: at(20, 21).getTime(),
    startsOn: '2027-01-01',
    live: () => live,
  };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('each kind’s figures', () => {
  it('steps: today, and the week from Monday', async () => {
    const port = fakePort({
      steps: [
        { day: '2027-01-17', value: 9999 },
        { day: '2027-01-18', value: 5000 },
        { day: '2027-01-19', value: 3000 },
        { day: TODAY, value: 1000 },
      ],
    });
    expect(await readKind('steps', context(port))).toEqual({
      kind: 'steps',
      today: 1000,
      week: 9000,
    });
  });

  it('distance: the newest session of the last seven days that has one', async () => {
    const port = fakePort({
      workouts: [
        workout('old', { day: 10, hour: 8 }, 30, 'run'),
        workout('b', { day: 19, hour: 8 }, 30, 'run'),
        workout('c', { day: 20, hour: 8 }, 30),
      ],
      distances: { old: 9000, b: 5230 },
    });
    expect(await readKind('distance', context(port))).toEqual({
      kind: 'distance',
      type: 'run',
      day: '2027-01-19',
      metres: 5230,
    });
  });

  it('sleep: last night, and the week beside the two weeks before', async () => {
    const night = (day: number, hours: number) => ({
      from: at(day - 1, 23),
      to: new Date(at(day - 1, 23).getTime() + hours * 3_600_000),
    });
    const before = Array.from({ length: 14 }, (_, index) => night(index - 12, 6));
    const now = Array.from({ length: 7 }, (_, index) => night(14 + index, 7.5));
    const found = await readKind('sleep', context(fakePort({ sleep: [...before, ...now] })));
    expect(found).toEqual({ kind: 'sleep', lastNight: 7.5, since: { now: 7.5, was: 6 } });
  });

  it('resting heart rate: the latest, and the week beside the two weeks before', async () => {
    const restingHeart = [...days('2026-12-18', 14, 64), ...days('2027-01-14', 7, 61)];
    expect(await readKind('restingHeart', context(fakePort({ restingHeart })))).toEqual({
      kind: 'restingHeart',
      latest: 61,
      since: { now: 61, was: 64 },
    });
  });

  it('no "Since you stopped" without the season’s first day', async () => {
    const restingHeart = [...days('2026-12-18', 14, 64), ...days('2027-01-14', 7, 61)];
    const ctx = { ...context(fakePort({ restingHeart })), startsOn: null };
    expect(await readKind('restingHeart', ctx)).toMatchObject({ since: null });
  });
});

describe('nothing to show', () => {
  it('when the store has none of a kind', async () => {
    const port = fakePort();
    for (const kind of ['steps', 'distance', 'sleep', 'restingHeart'] as const) {
      expect(await readKind(kind, context(port)), kind).toBeNull();
    }
  });

  it('when the store does not allow it, without reading it', async () => {
    const port = fakePort({ steps: [{ day: TODAY, value: 10 }] });
    port.allowed.delete('steps');
    const stepsByDay = vi.spyOn(port, 'stepsByDay');
    expect(await readKind('steps', context(port))).toBeNull();
    expect(stepsByDay).not.toHaveBeenCalled();
  });

  it('when the person left while it was read', async () => {
    const port = fakePort({ steps: [{ day: TODAY, value: 10 }] });
    expect(await readKind('steps', context(port, false))).toBeNull();
  });

  it('when the store fails, logging the failure’s class and no figure', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const port = { ...fakePort(), stepsByDay: async () => Promise.reject(new TypeError('gone')) };
    expect(await readKind('steps', context(port))).toBeNull();
    expect(warn).toHaveBeenCalledWith('[health] could not read from Health', 'TypeError');
  });
});
