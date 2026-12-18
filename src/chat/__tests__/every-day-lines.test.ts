// The chat's every-day lines (PRD-002): the week's challenge set and done, a plan, the group's book
// (its title screened like a coach's words, and left out when held), each with its cheers; and a
// line this version does not know is still dropped, never the page.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { itemOf, PageSchema, type ChatEvent } from '../schemas';
import { eventWords } from '../words';
import { BOB, event, page, SAM } from './fixtures';

const ZONE = process.env.TZ;
beforeEach(() => {
  process.env.TZ = 'Europe/Lisbon';
});
afterEach(() => {
  process.env.TZ = ZONE;
});

const TODAY = '2027-01-17';

function lineOf(raw: unknown): string | null {
  const item = itemOf(raw);
  if (item === null || item.kind !== 'event') throw new Error('not an event line');
  return eventWords(item, TODAY);
}

describe('the every-day lines', () => {
  it('says the week’s challenge set and done, by a person or the group', () => {
    expect(lineOf(event('1', 1, 'challenge_set', { kind: 'early_bird' }))).toBe(
      'This week’s challenge: Early bird.',
    );
    expect(lineOf(event('2', 2, 'challenge_done', { member: BOB, kind: 'long_one' }))).toBe(
      'Bob did this week’s challenge: The long one.',
    );
    expect(lineOf(event('3', 3, 'challenge_done', { member: null, kind: 'everyone_trains' }))).toBe(
      'The group did this week’s challenge: Everyone trains.',
    );
  });

  it('says a plan against the phone’s date today', () => {
    const plan = { member: BOB, date: '2027-01-18', part: 'morning', type: 'run' };
    expect(lineOf(event('1', 1, 'plan', plan))).toBe('Bob is in for a run tomorrow morning.');
    expect(lineOf(event('2', 1, 'plan', { ...plan, type: 'curling' }))).toBe(
      'Bob is training tomorrow morning.',
    );
  });

  it('names a book entry by its title, and only its kind when the title is held back', () => {
    const book = { member: BOB, kind: 'recipe', title: 'Red lentil dal', itemId: 'b-1' };
    expect(lineOf(event('1', 1, 'book', book))).toBe(
      'Bob added “Red lentil dal” to the group’s book.',
    );
    const held = itemOf(event('2', 1, 'book', { ...book, title: 'Have a beer tonight.' }));
    expect(JSON.stringify(held)).not.toMatch(/beer/i);
    expect(lineOf(event('2', 1, 'book', { ...book, title: 'Have a beer tonight.' }))).toBe(
      'Bob added a recipe to the group’s book.',
    );
    expect(lineOf(event('3', 1, 'book', { ...book, kind: 'workout', title: 'Two\nlines' }))).toBe(
      'Bob added a workout to the group’s book.',
    );
  });

  it('leaves out a title piled with marks, with nothing visible, or over 60 (review)', () => {
    const book = { member: BOB, kind: 'recipe', title: 'Red lentil dal', itemId: 'b-1' };
    const plain = 'Bob added a recipe to the group’s book.';
    for (const title of ['Da\u0301\u0302\u0303\u0304l', '\u3164', '\u200B\u2060', 'x'.repeat(61)]) {
      expect(lineOf(event('1', 1, 'book', { ...book, title }))).toBe(plain);
    }
    expect(lineOf(event('2', 1, 'book', { ...book, title: 'x'.repeat(60) }))).toBe(
      `Bob added “${'x'.repeat(60)}” to the group’s book.`,
    );
  });

  it('reads a line’s cheers, and none when they are absent or broken', () => {
    const cheers = { count: 2, you: true, by: [SAM, BOB] };
    const read = itemOf({
      ...event('1', 1, 'challenge_done', { member: BOB, kind: 'long_one' }),
      cheers,
    });
    expect((read as ChatEvent).cheers).toEqual(cheers);
    const broken = itemOf({ ...event('2', 1, 'pint', { member: BOB }), cheers: { count: 'x' } });
    expect((broken as ChatEvent).cheers).toBeNull();
    expect((itemOf(event('3', 1, 'pint', { member: BOB })) as ChatEvent).cheers).toBeUndefined();
  });

  it('says a week planned, and never how many days of it (PRD-004 US-401)', () => {
    const week = event('1', 1, 'week_planned', { member: BOB, week: '2027-01-18', days: 4 });
    expect(lineOf(week)).toBe('Bob has planned their week.');
    expect(JSON.stringify(itemOf(week))).not.toContain('"days"');
  });

  it('says a big night told to the group, against the phone’s date today (PRD-004 US-403)', () => {
    const night = (date: string, kind: string) =>
      lineOf(event('1', 1, 'big_night', { member: BOB, date, kind }));
    expect(night('2027-01-23', 'night_out')).toBe('Bob has a night out on Saturday. Back them.');
    expect(night('2027-01-17', 'work_do')).toBe('Bob has a work do tonight. Back them.');
    expect(night('2027-01-18', 'match')).toBe('Bob has a match tomorrow. Back them.');
    expect(night('2027-01-30', 'wedding')).toBe(
      'Bob has a wedding on Saturday 30 January. Back them.',
    );
    expect(night('2027-01-16', 'birthday')).toBe('Bob had a birthday on Saturday.');
    expect(night('2027-01-23', 'rave')).toBe('Bob has a big night on Saturday. Back them.');
  });

  it('still drops a line this version does not know, and keeps the page', () => {
    const read = PageSchema.parse(
      page([
        event('1', 1, 'sunrise', { at: '06:40' }),
        event('2', 2, 'photo', { member: BOB }),
        event('3', 3, 'challenge_set', { kind: 'moon_walk' }),
        event('4', 4, 'challenge_set', { kind: 'four_days' }),
      ]),
    );
    expect(read.items.map((item) => item.id)).toEqual(['4']);
  });
});
