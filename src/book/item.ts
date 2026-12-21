// One workout or recipe by its id (PRD-002 US-204, US-205), as the item screen finds it and what it
// offers: one in the library (PRD-007: start it, save it); the person's own (start it, add it to
// the group's book or take it out, delete it); one in the group's book that another member added
// (start it, save a copy, report it; its owner or the group's owner may take it out). Anything a
// coach wrote, or another member shared, can be reported (FR-14, FR-15); the app's own cannot, nor
// what the person shared themselves unless a coach wrote it. Under the title, who wrote it (a
// coach's "Written by AI" caption, or "Comes with the app"; nothing when the server keeps no
// author, as it does for anything but a coach's own draft or a library item saved as it was) and who
// added it to the group's book. Pure.

import { isApiError } from '../api/errors';
import { COACH_NAME } from '../coaches/strings';
import type { CheckInType } from '../today/schemas';
import type { Content } from './content';
import type { BookLibrary, LibraryItem } from './library/schemas';
import type { Book, BookItem, By } from './schemas';
import { BOOK_COPY } from './strings';

export type Found =
  | Readonly<{ kind: 'library'; item: LibraryItem }>
  | Readonly<{ kind: 'mine'; item: BookItem }>
  | Readonly<{ kind: 'group'; item: BookItem }>;

/** The book's item by id: the person's own, then the group's; null when neither holds it. */
export function findItem(id: string, book: Book | undefined): Found | null {
  const mine = book?.mine.find((item) => item.id === id);
  if (mine !== undefined) return { kind: 'mine', item: mine };
  const group = book?.group.find((item) => item.id === id);
  return group === undefined ? null : { kind: 'group', item: group };
}

/** An item's page while its item is read: the item, or why there is none to show (the read's failure,
 * that it is under way, or neither: it is gone). */
export type ItemRead = Readonly<{ found: Found | null; error: unknown; loading: boolean }>;

/**
 * The library's item as it was read. Once the library answers that it has no such item it is gone, not a
 * failure to try again, though the phone may still hold it from before; any other failure leaves the
 * one held.
 */
export function readOfLibrary(data: LibraryItem | undefined, error: unknown): ItemRead {
  if (isApiError(error) && error.kind === 'not_found') {
    return { found: null, error: null, loading: false };
  }
  const found: Found | null = data === undefined ? null : { kind: 'library', item: data };
  return { found, error, loading: found === null && error === null };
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

const byCoach = (item: Readonly<{ by: By }>) => item.by === 'trainer' || item.by === 'chef';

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
  switch (found.kind) {
    case 'library':
      return { ...NONE, save: true, report: byCoach(found.item) };
    case 'mine':
      return mineOffers(found.item, group);
    case 'group':
      return groupOffers(found.item, group);
  }
}

export function contentOf(found: Found): Content {
  return found.item.content;
}

/** Anything not from the library, nor kept from it, is offered as gym first. */
const USUAL_CHECK_IN: CheckInType = 'strength';

/**
 * The check-in a workout's finish offers first: the library's own item says, and so does the library
 * for a copy kept from it, told by its title (no two there share one).
 */
export function checkInTypeOf(found: Found, library: BookLibrary | undefined): CheckInType {
  if (found.kind === 'library') return found.item.checkIn ?? USUAL_CHECK_IN;
  const { title } = found.item.content;
  return library?.workouts.find((row) => row.title === title)?.checkIn ?? USUAL_CHECK_IN;
}

/** Who wrote it: a coach's AI caption, the app's own, or nothing when no author is kept. */
export function whoWrote({ item: { by } }: Found): string | null {
  if (by === 'trainer' || by === 'chef') return BOOK_COPY.writtenByAi(COACH_NAME[by]);
  return by === 'app' ? BOOK_COPY.fromApp : null;
}

/** Who added it to the group's book, when it is there. */
export function addedLine(found: Found): string | null {
  if (found.kind === 'library' || !found.item.shared || found.item.addedBy === null) return null;
  return found.item.addedBy.you
    ? BOOK_COPY.addedByYou
    : BOOK_COPY.addedBy(found.item.addedBy.displayName);
}

/** The lines under the item's title, in order; none for the person's own with no author kept. */
export function itemLines(found: Found): readonly string[] {
  return [whoWrote(found), addedLine(found)].filter((line): line is string => line !== null);
}
