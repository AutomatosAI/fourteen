// The timeline held on the phone (docs/api.md, GET /v1/groups/current/chat): one merge for every
// page that comes in (the newest, an older one, a poll). Items are kept in time order with no item
// twice: one that comes again replaces the one held by its `id` (a check-in line that changed, a
// message read twice at a page's edge), and the ids a poll names in `gone` leave. Items with the
// same time keep the order they arrived in. The ids polls named `gone` are remembered, and when the
// latest poll applied began, so what the phone holds from elsewhere (the person's own saved posts,
// a coach's cut reply) gives way to the timeline. Pure.

import type { ChatItem, Page } from './schemas';

export type Timeline = Readonly<{
  items: readonly ChatItem[];
  /** The cursor for the page before the oldest held; null at the start of the timeline. */
  before: string | null;
  /** The cursor for the next poll; null until the newest page has been read. */
  after: string | null;
  /** Every id a poll has named in `gone`: it does not come back from what the phone holds. */
  gone: readonly string[];
  /** When the latest poll applied began (ms since the epoch); null before any. */
  polledFrom: number | null;
}>;

export const EMPTY_TIMELINE: Timeline = Object.freeze({
  items: [],
  before: null,
  after: null,
  gone: [],
  polledFrom: null,
});

/** What a timeline started afresh keeps from the one before it. */
type Kept = Pick<Timeline, 'gone' | 'polledFrom'>;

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

/**
 * The newest page, read on open and when the app comes back to the front: it starts afresh, keeping
 * the ids gone and the latest poll's start from `kept`.
 */
export function fromNewest(page: Page, kept: Kept = EMPTY_TIMELINE): Timeline {
  return {
    items: mergeItems([], page.items),
    before: page.before,
    after: page.after,
    gone: kept.gone,
    polledFrom: kept.polledFrom,
  };
}

/** An older page, as the person scrolls up: the cursor moves back, the poll's stays. */
export function withOlder(timeline: Timeline, page: Page): Timeline {
  return { ...timeline, items: mergeItems(timeline.items, page.items), before: page.before };
}

const later = (a: number | null, b: number | null) =>
  a === null ? b : b === null ? a : Math.max(a, b);

/**
 * A poll that began at `startedAt`: what is newer, with what was taken back; the next poll asks
 * from its cursor.
 */
export function withPoll(
  timeline: Timeline,
  page: Page,
  startedAt: number | null = null,
): Timeline {
  const known = new Set(timeline.gone);
  return {
    ...timeline,
    items: mergeItems(timeline.items, page.items, page.gone),
    after: page.after ?? timeline.after,
    gone: [...timeline.gone, ...page.gone.filter((id) => !known.has(id))],
    polledFrom: later(timeline.polledFrom, startedAt),
  };
}

/**
 * The timeline's items with the person's own posts as the server saved them, until a page brings
 * them: the timeline's copy wins once it holds the id, and an id a poll named `gone` does not come
 * back from the saved copy.
 */
export function withSaved(timeline: Timeline, saved: readonly ChatItem[]): readonly ChatItem[] {
  const held = new Set(timeline.items.map((item) => item.id));
  const gone = new Set(timeline.gone);
  const waiting = saved.filter((item) => !held.has(item.id) && !gone.has(item.id));
  return waiting.length === 0 ? timeline.items : mergeItems(timeline.items, waiting);
}

/** One item the phone has from elsewhere (the person's own post, as the server saved it). */
export function withItem(timeline: Timeline, item: ChatItem): Timeline {
  return { ...timeline, items: mergeItems(timeline.items, [item]) };
}
