// What this phone holds that says whose words a workout is (writer.ts): the rooms and the books as they
// were last read, in the query cache. Nothing is asked of the server for it.

import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '../../api/query-keys';
import { findItem } from '../../book/item';
import type { Book, By } from '../../book/schemas';
import type { readRoom } from '../../together/api';
import type { RoomLink } from '../../together/link';
import type { Player } from '../player';

type Cache = Pick<QueryClient, 'getQueryData' | 'getQueriesData'>;
type RoomNow = Awaited<ReturnType<typeof readRoom>>;

/** The writer the player's room names, null until it is read; undefined when no room began it. */
export function heldRoomBy(cache: Cache, link: RoomLink | null, player: Player): By | undefined {
  if (link === null || link.startedAt !== player.startedAt) return undefined;
  const room = cache.getQueryData<RoomNow>(queryKeys.together(link.groupId))?.together;
  // another room of that group since is not the one this workout was begun by
  return room?.id === link.roomId ? room.writer : null;
}

/** The writer of an item in any of the books the phone has read. */
export function heldBookBy(cache: Cache, itemId: string): By {
  const books = cache.getQueriesData<Book>({ queryKey: queryKeys.book() });
  const found = books.map(([, book]) => findItem(itemId, book)).find((each) => each !== null);
  return found?.item.by ?? null;
}
