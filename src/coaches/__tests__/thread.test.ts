// The private thread as the phone keeps it (thread.ts): per coach, owned by one person (another
// person's reads as empty and is replaced), capped with the oldest going first, a reply kept as
// screened and as far as it arrived, and a reply held back or still streaming never kept.

import { describe, expect, it } from 'vitest';

import { memoryStorage } from '../../storage/encrypted-storage';
import { applyFrame, STARTING } from '../reply';
import {
  appendThread,
  entryOfReply,
  readThread,
  THREAD_MOST,
  threadKey,
  type ThreadEntry,
} from '../thread';

const AT = '2027-01-17T09:00:00.000Z';
const person = (text: string): ThreadEntry => ({ kind: 'person', text, at: AT });

describe('the kept thread', () => {
  it('keeps each coach apart, under a key that names no person', () => {
    const store = memoryStorage();
    appendThread(store, 'p-1', 'trainer', [person('Legs today?')]);
    expect(readThread(store, 'p-1', 'trainer')).toEqual([person('Legs today?')]);
    expect(readThread(store, 'p-1', 'chef')).toEqual([]);
    expect(threadKey('trainer')).toBe('fourteen.thread.trainer');
    expect(threadKey('trainer')).not.toContain('p-1');
  });

  it('reads another person’s thread as empty and replaces it', () => {
    const store = memoryStorage();
    appendThread(store, 'p-1', 'auto', [person('Mine.')]);
    expect(readThread(store, 'p-2', 'auto')).toEqual([]);
    appendThread(store, 'p-2', 'auto', [person('Theirs.')]);
    expect(readThread(store, 'p-2', 'auto')).toEqual([person('Theirs.')]);
    expect(readThread(store, 'p-1', 'auto')).toEqual([]);
  });

  it('keeps the newest THREAD_MOST entries', () => {
    const store = memoryStorage();
    const many = Array.from({ length: THREAD_MOST + 5 }, (_, index) => person(`m${index}`));
    const kept = appendThread(store, 'p-1', 'auto', many);
    expect(kept).toHaveLength(THREAD_MOST);
    expect(kept[0]).toEqual(person('m5'));
  });

  it('reads a broken entry as empty', () => {
    const store = memoryStorage();
    store.setItem(threadKey('auto'), '{"owner":"p-1","entries":[{"kind":"weird"}]}');
    expect(readThread(store, 'p-1', 'auto')).toEqual([]);
  });
});

describe('a finished reply as an entry', () => {
  it('keeps a done, failed or cut reply as screened, with its replyId', () => {
    const done = applyFrame(applyFrame(STARTING, { kind: 'text', text: 'Rest.' }), {
      kind: 'end',
      replyId: 'r-1',
      itemId: null,
    });
    expect(entryOfReply(done, AT)).toEqual({
      kind: 'coach',
      text: 'Rest.',
      at: AT,
      end: 'done',
      replyId: 'r-1',
    });
    const cut = applyFrame(applyFrame(STARTING, { kind: 'text', text: 'Half' }), { kind: 'cut' });
    expect(entryOfReply(cut, AT)).toMatchObject({ end: 'cut', text: 'Half' });
  });

  it('keeps nothing of a reply held back or still streaming', () => {
    const held = applyFrame(applyFrame(STARTING, { kind: 'text', text: 'Have a beer, Bob.' }), {
      kind: 'end',
      replyId: null,
      itemId: null,
    });
    expect(entryOfReply(held, AT)).toBeNull();
    expect(entryOfReply(STARTING, AT)).toBeNull();
  });
});
