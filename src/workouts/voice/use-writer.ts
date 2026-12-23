// The writer of the workout under way (writer.ts), from what the phone holds: the room that began
// it, and the book as it was last read. Nothing is asked of the server for it.

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../../api/query-keys';
import { findItem } from '../../book/item';
import type { Book, By } from '../../book/schemas';
import type { PlayerRoom } from '../../together/use-player-room';
import { useRoomLink } from '../../together/use-link';
import type { Player } from '../player';
import { writerOf, type Writer } from './writer';

export function useWriter(player: Player | null, room: PlayerRoom | null): Writer {
  const link = useRoomLink();
  const queryClient = useQueryClient();
  if (player === null) return null;
  const began = link !== null && link.startedAt === player.startedAt;
  const roomBy = began ? (room?.room.writer ?? null) : undefined;
  const bookBy = (itemId: string): By => {
    const books = queryClient.getQueriesData<Book>({ queryKey: queryKeys.book() });
    const found = books.map(([, book]) => findItem(itemId, book)).find((each) => each !== null);
    return found?.item.by ?? null;
  };
  return writerOf(player, roomBy, bookBy);
}
