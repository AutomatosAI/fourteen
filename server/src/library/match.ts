// Which move of the library a move's name in a workout means (PRD-006 US-605, PRD-007), so a workout's
// page can open it. Pure. A name on a list read by eye means the exercise the list gives it, when the
// library has it: the checked list of pictures (moves/list.ts), else the moves' other names
// (other-names.ts). Any other name means a library move whose name is the same, compared as the lists
// compare them (`moveKeyOf`): never one that is only near. Two library moves of one name: the one with
// a picture, then the lower number.

import { moveKeyOf } from '../moves/list.js';
import type { Named } from './reads.js';

const first = (one: Named, other: Named): number => Number(other.picture) - Number(one.picture) || one.id - other.id;

/** The library move the name means, or null. `listed` is the exercise a list gives it. */
export function libraryMatchOf(name: string, listed: number | undefined, found: readonly Named[]): Named | null {
  const byList = listed === undefined ? undefined : found.find((one) => one.id === listed);
  if (byList !== undefined) return byList;
  const key = moveKeyOf(name);
  return [...found.filter((one) => one.key === key)].sort(first)[0] ?? null;
}
