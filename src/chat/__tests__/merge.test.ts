// The one merge (merge.ts): time order, no item twice, an item that came again replaces the one
// held, a page that overlaps, `gone` leaving, and each kind of page moving only its own cursor.

import { describe, expect, it } from 'vitest';

import { EMPTY_TIMELINE, fromNewest, mergeItems, withItem, withOlder, withPoll } from '../merge';
import { itemOf, PageSchema, type ChatItem } from '../schemas';
import { checkIn, message, page } from './fixtures';

const items = (...raw: unknown[]): readonly ChatItem[] =>
  raw.map((each) => itemOf(each)).filter((each): each is ChatItem => each !== null);
const ids = (list: readonly ChatItem[]) => list.map((item) => item.id);

describe('the merge', () => {
  it('keeps time order whatever order the items came in', () => {
    expect(
      ids(mergeItems(items(message('c', 3)), items(message('a', 1), message('b', 2)))),
    ).toEqual(['a', 'b', 'c']);
  });

  it('holds no item twice, and an item that came again replaces the one held', () => {
    const held = items(message('a', 1), checkIn('b', 2));
    const changed = items({ ...checkIn('b', 2), data: { ...checkIn('b', 2).data, minutes: 60 } });
    const merged = mergeItems(held, changed);
    expect(ids(merged)).toEqual(['a', 'b']);
    expect(merged[1]).toMatchObject({ data: { minutes: 60 } });
  });

  it('merges a page that overlaps what is held', () => {
    const merged = mergeItems(
      items(message('a', 1), message('b', 2)),
      items(message('b', 2), message('c', 3)),
    );
    expect(ids(merged)).toEqual(['a', 'b', 'c']);
  });

  it('drops the ids in gone', () => {
    expect(ids(mergeItems(items(message('a', 1), checkIn('b', 2)), [], ['b']))).toEqual(['a']);
  });

  it('keeps the order items with the same time arrived in', () => {
    expect(ids(mergeItems(items(message('x', 1)), items(message('y', 1))))).toEqual(['x', 'y']);
  });
});

describe('pages on the timeline', () => {
  const newest = PageSchema.parse(page([message('b', 2)], { before: 'b-1', after: 'a-1' }));

  it('starts afresh from the newest page', () => {
    expect(fromNewest(newest)).toEqual({ items: newest.items, before: 'b-1', after: 'a-1' });
    expect(EMPTY_TIMELINE.after).toBeNull();
  });

  it('moves only the before cursor for an older page', () => {
    const older = PageSchema.parse(page([message('a', 1)], { before: null, after: null }));
    const timeline = withOlder(fromNewest(newest), older);
    expect(ids(timeline.items)).toEqual(['a', 'b']);
    expect(timeline).toMatchObject({ before: null, after: 'a-1' });
  });

  it('moves the after cursor for a poll and drops what is gone', () => {
    const start = withItem(fromNewest(newest), items(checkIn('c', 3))[0] as ChatItem);
    const poll = PageSchema.parse(
      page([message('d', 4)], { before: null, after: 'a-2', gone: ['c'] }),
    );
    const timeline = withPoll(start, poll);
    expect(ids(timeline.items)).toEqual(['b', 'd']);
    expect(timeline).toMatchObject({ before: 'b-1', after: 'a-2' });
    const empty = PageSchema.parse(page([], { after: null }));
    expect(withPoll(timeline, empty).after).toBe('a-2');
  });
});
