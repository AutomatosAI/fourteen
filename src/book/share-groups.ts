// Sharing one of the person's own workouts or recipes with several groups (PRD-003 US-301): an
// item can be in the book of more than one of their groups, each shared and taken out on its own.
// `sharedIn` (GET /v1/book, `mine` only) lists where it is; with several groups the person picks
// the group to share it into, from those it is not in yet, and the item says where it is shared.
// A server before several groups sends no `sharedIn`: the one group's `shared` stands. Pure.

import type { MyGroup } from '../group/on-screen';
import type { BookItem } from './schemas';

/** The groups the item is shared in, as the person's groups name them, in their order. */
export function sharedGroups(item: BookItem, groups: readonly MyGroup[]): readonly MyGroup[] {
  const ids = item.sharedIn ?? [];
  return groups.filter((group) => ids.includes(group.id));
}

/** The groups it can still be shared into; [] when the server does not say where it is. */
export function shareTargets(item: BookItem, groups: readonly MyGroup[]): readonly MyGroup[] {
  if (item.sharedIn === undefined) return [];
  const ids = item.sharedIn;
  return groups.filter((group) => !ids.includes(group.id));
}

/** "Sunday League and The family": the names, joined for a line. */
export function namesOf(groups: readonly MyGroup[]): string {
  const names = groups.map((group) => group.name);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
