// Which dry card Today shows at which hour and in which state (C-08; US-108): "Dry today?" from
// 18:00 on the phone's clock, "Dry yesterday?" while yesterday is open and unanswered, answered,
// after a slip, an answer waiting on the phone, Change it, and nothing for a person not doing dry
// days.

import { describe, expect, it } from 'vitest';

import { ASK_TODAY_FROM_HOUR, dryCardOf, type Waiting } from '../dry-card';
import { today } from './fixtures';

/** Today read at 00:05 on the 17th, on the phone's clock. */
const READ_AT = new Date(2027, 0, 17, 0, 5).getTime();

const card = (
  state = today(),
  hour = 19,
  waiting: readonly Waiting[] = [],
  changing: string | null = null,
) =>
  dryCardOf({
    today: state,
    nowMs: new Date(2027, 0, 17, hour, 0).getTime(),
    readAtMs: READ_AT,
    waiting,
    changing,
  });

const YESTERDAY_OPEN = { date: '2027-01-16', answer: null, answeredAt: null, open: true };

describe('today’s question', () => {
  it('shows from 18:00 on the phone’s clock, for the server’s date, and not before', () => {
    expect(ASK_TODAY_FROM_HOUR).toBe(18);
    expect(card(today(), 17)).toEqual({ kind: 'none' });
    expect(card(today(), 18)).toEqual({ kind: 'askToday', date: '2027-01-17' });
    expect(card(today(), 23)).toEqual({ kind: 'askToday', date: '2027-01-17' });
    expect(card(today(), 0)).toEqual({ kind: 'none' });
  });

  it('answered dry: "Dry today" at any hour, with the server’s time', () => {
    const answered = today({
      dry: { today: { date: '2027-01-17', answer: 'dry', answeredAt: '2027-01-17T21:34:00Z' } },
    });
    for (const hour of [9, 21]) {
      expect(card(answered, hour)).toEqual({
        kind: 'answered',
        date: '2027-01-17',
        at: '2027-01-17T21:34:00Z',
        waiting: false,
      });
    }
  });

  it('answered with a drink: the after-a-slip card for today', () => {
    const slipped = today({
      dry: { today: { date: '2027-01-17', answer: 'drink', answeredAt: '2027-01-17T22:00:00Z' } },
    });
    expect(card(slipped)).toMatchObject({ kind: 'slip', day: 'today', date: '2027-01-17' });
  });

  it('Change it asks the question again for that day, whatever the hour', () => {
    const answered = today({
      dry: { today: { date: '2027-01-17', answer: 'dry', answeredAt: '2027-01-17T21:34:00Z' } },
    });
    expect(card(answered, 9, [], '2027-01-17')).toEqual({ kind: 'askToday', date: '2027-01-17' });
  });

  it('no question today when the server gives no today (before the season, or after it)', () => {
    expect(card(today({ dry: { today: null } }), 20)).toEqual({ kind: 'none' });
  });
});

describe('yesterday’s question', () => {
  it('shows while yesterday is open and has no answer, ahead of anything for today', () => {
    expect(card(today({ dry: { yesterday: YESTERDAY_OPEN } }), 8)).toEqual({
      kind: 'askYesterday',
      date: '2027-01-16',
    });
  });

  it('is gone once yesterday closes, answered or not', () => {
    const closed = today({ dry: { yesterday: { ...YESTERDAY_OPEN, open: false } } });
    expect(card(closed, 13)).toEqual({ kind: 'none' });
  });

  it('a drink yesterday shows the after-a-slip card while yesterday is open', () => {
    const slipped = today({
      dry: {
        yesterday: { ...YESTERDAY_OPEN, answer: 'drink', answeredAt: '2027-01-16T22:00:00Z' },
      },
    });
    expect(card(slipped, 8)).toMatchObject({ kind: 'slip', day: 'yesterday', date: '2027-01-16' });
    expect(card(slipped, 8, [], '2027-01-16')).toEqual({
      kind: 'askYesterday',
      date: '2027-01-16',
    });
  });

  it('dry yesterday, still open, asks nothing more about yesterday', () => {
    const dry = today({ dry: { yesterday: { ...YESTERDAY_OPEN, answer: 'dry' } } });
    expect(card(dry, 8)).toEqual({ kind: 'none' });
  });
});

describe('an answer waiting on the phone', () => {
  it('shows as given, marked as waiting, over what the server last said', () => {
    const waiting = [
      { date: '2027-01-17', answer: 'dry' as const, givenAt: '2027-01-17T19:02:00Z' },
    ];
    expect(card(today(), 19, waiting)).toEqual({
      kind: 'answered',
      date: '2027-01-17',
      at: '2027-01-17T19:02:00Z',
      waiting: true,
    });
  });

  it('answers yesterday’s question while it waits', () => {
    const waiting = [
      { date: '2027-01-16', answer: 'dry' as const, givenAt: '2027-01-17T08:10:00Z' },
    ];
    expect(card(today({ dry: { yesterday: YESTERDAY_OPEN } }), 8, waiting)).toEqual({
      kind: 'none',
    });
  });
});

describe('a person not doing dry days', () => {
  it('is asked nothing and sees no dry card, at any hour and in any state', () => {
    const off = today({ dry: { doing: false, yesterday: YESTERDAY_OPEN } });
    for (const hour of [8, 18, 23]) expect(card(off, hour)).toEqual({ kind: 'none' });
    const waiting = [
      { date: '2027-01-17', answer: 'drink' as const, givenAt: '2027-01-17T19:00:00Z' },
    ];
    expect(card(off, 20, waiting, '2027-01-17')).toEqual({ kind: 'none' });
  });
});

describe('a Today read on an earlier day (review: an answer is never dated from a day gone)', () => {
  const at = (day: number, hour: number, minute = 0) =>
    new Date(2027, 0, day, hour, minute).getTime();
  const of = (state: ReturnType<typeof today>, nowMs: number, readAtMs: number) =>
    dryCardOf({ today: state, nowMs, readAtMs, waiting: [], changing: null });

  it('offers no answer card the morning after an evening read: out of date until a fresh read', () => {
    // read at 19:00 on the 17th (yesterday 16th open per that read), the phone now at 09:00 the 18th
    const read = today({ dry: { yesterday: YESTERDAY_OPEN } });
    expect(of(read, at(18, 9), at(17, 19))).toEqual({ kind: 'outOfDate' });
    expect(of(today(), at(18, 19), at(17, 19))).toEqual({ kind: 'outOfDate' });
    const answered = today({
      dry: { today: { date: '2027-01-17', answer: 'dry', answeredAt: '2027-01-17T19:01:00Z' } },
    });
    expect(of(answered, at(18, 0, 1), at(17, 23, 59))).toEqual({ kind: 'outOfDate' });
  });

  it('a read on the same day still offers its cards, offline or not', () => {
    expect(of(today(), at(17, 22), at(17, 8))).toEqual({ kind: 'askToday', date: '2027-01-17' });
  });

  it('yesterday’s question only before noon on the phone’s clock, whatever the read said', () => {
    const read = today({ dry: { yesterday: YESTERDAY_OPEN } });
    expect(of(read, at(17, 11, 59), at(17, 8))).toEqual({
      kind: 'askYesterday',
      date: '2027-01-16',
    });
    expect(of(read, at(17, 12), at(17, 8))).toEqual({ kind: 'none' });
    expect(of(read, at(17, 19), at(17, 8))).toEqual({ kind: 'askToday', date: '2027-01-17' });
  });
});
