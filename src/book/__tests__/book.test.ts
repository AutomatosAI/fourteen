// The book's answers and calls (PRD-002 US-204, US-205): an item this version cannot read, or whose
// words the safety gate holds back, is left out and never breaks the list; a field the contract
// does not name is dropped; the calls send what the contract names, and a draft is read whole and
// screened before it is shown.

import { describe, expect, it } from 'vitest';

import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import {
  copyToMine,
  deleteFromBook,
  isDraftRefusal,
  keepInBook,
  readBook,
  requestRecipeDraft,
  requestWorkoutDraft,
  shareWithGroup,
  takeOutOfGroupBook,
} from '../api';
import { ContentSchema, MoveSchema, partsInOrder, WorkoutSchema } from '../content';
import { BookSchema, bookItemOf } from '../schemas';
import { BOB, bookItem, HELD_WORKOUT, RECIPE, WORKOUT } from './fixtures';

describe('the content schema', () => {
  it('takes exactly one of reps and seconds', () => {
    const move = { name: 'Squats', reps: 10, seconds: null, rest: 30, note: null };
    expect(MoveSchema.safeParse(move).success).toBe(true);
    expect(MoveSchema.safeParse({ ...move, seconds: 30 }).success).toBe(false);
    expect(MoveSchema.safeParse({ ...move, reps: null }).success).toBe(false);
  });

  it('keeps the parts in order with the main part there', () => {
    expect(partsInOrder([{ part: 'warm_up' }, { part: 'main' }, { part: 'cool_down' }])).toBe(true);
    expect(partsInOrder([{ part: 'main' }])).toBe(true);
    expect(partsInOrder([{ part: 'main' }, { part: 'warm_up' }])).toBe(false);
    expect(partsInOrder([{ part: 'warm_up' }])).toBe(false);
    expect(partsInOrder([{ part: 'main' }, { part: 'main' }])).toBe(false);
  });

  it('refuses a text over two lines, and drops a field it does not name', () => {
    expect(WorkoutSchema.safeParse({ ...WORKOUT, title: 'Two\nlines' }).success).toBe(false);
    expect(WorkoutSchema.safeParse({ ...WORKOUT, title: '' }).success).toBe(false);
    const read = ContentSchema.parse({ ...RECIPE, calories: 600, source: 'x' });
    expect(read).not.toHaveProperty('calories');
    expect(read).toEqual(RECIPE);
  });

  it('refuses piled combining marks and a text with nothing visible (review)', () => {
    const move = { name: 'Squats', reps: 10, seconds: null, rest: 30, note: null };
    const piled = `Squ\u0301\u0302\u0303\u0304ats`;
    expect(MoveSchema.safeParse({ ...move, name: piled }).success).toBe(false);
    expect(MoveSchema.safeParse({ ...move, name: '\u3164\u3164' }).success).toBe(false);
    expect(MoveSchema.safeParse({ ...move, name: '\u200B\uFE0F' }).success).toBe(false);
    expect(WorkoutSchema.safeParse({ ...WORKOUT, title: '\u115F' }).success).toBe(false);
    expect(MoveSchema.safeParse({ ...move, name: 'Café squats' }).success).toBe(true);
    expect(MoveSchema.safeParse({ ...move, name: 'Squats \u{1F4AA}' }).success).toBe(true);
  });
});

describe('the book as read', () => {
  it('reads both lists, and the group’s as none when it is broken', () => {
    const book = BookSchema.parse({ mine: [bookItem('b-1')], group: 'broken' });
    expect(book.mine.map((item) => item.id)).toEqual(['b-1']);
    expect(book.group).toEqual([]);
  });

  it('leaves out an item it cannot read or whose words are held back, keeping the rest', () => {
    const book = BookSchema.parse({
      mine: [
        bookItem('b-1'),
        bookItem('b-2', { content: { kind: 'poem' } }),
        bookItem('b-3', { content: HELD_WORKOUT }),
        { id: 'b-4' },
      ],
      group: [bookItem('b-5', { shared: true, addedBy: BOB, by: 'chef', content: RECIPE })],
    });
    expect(book.mine.map((item) => item.id)).toEqual(['b-1']);
    expect(book.group.map((item) => item.id)).toEqual(['b-5']);
  });

  it('reads an unknown author as none and drops fields it does not name', () => {
    const item = bookItemOf(bookItem('b-1', { by: 'robot', extra: true }));
    expect(item?.by).toBeNull();
    expect(item).not.toHaveProperty('extra');
  });
});

describe('the book’s calls', () => {
  const ITEM = { status: 201, body: { item: bookItem('b-9') } };

  it('reads the book, and keeps, shares, takes out, copies and deletes by id', async () => {
    const server = fakeServer({
      'GET /v1/book': { status: 200, body: { mine: [bookItem('b-1')], group: [] } },
      'POST /v1/book': ITEM,
      'PUT /v1/book/b-1/share': { status: 204 },
      'DELETE /v1/book/b-1/share': { status: 204 },
      'POST /v1/book/b-1/copy': ITEM,
      'DELETE /v1/book/b-1': { status: 204 },
    });
    expect((await readBook(server.client)).mine).toHaveLength(1);
    expect((await keepInBook(server.client, WORKOUT, 'trainer')).id).toBe('b-9');
    await shareWithGroup(server.client, 'b-1');
    await takeOutOfGroupBook(server.client, 'b-1');
    expect((await copyToMine(server.client, 'b-1')).id).toBe('b-9');
    await deleteFromBook(server.client, 'b-1');
    expect(server.bodies()[1]).toEqual({ content: WORKOUT, by: 'trainer' });
    expect(server.calls()).toEqual([
      'GET /v1/book',
      'POST /v1/book',
      'PUT /v1/book/b-1/share',
      'DELETE /v1/book/b-1/share',
      'POST /v1/book/b-1/copy',
      'DELETE /v1/book/b-1',
    ]);
  });

  it('reads a draft whole and screens it before it is shown', async () => {
    const ask = { minutes: 30, kit: 'none', focus: 'legs', note: null } as const;
    const shown = fakeServer({
      'POST /v1/workouts/drafts': { status: 200, body: { draft: WORKOUT } },
    });
    expect(await requestWorkoutDraft(shown.client, ask)).toEqual({
      kind: 'draft',
      content: WORKOUT,
    });
    expect(shown.bodies()).toEqual([ask]);
    const held = fakeServer({
      'POST /v1/workouts/drafts': { status: 200, body: { draft: HELD_WORKOUT } },
    });
    expect(await requestWorkoutDraft(held.client, ask)).toEqual({ kind: 'held' });
    const wrong = fakeServer({
      'POST /v1/recipes/drafts': { status: 200, body: { draft: WORKOUT } },
    });
    expect(await requestRecipeDraft(wrong.client, { text: 'Dinner for two' })).toEqual({
      kind: 'unreadable',
    });
  });

  it('knows the draft refusal by its code', async () => {
    const server = fakeServer({ 'POST /v1/recipes/drafts': refused(502, 'draft_failed') });
    const error = await requestRecipeDraft(server.client, { text: 'Dinner' }).catch((e) => e);
    expect(isDraftRefusal(error)).toBe(true);
    expect(isDraftRefusal(new Error('no'))).toBe(false);
  });
});
