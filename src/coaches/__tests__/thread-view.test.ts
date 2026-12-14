// The private thread as rows (thread-view.ts): kept entries and this launch's lines in time order,
// a day line where the local date changes ("Today" or the long date), the streaming reply's
// screened words (the held line once it trips), then the quick replies.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { applyFrame, STARTING } from '../reply';
import { THREAD_COPY } from '../strings';
import { dayLabel, replyReportOf, threadRows } from '../thread-view';

const ZONE = process.env.TZ;
beforeEach(() => {
  process.env.TZ = 'Europe/Lisbon';
});
afterEach(() => {
  process.env.TZ = ZONE;
});

const NOW = new Date('2027-01-17T12:00:00.000Z');

describe('the thread as rows', () => {
  it('orders entries and passing lines by time, with day lines', () => {
    const rows = threadRows({
      entries: [
        { kind: 'person', text: 'Friday?', at: '2027-01-15T18:00:00.000Z' },
        { kind: 'person', text: 'Today?', at: '2027-01-17T09:00:00.000Z' },
      ],
      passing: [{ kind: 'held', at: '2027-01-17T09:01:00.000Z' }],
      reply: null,
      quickReplies: false,
      now: NOW,
    });
    expect(rows.map((row) => row.kind)).toEqual(['day', 'person', 'day', 'person', 'held']);
    expect(rows[2]).toMatchObject({ label: THREAD_COPY.today });
  });

  it('draws the streaming reply’s screened words, then the quick replies', () => {
    const reply = applyFrame(STARTING, { kind: 'text', text: 'Ten minutes. Then' });
    const rows = threadRows({ entries: [], passing: [], reply, quickReplies: true, now: NOW });
    expect(rows).toEqual([
      expect.objectContaining({ kind: 'coach', text: 'Ten minutes.', end: 'streaming' }),
      { kind: 'quick', key: 'quick' },
    ]);
  });

  it('draws a held line for a reply that tripped', () => {
    const reply = applyFrame(STARTING, { kind: 'text', text: 'Have a beer, Bob. Then' });
    const rows = threadRows({ entries: [], passing: [], reply, quickReplies: false, now: NOW });
    expect(rows).toEqual([expect.objectContaining({ kind: 'held' })]);
  });

  it('labels another day by its long date', () => {
    expect(dayLabel(new Date('2027-01-15T18:00:00.000Z'), NOW)).not.toBe(THREAD_COPY.today);
    expect(dayLabel(new Date('2027-01-17T00:30:00.000Z'), NOW)).toBe(THREAD_COPY.today);
  });
});

describe('Report this on a coach’s reply', () => {
  const coachEntry = (replyId: string | null, end: 'done' | 'failed' | 'cut' = 'done') =>
    ({
      kind: 'coach',
      text: 'Swim instead.',
      at: '2027-01-17T09:00:00.000Z',
      end,
      replyId,
    }) as const;
  const rowsFor = (replyId: string | null, end?: 'done' | 'failed' | 'cut') =>
    threadRows({
      entries: [coachEntry(replyId, end)],
      passing: [],
      reply: null,
      quickReplies: false,
      now: NOW,
    }).filter((row) => row.kind === 'coach');

  it('keeps the reply’s id from the end frame, and offers a report of it', () => {
    const [row] = rowsFor('r-1');
    expect(row).toMatchObject({ kind: 'coach', replyId: 'r-1' });
    expect(row === undefined ? null : replyReportOf(row, 'trainer')).toEqual({
      kind: 'reply',
      coach: 'trainer',
      replyId: 'r-1',
    });
  });

  it('offers none for a reply with no id: cut off, failed, or still streaming', () => {
    const [cut] = rowsFor(null, 'cut');
    expect(cut === undefined ? 'x' : replyReportOf(cut, 'auto')).toBeNull();
    const [failed] = rowsFor(null, 'failed');
    expect(failed === undefined ? 'x' : replyReportOf(failed, 'auto')).toBeNull();
    const streaming = applyFrame(STARTING, { kind: 'text', text: 'Swim. ' });
    const live = threadRows({
      entries: [],
      passing: [],
      reply: streaming,
      quickReplies: false,
      now: NOW,
    });
    expect(live.map((row) => replyReportOf(row, 'chef'))).toEqual([null]);
  });

  it('offers none on anything but a coach’s reply', () => {
    const rows = threadRows({
      entries: [{ kind: 'person', text: 'Swim?', at: '2027-01-17T09:00:00.000Z' }],
      passing: [{ kind: 'held', at: '2027-01-17T09:01:00.000Z' }],
      reply: null,
      quickReplies: false,
      now: NOW,
    });
    expect(rows.map((row) => replyReportOf(row, 'auto'))).toEqual([null, null, null]);
  });
});
