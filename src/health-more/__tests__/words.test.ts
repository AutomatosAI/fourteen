// US-210's words: figures as a person reads them, "Since you stopped" as "Resting heart rate: 61,
// was 64" with no verdict, and no word anywhere in the copy about calories, the body's shape, losing
// weight, or what a figure means for someone's health.

import { describe, expect, it } from 'vitest';

import { MORE_KINDS } from '../memory';
import { KIND_COPY, MORE_COPY, SINCE_COPY } from '../strings';
import {
  foundLines,
  heartSince,
  kilometres,
  onePlace,
  sinceLines,
  sinceTitle,
  sleepSince,
  wholeNumber,
} from '../words';

const NO_DAYS = { days: [], values: [] };

describe('figures in words', () => {
  it('marks thousands, rounds hours to one place and metres to kilometres', () => {
    expect(wholeNumber(6240.4)).toBe('6,240');
    expect(wholeNumber(1234567)).toBe('1,234,567');
    expect(wholeNumber(812)).toBe('812');
    expect(onePlace(7.25)).toBe('7.3');
    expect(onePlace(7)).toBe('7.0');
    expect(kilometres(5230)).toBe('5.2');
  });

  it('says each found kind plainly', () => {
    expect(foundLines({ kind: 'steps', today: 6240, week: 41300, days: NO_DAYS })).toEqual([
      '6,240 steps today',
      '41,300 this week',
    ]);
    expect(
      foundLines({
        kind: 'distance',
        type: 'run',
        day: '2027-01-19',
        metres: 5230,
        recent: true,
        weeks: [],
        days: { days: [], values: [] },
      }),
    ).toEqual(['Run, Tuesday: 5.2 km']);
    expect(
      foundLines({ kind: 'sleep', lastNight: 7.2, since: null, nights: NO_DAYS, band: null }),
    ).toEqual(['Last night: 7.2 hours asleep']);
    expect(
      foundLines({ kind: 'sleep', lastNight: null, since: null, nights: NO_DAYS, band: null }),
    ).toEqual([]);
    expect(
      foundLines({ kind: 'restingHeart', latest: 61, since: null, days: NO_DAYS, band: null }),
    ).toEqual(['Latest resting heart rate: 61']);
  });
});

describe('Since you stopped', () => {
  it('sets the two side by side with no verdict', () => {
    expect(heartSince({ now: 61.2, was: 63.8 })).toBe('Resting heart rate: 61, was 64');
    expect(sleepSince({ now: 7.24, was: 6.81 })).toBe('Sleep: 7.2 hours a night, was 6.8');
  });

  it('is called by what the person stopped, or by the season when they are not doing dry days', () => {
    expect(sinceTitle(true)).toBe('Since you stopped');
    expect(sinceTitle(false)).toBe('Since the season began');
  });

  it('draws a line only for a kind with both sides', () => {
    const since = { now: 61, was: 64 };
    expect(
      sinceLines({
        sleep: {
          state: 'found',
          found: { kind: 'sleep', lastNight: 7, since: null, nights: NO_DAYS, band: null },
        },
        restingHeart: {
          state: 'found',
          found: { kind: 'restingHeart', latest: 61, since, days: NO_DAYS, band: null },
        },
      }),
    ).toEqual(['Resting heart rate: 61, was 64']);
    expect(sinceLines({ sleep: { state: 'none' }, restingHeart: { state: 'ask' } })).toEqual([]);
  });
});

describe('the copy', () => {
  const store = 'Apple Health';
  const everything = [
    ...MORE_KINDS.flatMap((kind) => {
      const copy = KIND_COPY[kind];
      return [copy.title, copy.ask(store), copy.allow, copy.none(store)];
    }),
    ...Object.values(MORE_COPY).map((value) =>
      typeof value === 'function'
        ? (value as (...words: string[]) => string)('1', '2', '3')
        : value,
    ),
    ...Object.values(SINCE_COPY).map((value) =>
      typeof value === 'function' ? (value as (...words: string[]) => string)('1', '2') : value,
    ),
  ].join('\n');

  it('never speaks of calories, the body, losing weight, or a verdict on a figure', () => {
    expect(everything).not.toMatch(
      /calori|\bkcal\b|\bbody\b|\bfat\b|\blos(e|ing|t) weight|\bslim|better|worse|improv|healthy|unhealthy|good|bad|normal|risk|doctor|medical/i,
    );
  });

  it('says what each kind is read for before it is asked for, and that only the person sees it', () => {
    for (const kind of MORE_KINDS) expect(KIND_COPY[kind].ask(store)).toContain(store);
    expect(MORE_COPY.kept.apple).toContain('shown only to you');
    expect(MORE_COPY.kept.apple).toContain('only if you let coaches see your week');
  });

  it('on Android says it never goes to a coach, and offers no way for it to', () => {
    const android = MORE_COPY.kept['health-connect'];
    expect(android).toContain('shown only to you');
    expect(android).toContain('never to a coach');
    expect(android).not.toContain('let coaches');
  });
});
