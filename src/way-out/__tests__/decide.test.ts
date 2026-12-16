// When the way-out card shows (decide.ts, PRD-003 US-306): "Step back" when the person says they
// want out, with no offer needed; the offer after a slip or three presses in seven days, only with
// an offer this phone can open, at most once in 30 days and never within 90 of "Not now"; never
// with a safety card; a drawn card staying under its reply until closed; no new card under an old
// reply.

import { describe, expect, it } from 'vitest';

import {
  closedMemory,
  DAY_MS,
  drawnMemory,
  NO_MEMORY,
  wayOutCard,
  type CardMemory,
  type WayOutInput,
} from '../decide';

const NOW = new Date('2027-01-17T12:00:00.000Z');
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
const daysFromNow = (days: number) => new Date(NOW.getTime() + days * DAY_MS);
const OFFER = Object.freeze({ name: 'The other app', address: 'https://apps.apple.com/app/id1' });
const REPLY_AT = minutesAgo(1);

const input = (overrides: Partial<WayOutInput> = {}): WayOutInput => ({
  reply: { at: REPLY_AT, written: 'Morning' },
  presses: 0,
  offer: OFFER,
  inGroup: true,
  safety: false,
  memory: NO_MEMORY,
  now: NOW,
  ...overrides,
});
const wrote = (written: string | null, overrides: Partial<WayOutInput> = {}) =>
  input({ reply: { at: REPLY_AT, written }, ...overrides });

describe('step back', () => {
  it('shows when the person says they want out, with no offer', () => {
    expect(wayOutCard(wrote('I want to leave the group', { offer: null }))).toEqual({
      kind: 'stepBack',
    });
  });

  it('does not show to someone in no group', () => {
    expect(wayOutCard(wrote('I want to leave the group', { inGroup: false }))).toBeNull();
  });

  it('shows nothing for ordinary words', () => {
    expect(wayOutCard(wrote('Good run today'))).toBeNull();
  });
});

describe('the offer', () => {
  it('shows after a slip told, naming the app and its page', () => {
    expect(wayOutCard(wrote('I had a drink last night'))).toEqual({ kind: 'offer', ...OFFER });
  });

  it('shows after three presses in seven days, under the pint button’s reply too', () => {
    expect(wayOutCard(wrote(null, { presses: 3 }))).toEqual({ kind: 'offer', ...OFFER });
    expect(wayOutCard(wrote(null, { presses: 2 }))).toBeNull();
    expect(wayOutCard(wrote(null, { presses: null }))).toBeNull();
  });

  it('never shows without an offer this phone can open', () => {
    expect(wayOutCard(wrote('I had a drink', { offer: null, presses: 5 }))).toBeNull();
  });

  it('shows at most once in 30 days', () => {
    const memory: CardMemory = { ...NO_MEMORY, offerShownAt: daysFromNow(-29).toISOString() };
    expect(wayOutCard(wrote('I had a drink', { memory }))).toBeNull();
    const later: CardMemory = { ...NO_MEMORY, offerShownAt: daysFromNow(-30).toISOString() };
    expect(wayOutCard(wrote('I had a drink', { memory: later }))).not.toBeNull();
  });

  it('rests for 90 days after "Not now"', () => {
    const drawn = drawnMemory(NO_MEMORY, { kind: 'offer', ...OFFER }, REPLY_AT, NOW);
    const rested = closedMemory(drawn, true, NOW);
    const replyOn = (days: number) =>
      wayOutCard({
        ...input({ reply: { at: daysFromNow(days).toISOString(), written: 'I had a drink' } }),
        memory: rested,
        now: daysFromNow(days),
      });
    expect(replyOn(45)).toBeNull();
    expect(replyOn(89)).toBeNull();
    expect(replyOn(90)).toEqual({ kind: 'offer', ...OFFER });
  });

  it('wants out comes before the offer', () => {
    expect(wayOutCard(wrote('I had a drink and I want out of the group'))).toEqual({
      kind: 'stepBack',
    });
  });
});

describe('never with a safety card', () => {
  it('shows neither card while a safety card shows', () => {
    expect(wayOutCard(wrote('I want to leave the group', { safety: true }))).toBeNull();
    expect(wayOutCard(wrote('I had a drink', { safety: true }))).toBeNull();
  });

  it('takes a drawn card away when a safety card comes', () => {
    const memory = drawnMemory(NO_MEMORY, { kind: 'stepBack' }, REPLY_AT, NOW);
    expect(wayOutCard(wrote('Morning', { memory, safety: true }))).toBeNull();
  });
});

describe('a card under its reply', () => {
  it('stays under the reply it was drawn under, until a button closes it', () => {
    const memory = drawnMemory(NO_MEMORY, { kind: 'offer', ...OFFER }, REPLY_AT, NOW);
    expect(memory.offerShownAt).toBe(NOW.toISOString());
    expect(wayOutCard(wrote('Thanks', { memory }))).toEqual({ kind: 'offer', ...OFFER });
    expect(wayOutCard(wrote('Thanks', { memory: closedMemory(memory, false, NOW) }))).toBeNull();
  });

  it('is not drawn again for the same reply by drawing it twice', () => {
    const memory = drawnMemory(NO_MEMORY, { kind: 'stepBack' }, REPLY_AT, NOW);
    expect(drawnMemory(memory, { kind: 'stepBack' }, REPLY_AT, NOW)).toBe(memory);
  });

  it('draws no new card under a reply older than an hour', () => {
    const old = { at: minutesAgo(61), written: 'I want to leave the group' };
    expect(wayOutCard(input({ reply: old }))).toBeNull();
  });

  it('draws nothing with no finished reply', () => {
    expect(wayOutCard(input({ reply: null, presses: 9 }))).toBeNull();
  });

  it('closing step back does not rest the offer', () => {
    const memory = drawnMemory(NO_MEMORY, { kind: 'stepBack' }, REPLY_AT, NOW);
    expect(closedMemory(memory, true, NOW).offerRestsUntil).toBeNull();
  });
});
