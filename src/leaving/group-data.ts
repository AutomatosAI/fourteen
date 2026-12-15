// What each cached answer holds of the group, and what happens to it (US-119, US-120, PRD-002):
// one rule for every query family, so a new family cannot be added without saying. On leaving, a
// removal or a change of group, the group's answers are removed outright, and the book keeps the
// person's own and drops the group's part at once. On a block, what the blocked member put on the
// phone comes off at once, from what the phone holds (offline too): their items in the group's
// book, their plans on Today and their cheers on the chat's lines; the book and Today are then read
// again. Pure: __tests__/group-data.test.ts walks every family.

import type { QueryClient, QueryKey } from '@tanstack/react-query';

import { KEY_FAMILIES, type KeyFamilyName } from '../api/query-keys';
import type { Book } from '../book/schemas';
import type { ChatItem, Page } from '../chat/schemas';
import type { Plans, Today } from '../today/schemas';

/** What leaving does to a family: nothing (the person's own), remove it, or keep the person's own. */
export type OnLeave = 'keep' | 'remove' | ((data: unknown) => unknown);

/** What a block does to a family: nothing, or the data with the member's part taken off. */
export type OnBlock = null | ((data: unknown, memberId: string) => unknown);

export type GroupDataRule = Readonly<{ leave: OnLeave; block: OnBlock }>;

const isObject = (data: unknown): data is Record<string, unknown> =>
  data !== null && typeof data === 'object';

const isBook = (data: unknown): data is Book =>
  isObject(data) && Array.isArray(data.mine) && Array.isArray(data.group);

const isToday = (data: unknown): data is Today => isObject(data) && isObject(data.plans);

const isPage = (data: unknown): data is Page => isObject(data) && Array.isArray(data.items);

/** The person's own book, the group's part dropped. */
export function bookWithoutGroup(data: unknown): unknown {
  return isBook(data) ? { ...data, group: [] } : data;
}

/** The group's book without what the member added. */
export function bookWithout(data: unknown, memberId: string): unknown {
  if (!isBook(data)) return data;
  return { ...data, group: data.group.filter((item) => item.addedBy?.memberId !== memberId) };
}

/** Today without the member's plans. */
export function todayWithout(data: unknown, memberId: string): unknown {
  if (!isToday(data)) return data;
  const keep = (list: Plans['today']) => list.filter((plan) => plan.member.memberId !== memberId);
  return { ...data, plans: { today: keep(data.plans.today), tomorrow: keep(data.plans.tomorrow) } };
}

function itemWithoutCheer(item: ChatItem, memberId: string): ChatItem {
  if (item.kind !== 'event' || item.cheers === null || item.cheers === undefined) return item;
  const by = item.cheers.by.filter((member) => member.memberId !== memberId);
  const gone = item.cheers.by.length - by.length;
  return { ...item, cheers: { ...item.cheers, by, count: Math.max(0, item.cheers.count - gone) } };
}

/** The chat's newest page without the member's cheers. */
export function chatWithout(data: unknown, memberId: string): unknown {
  if (!isPage(data)) return data;
  return { ...data, items: data.items.map((item) => itemWithoutCheer(item, memberId)) };
}

const KEEP: GroupDataRule = Object.freeze({ leave: 'keep', block: null });
const REMOVE: GroupDataRule = Object.freeze({ leave: 'remove', block: null });

/** Every family, by what it holds of the group. */
export const GROUP_DATA: Readonly<Record<KeyFamilyName, GroupDataRule>> = Object.freeze({
  /** The person: read again by the leaving itself, never cleared here. */
  me: KEEP,
  memories: KEEP,
  group: REMOVE,
  invite: REMOVE,
  today: { leave: 'remove', block: todayWithout },
  boards: REMOVE,
  days: REMOVE,
  chat: { leave: 'remove', block: chatWithout },
  sharing: REMOVE,
  notifications: REMOVE,
  blocks: REMOVE,
  book: { leave: bookWithoutGroup, block: bookWithout },
});

const NAMES = Object.keys(GROUP_DATA) as readonly KeyFamilyName[];
const patternOf = (name: KeyFamilyName): QueryKey => KEY_FAMILIES[name].pattern;

/** The families removed outright when the person is no longer in the group. */
export const REMOVED_ON_LEAVE: readonly QueryKey[] = Object.freeze(
  NAMES.filter((name) => GROUP_DATA[name].leave === 'remove').map(patternOf),
);

/** The families read again after a block, once the member's part is off. */
export const REFETCHED_ON_BLOCK: readonly QueryKey[] = Object.freeze(
  NAMES.filter((name) => name === 'book' || name === 'today').map(patternOf),
);

type Cache = Pick<QueryClient, 'removeQueries' | 'setQueriesData'>;

/** The group's part of every family off the phone: removed, or the person's own kept. */
export function dropGroupData(queryClient: Cache): void {
  for (const name of NAMES) {
    const { leave } = GROUP_DATA[name];
    const queryKey = patternOf(name);
    if (leave === 'remove') queryClient.removeQueries({ queryKey });
    else if (leave !== 'keep') queryClient.setQueriesData({ queryKey }, leave);
  }
}

/** The member's part of every family off the phone, from what it holds now. */
export function dropMemberData(queryClient: Pick<QueryClient, 'setQueriesData'>, memberId: string) {
  for (const name of NAMES) {
    const { block } = GROUP_DATA[name];
    if (block === null) continue;
    queryClient.setQueriesData({ queryKey: patternOf(name) }, (data: unknown) =>
      data === undefined ? data : block(data, memberId),
    );
  }
}
