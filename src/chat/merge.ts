// The timeline held on the phone (docs/api.md, GET /v1/groups/current/chat): one merge for every
// page that comes in (the newest, an older one, a poll). Items are kept in time order with no item
// twice: one that comes again replaces the one held by its `id` (a check-in line that changed, a
// message read twice at a page's edge), and the ids a poll names in `gone` leave. Items with the
// same time keep the order they arrived in. Pure.

import type { ChatItem, Page } from './schemas';

export type Timeline = Readonly<{
  items: readonly ChatItem[];
  /** The cursor for the page before the oldest held; null at the start of the timeline. */
  before: string | null;
  /** The cursor for the next poll; null until the newest page has been read. */
  after: string | null;
}>;

export const EMPTY_TIMELINE: Timeline = Object.freeze({ items: [], before: null, after: null });

const timeOf = (item: ChatItem) => Date.parse(item.createdAt);

/** The held items with the incoming merged in, the gone ones out, in time order. */
export function mergeItems(
  held: readonly ChatItem[],
  incoming: readonly ChatItem[],
  gone: readonly string[] = [],
): readonly ChatItem[] {
  const fresh = new Map(incoming.map((item) => [item.id, item]));
  const kept = held.map((item) => fresh.get(item.id) ?? item);
  const heldIds = new Set(held.map((item) => item.id));
  const added = [...fresh.values()].filter((item) => !heldIds.has(item.id));
  const leaving = new Set(gone);
  return [...kept, ...added]
    .filter((item) => !leaving.has(item.id))
    .map((item, index) => ({ item, index }))
    .sort((a, b) => timeOf(a.item) - timeOf(b.item) || a.index - b.index)
    .map(({ item }) => item);
}

/** The newest page, read on open and when the app comes back to the front: it starts afresh. */
export function fromNewest(page: Page): Timeline {
  return { items: mergeItems([], page.items), before: page.before, after: page.after };
}

/** An older page, as the person scrolls up: the cursor moves back, the poll's stays. */
export function withOlder(timeline: Timeline, page: Page): Timeline {
  return { ...timeline, items: mergeItems(timeline.items, page.items), before: page.before };
}

/** A poll: what is newer, with what was taken back; the next poll asks from its cursor. */
export function withPoll(timeline: Timeline, page: Page): Timeline {
  return {
    ...timeline,
    items: mergeItems(timeline.items, page.items, page.gone),
    after: page.after ?? timeline.after,
  };
}

/** One item the phone has from elsewhere (the person's own post, as the server saved it). */
export function withItem(timeline: Timeline, item: ChatItem): Timeline {
  return { ...timeline, items: mergeItems(timeline.items, [item]) };
}
