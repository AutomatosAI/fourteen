// Weight on the phone (weight.ts): "Off" forgets, "Only me" keeps the season's starting value and
// the latest, Health's readings fill what is missing, a typed value is kept as typed, and a new
// season starts its own starting value. Every change is a new state.

import { describe, expect, it } from 'vitest';

import type { WeightReading } from '../../health/types';
import {
  forSeason,
  startFrom,
  WEIGHT_OFF,
  WeightStateSchema,
  withMode,
  withReadings,
  withTyped,
  type WeightState,
} from '../weight';

const SEASON = '2027-01-01';
const SEASON_START = new Date(2027, 0, 1);
const day = (d: number, month = 0) => new Date(2027, month, d, 8, 0);
const reading = (kg: number, at: Date): WeightReading => ({ kg, at });
const ON: WeightState = withMode(WEIGHT_OFF, 'only_me');

describe('the choice', () => {
  it('"Only me" starts with nothing; choosing it again keeps what is there', () => {
    expect(ON).toEqual({ mode: 'only_me', season: null, start: null, latest: null });
    const kept = withTyped(ON, 'start', 87.3, 1);
    expect(withMode(kept, 'only_me')).toBe(kept);
  });

  it('"Off" forgets every value', () => {
    expect(withMode(withTyped(ON, 'start', 87.3, 1), 'off')).toEqual(WEIGHT_OFF);
  });

  it('nothing is kept while it is off', () => {
    expect(withTyped(WEIGHT_OFF, 'start', 87.3, 1)).toBe(WEIGHT_OFF);
    expect(withReadings(WEIGHT_OFF, [reading(87, day(1))], SEASON_START)).toBe(WEIGHT_OFF);
    expect(forSeason(WEIGHT_OFF, SEASON)).toBe(WEIGHT_OFF);
  });
});

describe('the season', () => {
  it('a new season forgets the starting value and keeps the latest', () => {
    const kept = withTyped(
      withTyped({ ...ON, season: '2026-12-01' }, 'start', 90, 1),
      'latest',
      88,
      2,
    );
    const next = forSeason(kept, SEASON);
    expect(next.season).toBe(SEASON);
    expect(next.start).toBeNull();
    expect(next.latest).toEqual(kept.latest);
  });

  it('the same season changes nothing', () => {
    const kept = { ...ON, season: SEASON };
    expect(forSeason(kept, SEASON)).toBe(kept);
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
    const next = withReadings(
      ON,
      [reading(87.3, SEASON_START), reading(85.7, day(17))],
      SEASON_START,
    );
    expect(next.start).toEqual({ kg: 87.3, source: 'health' });
    expect(next.latest).toEqual({ kg: 85.7, at: day(17).getTime(), source: 'health' });
  });

  it('a typed starting value is kept over Health; a newer reading replaces the latest', () => {
    const typed = withTyped(withTyped(ON, 'start', 88, 1), 'latest', 86, day(10).getTime());
    const next = withReadings(
      typed,
      [reading(87.3, SEASON_START), reading(85.7, day(17))],
      SEASON_START,
    );
    expect(next.start).toEqual({ kg: 88, source: 'typed' });
    expect(next.latest?.kg).toBe(85.7);
    const older = withReadings(typed, [reading(85.7, day(5))], SEASON_START);
    expect(older.latest).toEqual(typed.latest);
  });

  it('keeps only what the schema takes', () => {
    expect(WeightStateSchema.safeParse(withTyped(ON, 'start', 87.3, 1)).success).toBe(true);
    expect(
      WeightStateSchema.safeParse({ ...ON, start: { kg: 8.2, source: 'typed' } }).success,
    ).toBe(false);
  });
});
