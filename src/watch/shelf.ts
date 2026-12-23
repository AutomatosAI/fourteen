// The workouts the watch keeps ready (docs/watch-link.md, `workout`): the programme's next session, or
// the last workout done, and up to ten from the person's own book. This is where it is decided which
// workouts cross: the person's own and never one another member shared, each through the safety gate
// (contentPasses, the one the app shows them through), and none whose writer is not known, because the
// watch has to say "Written by AI" where the iPhone does: whose words one is, is writer.ts's to tell
// (src/workouts/voice), as for the workout under way. A workout is told from another by what it
// holds: the same one keeps its id wherever it stands, and a changed one is a new one. Pure.

import type { Workout } from '../book/content';
import { checkInTypeOf } from '../book/item';
import type { BookLibrary } from '../book/library/schemas';
import { isLibraryId } from '../book/library/id';
import type { Book } from '../book/schemas';
import { contentPasses } from '../book/screen-content';
import { startInputOf, type NextSession } from '../programmes/next-session';
import type { Player } from '../workouts/player';
import { writerOf } from '../workouts/voice/writer';
import type { Row, ShelfEntry } from './kept';
import { makeMessage, writeMessage, type Body } from './messages';
import { WORKOUTS_MOST, WorkoutThingSchema } from './messages-bodies';

export type Thing = Body<'workout'>;
type Place = Row['as'];

/** The workouts the watch last said it has, and when it said so. */
export type HeldWorkouts = Readonly<{ ids: readonly string[]; at: number }>;

/** One the watch did not keep is not sent again sooner than this, or it could go back and forth all day. */
export const SENT_AGAIN_MS = 10 * 60 * 1000;

const PROBE = '0000000000000000';
const isKept = (thing: Thing) =>
  writeMessage(makeMessage('workout', { id: PROBE, mark: PROBE, at: 0 }, thing), 'phone') !== null;

/** The thing as its text, only the fields that cross; null for one that may not or does not fit. */
export function textOf(thing: Thing): string | null {
  const read = WorkoutThingSchema.safeParse(thing);
  if (!read.success || !contentPasses(read.data.workout satisfies Workout)) return null;
  return isKept(read.data) ? JSON.stringify(read.data) : null;
}

export function nextThing(next: NextSession): Thing {
  const { itemId, type, workout, programme } = startInputOf(next);
  // every programme is Trainer's (PRD-004 US-411)
  return { itemId, type, writer: 'trainer', programme: programme ?? null, workout };
}

/** The person's own workouts, in the book's order. */
export function bookThings(book: Book | undefined, library: BookLibrary | undefined) {
  return (book?.mine ?? []).flatMap((item): readonly Thing[] => {
    const { content } = item;
    if (content.kind !== 'workout') return [];
    const type = checkInTypeOf({ kind: 'mine', item }, library);
    return [{ itemId: item.id, type, writer: item.by, programme: null, workout: content }];
  });
}

/** What says a workout is the person's own to do again: the book as the phone last read it, and `draft`,
 * when it has no id in one because it is a draft of Trainer's that was never saved. */
type DoneSources = Readonly<{ book?: Book; draft: boolean }>;

/** One of the app's library, one in their own book, or a session or a draft Trainer wrote for them. One
 * with no id may be a room's too, and that is anybody's. */
function isTheirs({ programme, itemId }: Player, { book, draft }: DoneSources): boolean {
  if (programme !== null) return true;
  if (itemId === null) return draft;
  return isLibraryId(itemId) || book?.mine.some((item) => item.id === itemId) === true;
}

/** A workout done here, to offer again; null when it may not cross. */
export function doneThing(player: Player, sources: DoneSources): Thing | null {
  if (!isTheirs(player, sources)) return null;
  const { book, draft } = sources;
  const bookBy = (id: string) => book?.mine.find((item) => item.id === id)?.by ?? null;
  // theirs whether or not it was done in a room, so the room is not asked
  const writer = writerOf(player, { room: undefined, draft, bookBy });
  const { itemId, type, workout } = player;
  // done again it is that workout and no longer the programme's session: that one has been counted
  return { itemId, type, writer, programme: null, workout };
}

/** The watch did a draft it had been given as one: nothing else says so once the workout is over. */
export function isDraftHeld(shelf: ShelfEntry, player: Player): boolean {
  const words = JSON.stringify(player.workout);
  return shelf.rows.some((row) => {
    const { itemId, writer, workout } = JSON.parse(row.text) as Thing;
    return itemId === null && writer === 'trainer' && JSON.stringify(workout) === words;
  });
}

type Wanted = Readonly<{ as: Place; text: string }>;

function wanted(
  next: Thing | null,
  last: string | null,
  book: readonly Thing[],
): readonly Wanted[] {
  const session = next === null ? null : textOf(next);
  const first: readonly Wanted[] =
    session !== null
      ? [{ as: 'next', text: session }]
      : last !== null
        ? [{ as: 'last', text: last }]
        : [];
  const rest = book.flatMap((thing): readonly Wanted[] => {
    const text = textOf(thing);
    return text === null ? [] : [{ as: 'book', text }];
  });
  const all = [...first, ...rest];
  return all
    .filter((row, at) => all.findIndex((each) => each.text === row.text) === at)
    .slice(0, WORKOUTS_MOST);
}

/** The shelf as it is to be: a workout already on it keeps its id and when it was sent. */
export function shelved(
  before: ShelfEntry,
  things: Readonly<{ next: Thing | null; book: readonly Thing[] }>,
  uuid: () => string,
): ShelfEntry {
  const rows = wanted(things.next, before.last, things.book).map(({ as, text }): Row => {
    const known = before.rows.find((row) => row.text === text);
    return known === undefined ? { id: uuid(), as, text, sentAt: null } : { ...known, as };
  });
  return { ...before, rows };
}

/** The rows as the note names them. */
export const shelfRows = (rows: readonly Row[]) => rows.map(({ id, as }) => ({ id, as }));

/**
 * The workouts to send: each one never sent; and each one sent that the watch does not have by a word
 * of its own since, unless it is on its way or went a moment ago.
 */
export function toSend(
  rows: readonly Row[],
  held: HeldWorkouts | null,
  going: readonly string[],
  now: number,
): readonly Row[] {
  return rows.filter((row) => {
    if (held?.ids.includes(row.id) === true || going.includes(row.id)) return false;
    if (row.sentAt === null) return true;
    return held !== null && held.at > row.sentAt && now - row.sentAt >= SENT_AGAIN_MS;
  });
}

export const withSent = (shelf: ShelfEntry, id: string, sentAt: number | null): ShelfEntry => ({
  ...shelf,
  rows: shelf.rows.map((row) => (row.id === id ? { ...row, sentAt } : row)),
});
