// Which workout a room would be opened with, from what Start would hand the player: a session of
// the person's programme, one of the library's or one of the book's. A draft not saved has none:
// the server reads the workout itself. Pure.

import { isLibraryId } from '../book/library/id';
import type { StartInput } from '../workouts/player';
import type { WorkoutSource } from './schemas';

export function sourceOf(input: Omit<StartInput, 'now'>): WorkoutSource | null {
  const { itemId, programme } = input;
  if (programme !== undefined) {
    return { type: 'programme', id: programme.id, session: programme.session };
  }
  if (itemId === null) return null;
  return { type: isLibraryId(itemId) ? 'library' : 'book', id: itemId };
}
