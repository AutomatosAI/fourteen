// The way-out card's memory (memory.ts, latest.ts; PRD-003 US-306): kept in the encrypted store for
// the signed-in person only, read as none when someone else's or unreadable, never among the
// phone's own choices so leaving (sign out, delete all) takes it; and what it is drawn under.

import { describe, expect, it } from 'vitest';

import { PHONE_CHOICES } from '../../session/leave';
import { memoryStorage } from '../../storage/encrypted-storage';
import { drawnMemory, NO_MEMORY } from '../decide';
import { latestReply, showsSafety } from '../latest';
import { CARD_KEY, readCardMemory, writeCardMemory } from '../memory';

const AT = '2027-01-17T12:00:00.000Z';

describe('the card’s memory', () => {
  it('reads back what was kept, for the same person only', () => {
    const store = memoryStorage();
    const memory = drawnMemory(NO_MEMORY, { kind: 'stepBack' }, AT, new Date(AT));
    expect(writeCardMemory(store, 'p-1', memory)).toBe(true);
    expect(readCardMemory(store, 'p-1')).toEqual(memory);
    expect(readCardMemory(store, 'p-2')).toEqual(NO_MEMORY);
  });

  it('reads as none when absent or unreadable', () => {
    const store = memoryStorage();
    expect(readCardMemory(store, 'p-1')).toEqual(NO_MEMORY);
    store.setItem(CARD_KEY, '{not json');
    expect(readCardMemory(store, 'p-1')).toEqual(NO_MEMORY);
  });

  it('answers false when the store refuses, and none when it cannot read', () => {
    const broken = {
      getItem: () => {
        throw new Error('locked');
      },
      setItem: () => {
        throw new Error('locked');
      },
      removeItem: () => undefined,
    };
    expect(writeCardMemory(broken, 'p-1', NO_MEMORY)).toBe(false);
    expect(readCardMemory(broken, 'p-1')).toEqual(NO_MEMORY);
  });

  it('is the person’s, so leaving takes it', () => {
    expect(PHONE_CHOICES).not.toContain(CARD_KEY);
  });
});

describe('what the card is drawn under', () => {
  it('is Auto’s last finished reply and what the person wrote to it', () => {
    const entries = [
      { kind: 'person', text: 'I had a drink', at: AT },
      { kind: 'coach', text: 'Tomorrow is a new day.', at: AT, end: 'done', replyId: 'r' },
    ] as const;
    expect(latestReply(entries)).toEqual({ at: AT, written: 'I had a drink' });
  });

  it('answers the pint button with nothing written', () => {
    const entries = [
      { kind: 'tapped', at: AT },
      { kind: 'coach', text: 'What’s going on?', at: AT, end: 'done', replyId: null },
    ] as const;
    expect(latestReply(entries)).toEqual({ at: AT, written: null });
  });

  it('is nothing when the last entry is not a finished reply', () => {
    expect(latestReply([])).toBeNull();
    expect(latestReply([{ kind: 'person', text: 'Hi', at: AT }])).toBeNull();
    const failed = { kind: 'coach', text: '', at: AT, end: 'failed', replyId: null } as const;
    expect(latestReply([failed])).toBeNull();
  });

  it('knows when a safety card shows', () => {
    expect(showsSafety([{ kind: 'held', at: AT }])).toBe(false);
    expect(showsSafety([{ kind: 'safety', topic: 'urgent', at: AT }])).toBe(true);
  });
});
