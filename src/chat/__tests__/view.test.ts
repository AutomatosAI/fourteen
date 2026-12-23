// The chat as rows (view.ts): day lines, each message by its author, removed and held lines, the
// round-up card, then the posts in flight, the writer's safety card, the coaches streaming (gone
// once the timeline holds their reply) and the room-busy line.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { applyFrame, STARTING } from '../../coaches/reply';
import { itemOf, type ChatItem } from '../schemas';
import { chatRows, showsLiveTurn, type ChatViewInput, type LiveTurn } from '../view';
import { checkIn, coachMessage, event, message, ROUND_UP_DATA, SAM } from './fixtures';

const ZONE = process.env.TZ;
beforeEach(() => {
  process.env.TZ = 'Europe/Lisbon';
});
afterEach(() => {
  process.env.TZ = ZONE;
});

const items = (...raw: unknown[]) =>
  raw.map((each) => itemOf(each)).filter((each): each is ChatItem => each !== null);

const input = (overrides: Partial<ChatViewInput>): ChatViewInput => ({
  items: [],
  pending: [],
  live: [],
  safety: null,
  stopped: false,
  now: new Date('2027-01-17T12:00:00.000Z'),
  polledFrom: null,
  ...overrides,
});

describe('the chat as rows', () => {
  it('gives a week’s dinners’ line the week it opens, and no other line one', () => {
    const rows = chatRows(
      input({
        items: items(
          event('1', 1, 'dinners_shared', { member: SAM, week: '2027-01-18' }),
          checkIn('2', 2),
        ),
      }),
    ).filter((row) => row.kind === 'event');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ dinnersWeek: '2027-01-18', cheer: null });
    expect(rows[1]).not.toHaveProperty('dinnersWeek');
  });

  it('draws each item by its kind under one day line', () => {
    const rows = chatRows(
      input({
        items: items(
          message('1', 1),
          message('2', 2, { author: { type: 'member', ...SAM } }),
          coachMessage('3', 3, 'Easy run.'),
          coachMessage('4', 4, 'Have a beer, Bob.'),
          coachMessage('5', 5, null, true),
          message('6', 6, { removed: true, text: null }),
          message('7', 7, { author: null }),
          checkIn('8', 8),
          event('9', 9, 'round_up', ROUND_UP_DATA),
        ),
      }),
    );
    expect(rows.map((row) => row.kind)).toEqual([
      'day',
      'friend',
      'own',
      'coach',
      'held',
      'coach',
      'removed',
      'friend',
      'event',
      'roundUp',
    ]);
    expect(rows[5]).toMatchObject({ end: 'failed', text: '' });
    expect(rows[7]).toMatchObject({ name: null });
  });

  it('puts a day line where the local date changes', () => {
    const rows = chatRows(
      input({
        items: items(message('1', 1, { createdAt: '2027-01-16T10:00:00.000Z' }), message('2', 2)),
      }),
    );
    expect(rows.map((row) => row.kind)).toEqual(['day', 'friend', 'day', 'friend']);
  });

  it('draws posts in flight, the card, the streaming coach and the busy line after the timeline', () => {
    const reply = applyFrame(STARTING, { kind: 'text', text: 'Long run. Then' });
    const rows = chatRows(
      input({
        items: items(message('1', 1)),
        pending: [{ localId: 'p-1', text: 'Hi', failed: true }],
        safety: 'crisis',
        live: [
          { key: 'p-0:0', coach: 'trainer', reply, itemId: null, endedAt: null },
          { key: 'p-0:1', coach: 'chef', reply, itemId: '1', endedAt: null },
        ],
        stopped: true,
      }),
    );
    expect(rows.map((row) => row.kind)).toEqual([
      'day',
      'friend',
      'pending',
      'safety',
      'coach',
      'stopped',
    ]);
    expect(rows[4]).toMatchObject({ text: 'Long run.', end: 'streaming', coach: 'trainer' });
  });

  it('draws a streaming coach that tripped as the held line', () => {
    const reply = applyFrame(STARTING, { kind: 'text', text: 'Have a beer, Bob. And' });
    const rows = chatRows(
      input({ live: [{ key: 'k', coach: 'auto', reply, itemId: null, endedAt: null }] }),
    );
    expect(rows).toEqual([expect.objectContaining({ kind: 'held' })]);
  });
});

describe('a coach’s live bubble', () => {
  const streaming = applyFrame(STARTING, { kind: 'text', text: 'Long run. Then' });
  const cut = applyFrame(streaming, { kind: 'cut' });
  const turn = (overrides: Partial<LiveTurn>): LiveTurn => ({
    key: 'p-1:0',
    coach: 'trainer',
    reply: cut,
    itemId: null,
    endedAt: 1_000,
    ...overrides,
  });
  const none = new Set<string>();

  it('shows while it streams, whatever polls come', () => {
    expect(showsLiveTurn(turn({ reply: streaming, endedAt: null }), none, 5_000)).toBe(true);
  });

  it('shows once ended with no item, until a poll is applied', () => {
    expect(showsLiveTurn(turn({}), none, null)).toBe(true);
  });

  it('still shows after a poll that began before it ended', () => {
    expect(showsLiveTurn(turn({}), none, 900)).toBe(true);
    expect(showsLiveTurn(turn({}), none, 1_000)).toBe(true);
  });

  it('is gone once a poll that began after it ended has been applied', () => {
    expect(showsLiveTurn(turn({}), none, 1_001)).toBe(false);
  });

  it('is gone once the timeline holds its item, and shows until then', () => {
    const done = applyFrame(streaming, { kind: 'end', replyId: 'r-1', itemId: 'r-1' });
    expect(showsLiveTurn(turn({ reply: done, itemId: 'r-1' }), new Set(['r-1']), null)).toBe(false);
    expect(showsLiveTurn(turn({ reply: done, itemId: 'r-1' }), none, 5_000)).toBe(true);
  });

  it('leaves the rows when the real message has come and a later poll was applied', () => {
    const live = [turn({})];
    const real = items(coachMessage('r-9', 5, 'Long run. Then rest.'));
    expect(chatRows(input({ items: real, live, polledFrom: null })).map((row) => row.key)).toEqual([
      'day-2027-01-17',
      'r-9',
      'p-1:0',
    ]);
    expect(chatRows(input({ items: real, live, polledFrom: 2_000 })).map((row) => row.key)).toEqual(
      ['day-2027-01-17', 'r-9'],
    );
  });
});
