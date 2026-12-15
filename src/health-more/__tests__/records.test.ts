// US-210's records in the app's shapes: a mean a local day, the stores' step totals, asleep stretches
// from each store, overlaps merged so no minute counts twice, and hours by the morning woken.

import { describe, expect, it } from 'vitest';

import {
  asleepFromAndroid,
  asleepFromApple,
  hoursByNight,
  meanByDay,
  mergedSpans,
  metresOf,
  stepsFromApple,
} from '../records';

const at = (day: number, hour: number, minute = 0) => new Date(2027, 0, day, hour, minute);

describe('a figure a day', () => {
  it('is the mean of the day’s readings on the phone’s clock, unreadable ones left out', () => {
    expect(
      meanByDay([
        { at: at(3, 7), value: 60 },
        { at: at(3, 21), value: 64 },
        { at: at(4, 7), value: 59 },
        { at: new Date(Number.NaN), value: 70 },
        { at: at(4, 8), value: Number.NaN },
      ]),
    ).toEqual([
      { day: '2027-01-03', value: 62 },
      { day: '2027-01-04', value: 59 },
    ]);
  });

  it('takes HealthKit’s day totals only for the days asked, rounded', () => {
    expect(
      stepsFromApple(
        [
          { startDate: at(3, 0), sumQuantity: { quantity: 100.6 } },
          { startDate: at(9, 0), sumQuantity: { quantity: 5 } },
          { sumQuantity: { quantity: 5 } },
        ],
        ['2027-01-03'],
      ),
    ).toEqual([{ day: '2027-01-03', value: 101 }]);
  });
});

describe('asleep', () => {
  it('counts Apple Health’s asleep values, never in bed or awake', () => {
    const sample = (value: number) => ({ startDate: at(3, 23), endDate: at(4, 6), value });
    expect(asleepFromApple([0, 1, 2, 3, 4, 5].map(sample))).toHaveLength(4);
  });

  it('counts Health Connect’s sleeping stages, or the whole session when it has none', () => {
    const iso = (date: Date) => date.toISOString();
    const stage = (kind: number) => ({
      startTime: iso(at(4, 1)),
      endTime: iso(at(4, 2)),
      stage: kind,
    });
    const staged = {
      startTime: iso(at(3, 23)),
      endTime: iso(at(4, 6)),
      stages: [1, 2, 3, 4, 5, 6].map(stage),
    };
    const whole = { startTime: iso(at(5, 23)), endTime: iso(at(6, 7)) };
    expect(asleepFromAndroid([staged])).toHaveLength(4);
    expect(asleepFromAndroid([whole])).toEqual([{ from: at(5, 23), to: at(6, 7) }]);
  });

  it('drops a stretch that ends before it starts', () => {
    expect(asleepFromApple([{ startDate: at(4, 6), endDate: at(3, 23), value: 1 }])).toEqual([]);
  });

  it('merges a watch and a phone counting the same night', () => {
    const merged = mergedSpans([
      { from: at(4, 0), to: at(4, 6) },
      { from: at(3, 23), to: at(4, 5) },
      { from: at(4, 13), to: at(4, 14) },
    ]);
    expect(merged).toEqual([
      { from: at(3, 23), to: at(4, 6) },
      { from: at(4, 13), to: at(4, 14) },
    ]);
  });

  it('gives hours by the morning woken, with no minute counted twice', () => {
    expect(
      hoursByNight([
        { from: at(3, 23), to: at(4, 6) },
        { from: at(4, 0), to: at(4, 6) },
        { from: at(4, 23), to: at(5, 6, 30) },
      ]),
    ).toEqual([
      { day: '2027-01-04', value: 7 },
      { day: '2027-01-05', value: 7.5 },
    ]);
  });
});

describe("a session's distance in metres", () => {
  it('takes the unit HealthKit reports ("meters") and the short ones, and converts the others', () => {
    expect(metresOf(5012.5, 'meters')).toBe(5012.5);
    expect(metresOf(5000, 'm')).toBe(5000);
    expect(metresOf(5, 'km')).toBe(5000);
    expect(metresOf(1, 'mi')).toBeCloseTo(1609.344);
    expect(metresOf(100, 'yd')).toBeCloseTo(91.44);
  });

  it('shows nothing for a unit it does not know, or no distance', () => {
    expect(metresOf(5, 'parsecs')).toBeNull();
    expect(metresOf(0, 'meters')).toBeNull();
    expect(metresOf(Number.NaN, 'meters')).toBeNull();
  });
});
