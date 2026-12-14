// Today's words (C-08): the streak from its state, the fixed line after a slip (singular, plural,
// month and season, with no number of the app's own), how long ago the phone last heard, and the
// words for waiting answers the server would not take.

import { describe, expect, it } from 'vitest';

import { DRY_COPY } from '../strings';
import {
  agoWords,
  dateLine,
  lastUpdatedLine,
  outcomeWords,
  seasonDaysTitle,
  seasonPeriod,
  slipLine,
  slipTitle,
  streakWords,
  answeredTime,
} from '../words';

const JANUARY = { startsOn: '2027-01-01', endsOn: '2027-01-31' };
const SIX_WEEKS = { startsOn: '2027-01-04', endsOn: '2027-02-14' };
const MINUTE = 60_000;

describe('the streak line', () => {
  it('says each state in its own words', () => {
    expect(streakWords({ days: 3, state: 'running' })).toBe('3 days');
    expect(streakWords({ days: 1, state: 'running' })).toBe('1 day');
    expect(streakWords({ days: 2, state: 'waiting' })).toBe('counts once you answer yesterday');
    expect(streakWords({ days: 0, state: 'restarts' })).toBe('starts again tonight');
    expect(streakWords({ days: 0, state: 'starts' })).toBe('starts tonight');
  });
});

describe('after a slip', () => {
  it('is the fixed line, with the server’s dry days and "this month" for January', () => {
    expect(slipLine(12, JANUARY)).toBe(
      'Noted. Back on it tomorrow. Your 12 dry days this month still stand.',
    );
  });

  it('says one dry day in the singular', () => {
    expect(slipLine(1, JANUARY)).toBe(
      'Noted. Back on it tomorrow. Your 1 dry day this month still stands.',
    );
  });

  it('says "this season" for a season that is not one calendar month', () => {
    expect(seasonPeriod(SIX_WEEKS)).toBe('this season');
    expect(seasonPeriod({ startsOn: '2027-01-02', endsOn: '2027-01-31' })).toBe('this season');
    expect(slipLine(5, SIX_WEEKS)).toBe(
      'Noted. Back on it tomorrow. Your 5 dry days this season still stand.',
    );
  });

  it('with no dry days yet, names none', () => {
    expect(slipLine(0, JANUARY)).toBe('Noted. Back on it tomorrow.');
  });

  it('never carries the AI caption or a word of failing', () => {
    for (const line of [slipLine(12, JANUARY), slipLine(1, SIX_WEEKS), DRY_COPY.slipBack]) {
      expect(line).not.toMatch(/AI|fail|broke|lost/i);
    }
  });

  it('titles the day: the weekday for yesterday, "Today" for today', () => {
    expect(slipTitle('2027-01-14', 'yesterday')).toBe('Thursday: you had a drink');
    expect(slipTitle('2027-01-17', 'today')).toBe('Today: you had a drink');
  });

  it('names the season’s dry days card by the month, or the season', () => {
    expect(seasonDaysTitle(JANUARY)).toBe('Dry days in January');
    expect(seasonDaysTitle(SIX_WEEKS)).toBe('Dry days this season');
  });
});

describe('how long ago', () => {
  const now = Date.UTC(2027, 0, 17, 18, 40);
  it('reads in minutes, hours and days', () => {
    expect(agoWords(now - 20_000, now)).toBe('just now');
    expect(agoWords(now - MINUTE, now)).toBe('1 minute ago');
    expect(agoWords(now - 5 * MINUTE, now)).toBe('5 minutes ago');
    expect(agoWords(now - 120 * MINUTE, now)).toBe('2 hours ago');
    expect(agoWords(now - 60 * MINUTE, now)).toBe('1 hour ago');
    expect(agoWords(now - 49 * 60 * MINUTE, now)).toBe('2 days ago');
    expect(agoWords(now + MINUTE, now)).toBe('just now');
    expect(lastUpdatedLine(now - 120 * MINUTE, now)).toBe('Last updated 2 hours ago');
  });
});

describe('the date line and times', () => {
  it('is the server’s date and the phone’s time', () => {
    expect(dateLine('2027-01-17', new Date(2027, 0, 20, 18, 40))).toBe('Sun 17 Jan · 18:40');
  });

  it('reads an answer’s time on the phone’s clock, or none', () => {
    const at = new Date(2027, 0, 17, 21, 34).toISOString();
    expect(answeredTime(at)).toBe('21:34');
    expect(answeredTime(null)).toBeNull();
    expect(answeredTime('not a time')).toBeNull();
  });
});

describe('waiting answers the server would not take', () => {
  it('says each closed or refused day plainly, and nothing for those sent or kept', () => {
    expect(
      outcomeWords([
        { date: '2027-01-14', result: 'closed' },
        { date: '2027-01-15', result: 'refused' },
        { date: '2027-01-16', result: 'sent' },
        { date: '2027-01-17', result: 'kept' },
      ]),
    ).toEqual([
      'Your answer for Thursday 14 January wasn’t counted: that day closed at noon.',
      'Your answer for Friday 15 January wasn’t counted.',
    ]);
  });
});
