// The event lines' words (words.ts): the app's own, from each line's data.

import { describe, expect, it } from 'vitest';

import { EventSchema } from '../schemas';
import { eventWords, inLine } from '../words';
import { BOB, checkIn, event, ROUND_UP_DATA, SAM } from './fixtures';

const words = (raw: unknown) => eventWords(EventSchema.parse(raw));

describe('event lines', () => {
  it('says a check-in, and " Self-reported." for one typed by hand', () => {
    expect(words(checkIn('1', 1))).toBe('Bob checked in: gym, 52 min.');
    expect(words(checkIn('1', 1, 'manual'))).toBe('Bob checked in: gym, 52 min. Self-reported.');
    expect(inLine('HIIT')).toBe('HIIT');
  });

  it('says the pint line with "them", a join and the crown', () => {
    expect(words(event('1', 1, 'pint', { member: BOB }))).toBe(
      'Bob is thinking about a pint. Talk them out of it.',
    );
    expect(words(event('1', 1, 'joined', { member: SAM }))).toBe('Sam joined the group.');
    expect(words(event('1', 1, 'crown', { week: 2, holders: [SAM] }))).toBe(
      'Sam takes the crown for week 2.',
    );
    expect(words(event('1', 1, 'crown', { week: 2, holders: [SAM, BOB] }))).toBe(
      'Sam and Bob share the crown for week 2.',
    );
    expect(words(event('1', 1, 'crown', { week: 2, holders: [] }))).toBe(
      'Nobody took the crown for week 2.',
    );
  });

  it('says a new season begun with its dates, and no number', () => {
    const line = words(event('1', 1, 'season', { startsOn: '2026-12-15', endsOn: '2026-12-31' }));
    expect(line).toBe('A new season has started: 15 to 31 December. Everyone starts at nothing.');
    expect(() => EventSchema.parse(event('1', 1, 'season', { startsOn: 'soon' }))).toThrow();
  });

  it('draws the round-up as its card, not a line', () => {
    expect(words(event('1', 1, 'round_up', ROUND_UP_DATA))).toBeNull();
  });
});
