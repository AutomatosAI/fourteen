// What each cached answer holds of the group, and what happens to it (US-119, US-120, PRD-002):
// one rule for every query family, so a new family cannot be added without saying. On leaving, a
// removal or a change of group, the group's answers are removed outright, and the book keeps the
// person's own and drops the group's part at once. On a block, what the blocked member put on the
// phone comes off at once, from what the phone holds (offline too): their items in the group's
// book, their plans on Today and in the group's week, their cheers on the chat's lines, their place
// in a room and what is theirs in the group's dinners; the book, Today, the week, the room and the
// dinners are then read again. With several groups (PRD-003 US-301) leaving one names it: only the keys that end with
// that group's id go (query-keys.ts GROUP_SCOPED_FAMILIES), whole, and every other group's stay.
// Pure: __tests__/group-data.test.ts walks every family.

import type { QueryClient, QueryKey } from '@tanstack/react-query';

import {
  GROUP_SCOPED_FAMILIES,
  KEY_FAMILIES,
  groupOfKey,
  matchesFamily,
  type KeyFamilyName,
} from '../api/query-keys';
import type { Book } from '../book/schemas';
import type { ChatItem, Page } from '../chat/schemas';
import { NO_GROUP_DINNERS, type GroupDinners } from '../group-dinners/schemas';
import type { Plans, Today } from '../today/schemas';
import type { Room } from '../together/schemas';
import type { WeekPlan } from '../week-plan/schemas';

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

/** Today without the member's plans, them training now, the room they opened or the dinner they shared. */
export function todayWithout(data: unknown, memberId: string): unknown {
  if (!isToday(data)) return data;
  const keep = (list: Plans['today']) => list.filter((plan) => plan.member.memberId !== memberId);
  return {
    ...data,
    plans: { today: keep(data.plans.today), tomorrow: keep(data.plans.tomorrow) },
    trainingNow: data.trainingNow.filter((member) => member.memberId !== memberId),
    together: data.together?.by?.memberId === memberId ? null : data.together,
    dinnerTonight: data.dinnerTonight?.by.memberId === memberId ? null : data.dinnerTonight,
  };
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

const isWeekPlan = (data: unknown): data is WeekPlan =>
  isObject(data) && Array.isArray(data.together);

/** The group's week without the member: a day nobody else is in goes, so no gap says they were. */
export function weekWithout(data: unknown, memberId: string): unknown {
  if (!isWeekPlan(data)) return data;
  const together = data.together
    .map((day) => ({
      ...day,
      members: day.members.filter(({ member }) => member.memberId !== memberId),
    }))
    .filter((day) => day.members.length > 0);
  return { ...data, together };
}

const isRoom = (data: unknown): data is Readonly<{ together: Room }> =>
  isObject(data) && isObject(data.together) && Array.isArray(data.together.people);

/** The room (as GET /v1/together/current answers it) without the member: the person may stay in it, and they no longer see each other. */
export function roomWithout(data: unknown, memberId: string): unknown {
  if (!isRoom(data)) return data;
  const { together } = data;
  return {
    ...data,
    together: {
      ...together,
      by: together.by?.memberId === memberId ? null : together.by,
      people: together.people.filter(({ member }) => member.memberId !== memberId),
    },
  };
}

type Shared = Extract<GroupDinners, { kind: 'shared' }>;

const isShared = (data: unknown): data is Shared =>
  isObject(data) && data.kind === 'shared' && Array.isArray(data.list);

/**
 * The group's dinners without the member: none when they shared them, else without what they added,
 * and with their ticks left and their name off them.
 */
export function dinnersWithout(data: unknown, memberId: string): unknown {
  if (!isShared(data)) return data;
  if (data.by.memberId === memberId) return NO_GROUP_DINNERS;
  const list = data.list
    .filter((item) => item.addedBy?.memberId !== memberId)
    .map((item) =>
      item.ticked?.member?.memberId === memberId
        ? { ...item, ticked: { ...item.ticked, member: null } }
        : item,
    );
  return { ...data, list };
}

const KEEP: GroupDataRule = Object.freeze({ leave: 'keep', block: null });
const REMOVE: GroupDataRule = Object.freeze({ leave: 'remove', block: null });

/** Every family, by what it holds of the group. */
export const GROUP_DATA: Readonly<Record<KeyFamilyName, GroupDataRule>> = Object.freeze({
  /** The person: read again by the leaving itself, never cleared here. */
  me: KEEP,
  memories: KEEP,
  /** The person's own, in no group: leaving one leaves them (docs/api.md, Chef's dinners). */
  dinners: KEEP,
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
  /** The recipes and workouts library: the same for everyone, in no group and about no person. */
  bookLibrary: KEEP,
  /** How to do a move is about no person, but its key names the moves of the group's workouts. */
  moves: REMOVE,
  /** The moves library: every move, in no group and about no person. */
  library: KEEP,
  /** A recipe's figure: numbers about a dish, in no group and about no person. */
  recipeFigure: KEEP,
  /** The person's own, the same in every group (PRD-004 US-411): leaving one leaves them. */
  programmes: KEEP,
  /** The person's days go to every group, but they are read with one group's week: that goes. */
  weekPlan: { leave: 'remove', block: weekWithout },
  /** The league is the group's: another member's name is never in it, so a block changes nothing. */
  league: REMOVE,
  together: { leave: 'remove', block: roomWithout },
  groupDinners: { leave: 'remove', block: dinnersWithout },
  /** A library recipe's picture: about a dish, in no group and about no person. */
  recipePicture: KEEP,
});

const NAMES = Object.keys(GROUP_DATA) as readonly KeyFamilyName[];
const patternOf = (name: KeyFamilyName): QueryKey => KEY_FAMILIES[name].pattern;

/** The families removed outright when the person is no longer in the group. */
export const REMOVED_ON_LEAVE: readonly QueryKey[] = Object.freeze(
  NAMES.filter((name) => GROUP_DATA[name].leave === 'remove').map(patternOf),
);

/** The families read again after a block, once the member's part is off. */
export const REFETCHED_ON_BLOCK: readonly QueryKey[] = Object.freeze(
  NAMES.filter((name) =>
    ['book', 'today', 'weekPlan', 'together', 'groupDinners'].includes(name),
  ).map(patternOf),
);

export type GroupCache = Pick<
  QueryClient,
  'cancelQueries' | 'invalidateQueries' | 'removeQueries' | 'setQueriesData'
>;

/** A key of the group named, in a family that holds the group's data. */
function isOfGroup(queryKey: QueryKey, groupId: string): boolean {
  const name = NAMES.find((each) => matchesFamily(each, queryKey));
  if (name === undefined || GROUP_DATA[name].leave === 'keep') return false;
  return GROUP_SCOPED_FAMILIES.includes(name) && groupOfKey(queryKey) === groupId;
}

/**
 * One group's answers off the phone, whole (the person's own book is in every other group's key):
 * a read under way is stopped first, so its answer cannot put them back. An invite's preview is
 * nobody's group and goes too.
 */
async function dropOneGroup(queryClient: GroupCache, groupId: string): Promise<void> {
  const predicate = ({ queryKey }: { readonly queryKey: QueryKey }) => isOfGroup(queryKey, groupId);
  await queryClient.cancelQueries({ predicate });
  queryClient.removeQueries({ predicate });
  queryClient.removeQueries({ queryKey: patternOf('invite') });
}

/**
 * The group's part of every family off the phone: removed, or the person's own kept. A read of a
 * kept family that is under way was asked for while the person was in the group, and its answer
 * would put the group's part back: it is stopped first, and the family is read again. Named, only
 * that group's keys go, and the person's other groups' stay.
 */
export async function dropGroupData(queryClient: GroupCache, groupId?: string): Promise<void> {
  if (groupId !== undefined) {
    await dropOneGroup(queryClient, groupId);
    return;
  }
  for (const name of NAMES) {
    if (GROUP_DATA[name].leave === 'remove') {
      queryClient.removeQueries({ queryKey: patternOf(name) });
    }
  }
  for (const name of NAMES) {
    const { leave } = GROUP_DATA[name];
    if (leave === 'remove' || leave === 'keep') continue;
    const queryKey = patternOf(name);
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueriesData({ queryKey }, leave);
    // Not awaited: the phone may be offline, and the group's part is off already.
    void queryClient.invalidateQueries({ queryKey });
  }
}

/** The member's part of every family off the phone, from what it holds now; a read under way, asked
 * for before the block, is stopped first. The caller reads the families again. */
export async function dropMemberData(
  queryClient: Pick<QueryClient, 'cancelQueries' | 'setQueriesData'>,
  memberId: string,
): Promise<void> {
  for (const name of NAMES) {
    const { block } = GROUP_DATA[name];
    if (block === null) continue;
    await queryClient.cancelQueries({ queryKey: patternOf(name) });
    queryClient.setQueriesData({ queryKey: patternOf(name) }, (data: unknown) =>
      data === undefined ? data : block(data, memberId),
    );
  }
}
