// Who wrote the workout under way, so the voice can say once that an AI did (app standard 9.4). The
// player keeps no writer, so it is read from what it does keep: a programme's session is Trainer's;
// a library workout's id begins with who wrote it; a room says its workout's writer; a workout with
// no id is a draft just asked of Trainer; anything else is the book's item, as the book says. The
// app's own, and one nobody is named for, have no writer. Pure.

import { isLibraryId } from '../../book/library/id';
import type { By } from '../../book/schemas';
import type { Player } from '../player';

export type Writer = 'trainer' | 'chef' | null;

const coachOf = (by: By | string): Writer => (by === 'trainer' || by === 'chef' ? by : null);

/**
 * `room`: the writer of the room this player was begun by (null for nobody named, or not read yet);
 * undefined when it was begun by no room. `bookBy`: a book item's writer, as this phone holds it.
 */
export function writerOf(
  player: Player,
  room: By | undefined,
  bookBy: (itemId: string) => By,
): Writer {
  if (player.programme !== null) return 'trainer';
  const { itemId } = player;
  if (itemId !== null && isLibraryId(itemId)) return coachOf(itemId.split('-')[0] ?? '');
  if (room !== undefined) return coachOf(room);
  return itemId === null ? 'trainer' : coachOf(bookBy(itemId));
}
