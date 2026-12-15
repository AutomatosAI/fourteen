// One workout or recipe by its id (PRD-002 US-204, US-205), as the item screen finds it and what it
// offers: one that comes with the app (start it, save it); the person's own (start it, add it to
// the group's book or take it out, delete it); one in the group's book that another member added
// (start it, save a copy, report it; its owner or the group's owner may take it out). Anything a
// coach wrote, or another member shared, can be reported (FR-14, FR-15); the app's own cannot, nor
// what the person shared themselves unless a coach wrote it. Under the title, who wrote it (a
// coach's "Written by AI" caption, or "Comes with the app"; nothing when the server keeps no
// author, as it does for anything but a coach's own draft saved as it was) and who added it to the
// group's book. Pure.

import { COACH_NAME } from '../coaches/strings';
import type { CheckInType } from '../today/schemas';
import type { Content } from './content';
import type { Book, BookItem, By } from './schemas';
import { starterById, STARTER_WORKOUTS } from './starters';
import { BOOK_COPY } from './strings';

export type Found =
  | Readonly<{ kind: 'app'; id: string; content: Content }>
  | Readonly<{ kind: 'mine'; item: BookItem }>
  | Readonly<{ kind: 'group'; item: BookItem }>;

/** The item by id: the app's, then the person's own, then the group's; null when none holds it. */
export function findItem(id: string, book: Book | undefined): Found | null {
  const starter = starterById(id);
  if (starter !== null) return { kind: 'app', id, content: starter.content };
  const mine = book?.mine.find((item) => item.id === id);
  if (mine !== undefined) return { kind: 'mine', item: mine };
  const group = book?.group.find((item) => item.id === id);
  return group === undefined ? null : { kind: 'group', item: group };
}

export type ItemOffers = Readonly<{
  save: boolean;
  share: boolean;
  unshare: boolean;
  remove: boolean;
  copy: boolean;
  report: boolean;
}>;

const NONE: ItemOffers = Object.freeze({
  save: false,
  share: false,
  unshare: false,
  remove: false,
  copy: false,
  report: false,
});

type InGroup = Readonly<{ owner: boolean }> | null;

const byCoach = (item: BookItem) => item.by === 'trainer' || item.by === 'chef';

function mineOffers(item: BookItem, group: InGroup): ItemOffers {
  const inGroup = group !== null;
  return {
    ...NONE,
    share: inGroup && !item.shared,
    unshare: inGroup && item.shared,
    remove: true,
    report: byCoach(item),
  };
}

function groupOffers(item: BookItem, group: InGroup): ItemOffers {
  const yours = item.addedBy?.you === true;
  return {
    ...NONE,
    unshare: group?.owner === true || yours,
    copy: true,
    report: byCoach(item) || !yours,
  };
}

/** What the item offers, for a person in a group or not, the group's owner or not. */
export function offersOf(found: Found, group: InGroup): ItemOffers {
  if (found.kind === 'app') return { ...NONE, save: true };
  return found.kind === 'mine' ? mineOffers(found.item, group) : groupOffers(found.item, group);
}

export function contentOf(found: Found): Content {
  return found.kind === 'app' ? found.content : found.item.content;
}

export function idOf(found: Found): string {
  return found.kind === 'app' ? found.id : found.item.id;
}

export function byOf(found: Found): By {
  return found.kind === 'app' ? 'app' : found.item.by;
}

/** The check-in a workout's finish offers first: the app's own says; anything else is gym. */
export function checkInTypeOf(content: Content): CheckInType {
  const starter = STARTER_WORKOUTS.find((each) => each.content.title === content.title);
  return starter?.type ?? 'strength';
}

/** Who wrote it: a coach's AI caption, the app's own, or nothing when no author is kept. */
export function whoWrote(found: Found): string | null {
  const by = byOf(found);
  if (by === 'trainer' || by === 'chef') return BOOK_COPY.writtenByAi(COACH_NAME[by]);
  return by === 'app' ? BOOK_COPY.fromApp : null;
}

/** Who added it to the group's book, when it is there. */
export function addedLine(found: Found): string | null {
  if (found.kind === 'app' || !found.item.shared || found.item.addedBy === null) return null;
  return found.item.addedBy.you
    ? BOOK_COPY.addedByYou
    : BOOK_COPY.addedBy(found.item.addedBy.displayName);
}

/** The lines under the item's title, in order; none for the person's own with no author kept. */
export function itemLines(found: Found): readonly string[] {
  return [whoWrote(found), addedLine(found)].filter((line): line is string => line !== null);
}
