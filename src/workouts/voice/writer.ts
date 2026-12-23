// Whose words a workout under way is: the one way to tell, for the voice, which says once that an AI
// wrote it (app standard 9.4), and for the watch, which is told it beside the player
// (docs/watch-link.md, `state`). The player keeps no writer, so it is read from what it does keep: a
// programme's session is Trainer's; a library workout's id begins with who wrote it; a room says its
// workout's writer; one with no id is a draft of Trainer's only when it was noted as one as it began;
// anything else is the book's item, as the book says. Where that is noted is here too: a room may be
// left before its workout ends, and then nothing else tells its workout from a draft. Pure over the
// store's port.

import { z } from 'zod';

import { isLibraryId } from '../../book/library/id';
import { BySchema, type By } from '../../book/schemas';
import { readKept, writeKept, type KeptStore } from '../../lib/kept';
import type { Player } from '../player';

/** The coach the voice names; null for the app's own, a person's, and one nobody is named for. */
export type Writer = 'trainer' | 'chef' | null;

export const coachOf = (by: By): Writer => (by === 'trainer' || by === 'chef' ? by : null);

export type WrittenIn = Readonly<{
  /** The writer of the room this player was begun by, null when it names nobody or is not read yet;
   * undefined when it was begun by no room. */
  room: By | undefined;
  /** It was noted as a draft as it began (`isDraft`). */
  draft: boolean;
  /** A book item's writer, as this phone holds it. */
  bookBy: (itemId: string) => By;
}>;

const libraryBy = (id: string): By => BySchema.catch(null).parse(id.split('-')[0]);

/** Null for nobody named, and for one that cannot be told: it is never a guess. */
export function writerOf(player: Player, { room, draft, bookBy }: WrittenIn): By {
  if (player.programme !== null) return 'trainer';
  const { itemId } = player;
  if (itemId !== null && isLibraryId(itemId)) return libraryBy(itemId);
  if (room !== undefined) return room;
  if (itemId === null) return draft ? 'trainer' : null;
  return bookBy(itemId);
}

export const BEGUN_STORAGE_KEY = 'fourteen.workout-begun';
/** The last workout begun here, by when it began, and whether it was a draft. */
const BegunSchema = z
  .object({ startedAt: z.number().int().nonnegative(), draft: z.boolean() })
  .nullable();

const readBegun = (store: KeptStore) => readKept(store, BEGUN_STORAGE_KEY, BegunSchema, null);

/** Whether it was a draft of Trainer's, never saved, when it began here. */
export function isDraft(store: KeptStore, player: Player): boolean {
  const begun = readBegun(store);
  return begun !== null && begun.draft && begun.startedAt === player.startedAt;
}

/**
 * Notes a workout as it begins here. The first look decides, and only a look at one nobody has done
 * anything in: later the room it was begun by may have been left, and it would pass for a draft.
 */
export function noteBegun(store: KeptStore, player: Player, isRooms: boolean): void {
  const { startedAt, touchedAt, itemId, programme } = player;
  if (touchedAt !== startedAt || readBegun(store)?.startedAt === startedAt) return;
  const draft = itemId === null && programme === null && !isRooms;
  writeKept(store, BEGUN_STORAGE_KEY, { startedAt, draft });
}
