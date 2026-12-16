// Weight on the phone (weight.ts): "Off" forgets, "Only me" keeps each season's starting value (by
// its first day, so two groups' seasons can start on different days) and the latest, Health's
// readings fill what is missing, a typed value is kept as typed, a new season starts its own
// starting value, an entry kept by an older app still reads, and the shares are kept by group.
// Every change is a new state.

import { describe, expect, it } from 'vitest';

import type { WeightReading } from '../../health/types';
import { percentFor } from '../percent';
import {
  SEASONS_KEPT,
  shareOf,
  startFrom,
  startOf,
  WEIGHT_OFF,
  WeightStateSchema,
  withMode,
  withoutShare,
  withReadings,
  withShare,
  withSharesOf,
  withTyped,
  type WeightState,
} from '../weight';

const SEASON = '2027-01-01';
const SEASON_START = new Date(2027, 0, 1);
const JANUARY = { startsOn: SEASON, at: SEASON_START };
const day = (d: number, month = 0) => new Date(2027, month, d, 8, 0);
const reading = (kg: number, at: Date): WeightReading => ({ kg, at });
const ON: WeightState = withMode(WEIGHT_OFF, 'only_me');
const SHARE = { season: SEASON, sent: -1.8, counts: -1 };

describe('the choice', () => {
  it('"Only me" starts with nothing; choosing it again keeps what is there', () => {
    expect(ON).toEqual({ mode: 'only_me', starts: {}, latest: null, shares: {} });
    const kept = withTyped(ON, 'start', 87.3, 1, SEASON);
    expect(withMode(kept, 'only_me')).toBe(kept);
  });

  it('"Off" forgets every value and every share', () => {
    const kept = withShare(withTyped(ON, 'start', 87.3, 1, SEASON), 'g-1', SHARE);
    expect(withMode(kept, 'off')).toEqual(WEIGHT_OFF);
  });

  it('nothing is kept while it is off', () => {
    expect(withTyped(WEIGHT_OFF, 'start', 87.3, 1, SEASON)).toBe(WEIGHT_OFF);
    expect(withReadings(WEIGHT_OFF, [reading(87, day(1))], JANUARY)).toBe(WEIGHT_OFF);
    expect(withShare(WEIGHT_OFF, 'g-1', SHARE)).toBe(WEIGHT_OFF);
  });
});

describe('the season', () => {
  it('a new season has its own starting value; the old season keeps its own, and the latest stays', () => {
    const kept = withTyped(withTyped(ON, 'start', 90, 1, '2026-12-01'), 'latest', 88, 2, SEASON);
    expect(startOf(kept, SEASON)).toBeNull();
    expect(startOf(kept, '2026-12-01')).toEqual({ kg: 90, source: 'typed' });
    const both = withTyped(kept, 'start', 89, 3, SEASON);
    expect(startOf(both, SEASON)?.kg).toBe(89);
    expect(startOf(both, '2026-12-01')?.kg).toBe(90);
    expect(both.latest).toEqual(kept.latest);
  });

  it('works out a percent for a given season start: two groups, two seasons', () => {
    const two = withTyped(
      withTyped(withTyped(ON, 'start', 90, 1, '2026-12-01'), 'start', 88, 2, SEASON),
      'latest',
      86.2,
      3,
      SEASON,
    );
    expect(percentFor(two, '2026-12-01')).toBe(-4.2);
    expect(percentFor(two, SEASON)).toBe(-2);
    expect(percentFor(two, '2027-02-01')).toBeNull();
    expect(percentFor(WEIGHT_OFF, SEASON)).toBeNull();
  });

  it('keeps the newest seasons only', () => {
    const many = Array.from({ length: SEASONS_KEPT + 2 }, (_, index) => `2027-0${index + 1}-01`);
    const kept = many.reduce((state, first) => withTyped(state, 'start', 80, 1, first), ON);
    expect(Object.keys(kept.starts)).toEqual(many.slice(-SEASONS_KEPT));
  });
});

describe('an entry an older app kept', () => {
  it('still reads: its season’s starting value, the latest, and no shares', () => {
    const older = {
      mode: 'only_me',
      season: SEASON,
      start: { kg: 87.3, source: 'health' },
      latest: { kg: 85.7, at: 5, source: 'typed' },
    };
    expect(WeightStateSchema.parse(older)).toEqual({
      mode: 'only_me',
      starts: { [SEASON]: { kg: 87.3, source: 'health' } },
      latest: { kg: 85.7, at: 5, source: 'typed' },
      shares: {},
    });
    expect(
      WeightStateSchema.parse({ mode: 'off', season: null, start: null, latest: null }),
    ).toEqual(WEIGHT_OFF);
  });
});

describe('the starting value from Health', () => {
  it('is the last reading up to the first day, within two weeks', () => {
    const readings = [
      reading(88, new Date(2026, 11, 20)),
      reading(87.3, SEASON_START),
      reading(86, day(5)),
    ];
    expect(startFrom(readings, SEASON_START)?.kg).toBe(87.3);
    expect(startFrom([reading(88, new Date(2026, 11, 20))], SEASON_START)?.kg).toBe(88);
    expect(startFrom([], SEASON_START)).toBeNull();
  });

  it('is the first reading after the start when none is near enough before it', () => {
    const readings = [
      reading(92, new Date(2026, 11, 1)),
      reading(87.9, day(3)),
      reading(87.1, day(9)),
    ];
    expect(startFrom(readings, SEASON_START)?.kg).toBe(87.9);
  });

  it('ignores a reading no person weighs', () => {
    expect(
      startFrom([reading(8.2, new Date(2026, 11, 30)), reading(87, day(2))], SEASON_START)?.kg,
    ).toBe(87);
  });
});

describe('readings and typed values', () => {
  it('Health fills the starting value and the latest', () => {
    const next = withReadings(ON, [reading(87.3, SEASON_START), reading(85.7, day(17))], JANUARY);
    expect(startOf(next, SEASON)).toEqual({ kg: 87.3, source: 'health' });
    expect(next.latest).toEqual({ kg: 85.7, at: day(17).getTime(), source: 'health' });
  });

  it('a typed starting value is kept over Health; a newer reading replaces the latest', () => {
    const typed = withTyped(
      withTyped(ON, 'start', 88, 1, SEASON),
      'latest',
      86,
      day(10).getTime(),
      SEASON,
    );
    const next = withReadings(
      typed,
      [reading(87.3, SEASON_START), reading(85.7, day(17))],
      JANUARY,
    );
    expect(startOf(next, SEASON)).toEqual({ kg: 88, source: 'typed' });
    expect(next.latest?.kg).toBe(85.7);
    expect(withReadings(typed, [reading(85.7, day(5))], JANUARY)).toBe(typed);
  });

  it('keeps only what the schema takes', () => {
    expect(WeightStateSchema.safeParse(withTyped(ON, 'start', 87.3, 1, SEASON)).success).toBe(true);
    expect(
      WeightStateSchema.safeParse({ ...ON, starts: { [SEASON]: { kg: 8.2, source: 'typed' } } })
        .success,
    ).toBe(false);
  });
});

describe('the shares, by group (US-303)', () => {
  it('keeps one per group, and drops one alone', () => {
    const two = withShare(withShare(ON, 'g-1', SHARE), 'g-2', { ...SHARE, season: '2027-01-11' });
    expect(shareOf(two, 'g-1')).toEqual(SHARE);
    expect(shareOf(two, 'g-2')?.season).toBe('2027-01-11');
    expect(shareOf(withoutShare(two, 'g-1'), 'g-1')).toBeNull();
    expect(shareOf(withoutShare(two, 'g-1'), 'g-2')).not.toBeNull();
    expect(withoutShare(ON, 'g-9')).toBe(ON);
  });

  it('a group the person is no longer in takes its share with it', () => {
    const two = withShare(withShare(ON, 'g-1', SHARE), 'g-2', SHARE);
    expect(Object.keys(withSharesOf(two, ['g-2']).shares)).toEqual(['g-2']);
    expect(withSharesOf(two, ['g-1', 'g-2'])).toBe(two);
  });

  it('never holds kilos in a share', () => {
    expect(Object.keys(SHARE).sort()).toEqual(['counts', 'season', 'sent']);
  });
});
