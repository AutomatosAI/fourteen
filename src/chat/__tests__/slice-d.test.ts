// The chat's part of slice D: the `left` line, a quote the server marks `replyHidden`, the long
// press's actions (actions.ts: Report and Block on a friend's message, Report this on a coach's,
// nothing elsewhere) and their accessibility actions, the row a tap on a push aims at, the tap's
// params, the chat's own clearing when the person is no longer in the group, and "posted in this
// launch" for the one ask.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { BLOCK_COPY } from '../../blocks/strings';
import { REPORT_COPY } from '../../reports/strings';
import { advanceGeneration } from '../../session/generation';
import {
  ACTION_BLOCK,
  ACTION_REPORT,
  messageActions,
  NO_SHEET,
  rowActionsOf,
  sheetFor,
} from '../actions';
import { chatClearSteps } from '../on-phone';
import { chatTapOf, chatTapParams } from '../params';
import { hasPosted, markPosted } from '../posted';
import { itemOf, type ChatItem } from '../schemas';
import { CHAT_COPY, EVENT_COPY } from '../strings';
import { chatRows, focusRow, type ChatRow, type ChatViewInput } from '../view';
import { eventWords } from '../words';
import { BOB, coachMessage, event, message, SAM } from './fixtures';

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

const rowsOf = (...raw: unknown[]) =>
  chatRows(input({ items: items(...raw) })).filter((row) => row.kind !== 'day');

describe('the left line', () => {
  it('reads "{Name} is no longer in the group." for leaving and removal alike', () => {
    const left = itemOf(event('e-1', 1, 'left', { member: BOB }));
    expect(left).not.toBeNull();
    if (left === null || left.kind !== 'event') return;
    expect(eventWords(left)).toBe('Bob is no longer in the group.');
    expect(EVENT_COPY.left('Bob')).toBe('Bob is no longer in the group.');
  });
});

describe('a quoted message', () => {
  it('shows "Hidden message", with no text and no name, when the server marks it replyHidden', () => {
    const [row] = rowsOf(message('2', 2, { replyTo: 'gone-1', replyHidden: true }));
    expect(row).toMatchObject({ kind: 'friend', quote: { kind: 'hidden' } });
    expect(CHAT_COPY.hiddenQuote).toBe('Hidden message');
  });

  it('shows who wrote the quoted message and its words while the timeline holds it', () => {
    const rows = rowsOf(
      message('1', 1, { text: 'Who’s in?' }),
      message('2', 2, { author: { type: 'member', ...SAM }, replyTo: '1', replyHidden: false }),
    );
    expect(rows[1]).toMatchObject({
      kind: 'own',
      quote: { kind: 'shown', text: 'Bob: Who’s in?' },
    });
  });

  it('shows no quote for one the timeline does not hold, a removed one, or none at all', () => {
    const rows = rowsOf(
      message('1', 1, { removed: true, text: null }),
      message('2', 2, { replyTo: '1' }),
      message('3', 3, { replyTo: 'not-held' }),
      message('4', 4),
    );
    expect(rows.slice(1).map((row) => (row.kind === 'friend' ? row.quote : 'x'))).toEqual([
      null,
      null,
      null,
    ]);
  });

  it('reads an answer without replyHidden as not hidden', () => {
    const read = itemOf(message('1', 1, { replyTo: 'x' }));
    expect(read?.kind === 'message' && read.replyHidden).toBeFalsy();
  });
});

describe('the long press', () => {
  const [friend, coach, own, line] = rowsOf(
    message('1', 1),
    coachMessage('2', 2, 'Swim instead.'),
    message('3', 3, { author: { type: 'member', ...SAM } }),
    event('4', 4, 'joined', { member: BOB }),
  ) as ChatRow[];

  it('offers Report and Block {Name} on a friend’s message, with the line', () => {
    const actions = friend === undefined ? null : messageActions(friend);
    expect(actions).toEqual({
      report: { kind: 'item', itemId: '1' },
      reportLabel: 'Report',
      block: { memberId: BOB.memberId, name: 'Bob' },
      line: 'Reports go to us, not to the group. Blocking hides Bob’s messages from you; they aren’t told.',
    });
    expect(rowActionsOf(actions ?? fail())).toEqual([
      { name: ACTION_REPORT, label: 'Report' },
      { name: ACTION_BLOCK, label: BLOCK_COPY.block('Bob') },
    ]);
  });

  it('offers only Report this on a coach’s message', () => {
    const actions = coach === undefined ? null : messageActions(coach);
    expect(actions).toEqual({
      report: { kind: 'item', itemId: '2' },
      reportLabel: REPORT_COPY.title,
      block: null,
      line: 'Reports go to us, not to the group.',
    });
    expect(rowActionsOf(actions ?? fail())).toEqual([
      { name: ACTION_REPORT, label: 'Report this' },
    ]);
  });

  it('offers nothing on the person’s own message or an event line', () => {
    expect(own === undefined ? 'x' : messageActions(own)).toBeNull();
    expect(line === undefined ? 'x' : messageActions(line)).toBeNull();
  });

  it('offers nothing on a removed message or a coach’s reply the timeline does not hold yet', () => {
    const [removed] = rowsOf(message('1', 1, { removed: true, text: null }));
    expect(removed === undefined ? 'x' : messageActions(removed)).toBeNull();
    const streaming: ChatRow = {
      kind: 'coach',
      key: 'live',
      itemId: null,
      coach: 'auto',
      text: 'Hm',
      time: '09:00',
      end: 'streaming',
    };
    expect(messageActions(streaming)).toBeNull();
  });

  it('reports, but cannot block, a writer the server names no memberId for', () => {
    const anonymous = rowsOf(message('1', 1, { author: null }))[0];
    expect(anonymous === undefined ? null : messageActions(anonymous)).toMatchObject({
      block: null,
      line: REPORT_COPY.goesTo,
    });
  });

  it('opens the sheet an action names: the report, the block, or none', () => {
    const actions = friend === undefined ? fail() : (messageActions(friend) ?? fail());
    expect(sheetFor(actions, ACTION_REPORT)).toEqual({ kind: 'report', target: actions.report });
    expect(sheetFor(actions, ACTION_BLOCK)).toEqual({
      kind: 'block',
      target: { memberId: BOB.memberId, name: 'Bob' },
    });
    expect(sheetFor(actions, 'activate')).toBe(NO_SHEET);
    const coachActions = coach === undefined ? fail() : (messageActions(coach) ?? fail());
    expect(sheetFor(coachActions, ACTION_BLOCK)).toBe(NO_SHEET);
  });
});

function fail(): never {
  throw new Error('expected a value');
}

describe('a tap on a push', () => {
  it('aims at the item it names while the rows hold it, else at the newest', () => {
    const rows = rowsOf(message('1', 1), message('2', 2));
    expect(focusRow(rows, '1')).toBe('1');
    expect(focusRow(rows, 'gone')).toBeNull();
    expect(focusRow(rows, null)).toBeNull();
  });

  it('reads its params back: the tap, and the item when there is one', () => {
    expect(chatTapOf(chatTapParams('3', 'i-1'))).toEqual({ at: '3', itemId: 'i-1' });
    expect(chatTapOf(chatTapParams('4', null))).toEqual({ at: '4', itemId: null });
    expect(chatTapOf({})).toBeNull();
    expect(chatTapOf({ at: ['1', '2'], item: 'x' })).toBeNull();
    expect(chatTapOf({ at: '5', item: ['a', 'b'] })).toEqual({ at: '5', itemId: null });
  });
});

describe('no longer in the group', () => {
  it('clears the chat’s newest page, the session’s posts and the chat’s unsent words', async () => {
    const removed: unknown[] = [];
    let forgotten = 0;
    let draftsForgotten = 0;
    const forgot: string[] = [];
    const steps = chatClearSteps(
      { removeQueries: (filters) => removed.push(filters) },
      'g-1',
      (groupId) => {
        forgot.push(groupId);
        forgotten += 1;
      },
      (groupId) => {
        forgot.push(groupId);
        draftsForgotten += 1;
      },
    );
    for (const step of steps) await step();
    // that group's page only (PRD-003 US-301): another group's chat stays
    expect(removed).toEqual([{ queryKey: ['chat', 'newest', 'g-1'] }]);
    expect(forgot).toEqual(['g-1', 'g-1']);
    expect(forgotten).toBe(1);
    expect(draftsForgotten).toBe(1);
  });
});

describe('posted in this launch', () => {
  it('holds for the session it was made in, not the next person’s', () => {
    advanceGeneration();
    expect(hasPosted()).toBe(false);
    markPosted();
    expect(hasPosted()).toBe(true);
    advanceGeneration();
    expect(hasPosted()).toBe(false);
  });
});
