// Health's words (words.ts): what a phone without a store is told, and C-13's lines.

import { describe, expect, it } from 'vitest';

import { HEALTH_MISSING_COPY } from '../strings';
import { foundWords, missingWords } from '../words';

describe('a phone whose store cannot be read', () => {
  it('is told nothing when it can be read', () => {
    expect(missingWords('available', 'Health Connect')).toBeNull();
  });

  it('is told Health Connect is missing, or needs an update, or that there is no store', () => {
    expect(missingWords('not-installed', 'Health Connect')?.title).toBe(
      HEALTH_MISSING_COPY.notInstalledTitle,
    );
    expect(missingWords('needs-update', 'Health Connect')?.title).toBe(
      HEALTH_MISSING_COPY.needsUpdateTitle,
    );
    expect(missingWords('unsupported', 'Apple Health')?.title).toBe(
      HEALTH_MISSING_COPY.unsupportedTitle('Apple Health'),
    );
  });
});

describe('a workout found', () => {
  it('says where from, the day, the type, how long and when, on the phone’s clock', () => {
    const startedAt = new Date(2027, 0, 16, 18, 10).toISOString();
    const words = foundWords(
      { date: '2027-01-16', startedAt, minutes: 52, type: 'strength', source: 'health' },
      'Apple Health',
    );
    expect(words).toEqual({
      from: 'From Apple Health, Saturday 16 January',
      line: 'Gym, 52 min, 18:10.',
    });
  });
});
