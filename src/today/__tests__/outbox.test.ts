// The answers waiting on the phone (outbox.ts): kept one a day, sent once when the server next
// answers, dropped without sending for a day the server shows as closed, dropped on a 409
// day_closed, kept on no signal, and never sent twice at once.

import { describe, expect, it } from 'vitest';

import { ApiError } from '../../api/errors';
import type { Waiting } from '../dry-card';
import {
  createOutboxSender,
  dropWaiting,
  keepWaiting,
  OUTBOX_STORAGE_KEY,
  readWaiting,
  sendWaiting,
  stillOpen,
  type OutboxStore,
} from '../outbox';
import { today } from './fixtures';

function memoryStore(): OutboxStore & { size: () => number } {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
    size: () => items.size,
  };
}

const answer = (date: string, value: 'dry' | 'drink' = 'dry'): Waiting => ({
  date,
  answer: value,
  givenAt: '2027-01-17T19:00:00.000Z',
});

const YESTERDAY_OPEN = { date: '2027-01-16', answer: null, answeredAt: null, open: true };
const conflict = (code: string) => new ApiError('conflict', { status: 409, code });

describe('keeping an answer', () => {
  it('keeps one a day: a later answer for the same day takes the earlier one’s place', () => {
    const store = memoryStore();
    keepWaiting(store, answer('2027-01-17', 'dry'));
    keepWaiting(store, answer('2027-01-16'));
    keepWaiting(store, answer('2027-01-17', 'drink'));
    expect(readWaiting(store)).toEqual([answer('2027-01-16'), answer('2027-01-17', 'drink')]);
    expect(dropWaiting(store, '2027-01-16')).toEqual([answer('2027-01-17', 'drink')]);
    dropWaiting(store, '2027-01-17');
    expect(store.size()).toBe(0);
  });

  it('reads anything the store holds that is not a list of answers as none', () => {
    for (const text of ['not json', '{"date":1}', '[{"date":"2027-01-17","answer":"maybe"}]']) {
      const store = memoryStore();
      store.setItem(OUTBOX_STORAGE_KEY, text);
      expect(readWaiting(store)).toEqual([]);
    }
  });
});

describe('sending when the server answers', () => {
  it('sends each answer once, then forgets it', async () => {
    const store = memoryStore();
    keepWaiting(store, answer('2027-01-17'));
    const sent: Waiting[] = [];
    const send = async (entry: Waiting) => void sent.push(entry);
    expect(await sendWaiting(store, today(), send)).toEqual([
      { date: '2027-01-17', result: 'sent' },
    ]);
    expect(await sendWaiting(store, today(), send)).toEqual([]);
    expect(sent).toEqual([answer('2027-01-17')]);
  });

  it('never sends for a day the server’s Today shows as closed, and says so', async () => {
    const store = memoryStore();
    keepWaiting(store, answer('2027-01-15'));
    keepWaiting(store, answer('2027-01-16'));
    const sent: string[] = [];
    const outcomes = await sendWaiting(store, today(), async (entry) => void sent.push(entry.date));
    expect(outcomes).toEqual([
      { date: '2027-01-15', result: 'closed' },
      { date: '2027-01-16', result: 'closed' },
    ]);
    expect(sent).toEqual([]);
    expect(readWaiting(store)).toEqual([]);
  });

  it('sends yesterday’s answer while the server says yesterday is open', async () => {
    const store = memoryStore();
    keepWaiting(store, answer('2027-01-16'));
    const open = today({ dry: { yesterday: YESTERDAY_OPEN } });
    expect(stillOpen(open, '2027-01-16')).toBe(true);
    const outcomes = await sendWaiting(store, open, async () => undefined);
    expect(outcomes).toEqual([{ date: '2027-01-16', result: 'sent' }]);
  });

  it('drops an answer the server answers 409 day_closed, and says so', async () => {
    const store = memoryStore();
    keepWaiting(store, answer('2027-01-17'));
    const outcomes = await sendWaiting(store, today(), async () => {
      throw conflict('day_closed');
    });
    expect(outcomes).toEqual([{ date: '2027-01-17', result: 'closed' }]);
    expect(readWaiting(store)).toEqual([]);
  });

  it('drops one the server will never take (not doing dry days, not in the season)', async () => {
    for (const code of ['not_doing_dry', 'not_in_season']) {
      const store = memoryStore();
      keepWaiting(store, answer('2027-01-17'));
      const outcomes = await sendWaiting(store, today(), async () => {
        throw conflict(code);
      });
      expect(outcomes).toEqual([{ date: '2027-01-17', result: 'refused' }]);
      expect(readWaiting(store)).toEqual([]);
    }
  });

  it('keeps it for the next answer when the server still cannot be reached, or fails', async () => {
    for (const error of [
      new ApiError('network'),
      new ApiError('server', { status: 503 }),
      new Error('odd'),
    ]) {
      const store = memoryStore();
      keepWaiting(store, answer('2027-01-17'));
      const outcomes = await sendWaiting(store, today(), async () => {
        throw error;
      });
      expect(outcomes).toEqual([{ date: '2027-01-17', result: 'kept' }]);
      expect(readWaiting(store)).toEqual([answer('2027-01-17')]);
    }
  });

  it('never sends one answer twice at once: a second send joins the first', async () => {
    const store = memoryStore();
    keepWaiting(store, answer('2027-01-17'));
    let calls = 0;
    let release: () => void = () => undefined;
    const send = () => {
      calls += 1;
      return new Promise<void>((resolve) => {
        release = resolve;
      });
    };
    const sender = createOutboxSender(store);
    const first = sender(today(), send);
    const second = sender(today(), send);
    expect(second).toBe(first);
    release();
    await first;
    expect(calls).toBe(1);
    expect(await sender(today(), send)).toEqual([]);
    expect(calls).toBe(1);
  });
});
