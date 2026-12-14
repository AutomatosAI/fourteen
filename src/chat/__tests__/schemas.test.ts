// The group chat's answers read with zod (schemas.ts): an item this version cannot read is dropped,
// never the page; a coach's words are screened as they are parsed, and one that trips keeps no
// text at all; an author that cannot be read is null.

import { describe, expect, it } from 'vitest';

import { itemOf, PageSchema, PostedSchema } from '../schemas';
import { checkIn, coachMessage, event, message, page, ROUND_UP_DATA } from './fixtures';

describe('reading the timeline', () => {
  it('reads messages, event lines and the round-up', () => {
    const read = PageSchema.parse(
      page([message('1', 1), checkIn('2', 2), event('3', 3, 'round_up', ROUND_UP_DATA)]),
    );
    expect(read.items.map((item) => item.kind)).toEqual(['message', 'event', 'event']);
    expect(read.gone).toEqual([]);
  });

  it('drops an item it cannot read and keeps the rest', () => {
    const read = PageSchema.parse(
      page([
        message('1', 1),
        event('2', 2, 'new_kind', {}),
        { kind: 'message', id: '' },
        checkIn('3', 3),
      ]),
    );
    expect(read.items.map((item) => item.id)).toEqual(['1', '3']);
  });

  it('reads an unknown check-in type as other, and messages "missing"', () => {
    const odd = event('1', 1, 'check_in', { ...checkIn('1', 1).data, type: 'curling' });
    const read = PageSchema.parse(page([odd], { messages: 'missing', gone: ['x'] }));
    expect(read.items[0]).toMatchObject({ data: { type: 'other' } });
    expect(read.messages).toBe('missing');
    expect(read.gone).toEqual(['x']);
  });

  it('reads an author it cannot place as null', () => {
    expect(itemOf(message('1', 1, { author: { type: 'agent', name: 'x' } }))).toMatchObject({
      author: null,
    });
    expect(itemOf(message('1', 1, { author: null }))).toMatchObject({ author: null });
  });
});

describe('a coach’s words, screened when parsed', () => {
  it('keeps a coach’s words that pass', () => {
    expect(itemOf(coachMessage('1', 1, 'Long, easy run on Saturday.'))).toMatchObject({
      text: 'Long, easy run on Saturday.',
      held: false,
    });
  });

  it('keeps no text of a coach message that trips', () => {
    const item = itemOf(coachMessage('1', 1, 'Good week. You deserve a pint, Bob.'));
    expect(item).toMatchObject({ text: null, held: true });
    expect(JSON.stringify(item)).not.toMatch(/pint/);
  });

  it('never screens a member’s words, and reads a failed coach note', () => {
    expect(itemOf(message('1', 1, { text: 'Have a beer, lads.' }))).toMatchObject({
      text: 'Have a beer, lads.',
      held: false,
    });
    expect(itemOf(coachMessage('2', 2, null, true))).toMatchObject({ failed: true, text: null });
  });

  it('screens the 201’s message too', () => {
    const posted = PostedSchema.parse({ item: coachMessage('1', 1, 'Have a beer, Bob.') });
    expect(posted.item.held).toBe(true);
  });
});
