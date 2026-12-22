// The room of the workout under way, for the player and its finish: null for a workout done alone.
// The room is told how far the person is (use-room-progress.ts), and followed while the player is on
// screen. A room that has gone, or given way to a newer one, stays as it was last read.

import { useRef, type MutableRefObject } from 'react';

import type { Player } from '../workouts/player';
import { progressOf } from './progress';
import { marksOf, type Mark } from './room-view';
import type { Room } from './schemas';
import { useRoomLink } from './use-link';
import { useOnView } from './use-on-view';
import { useRoom } from './use-room';
import { useRoomProgress } from './use-room-progress';

export type PlayerRoom = Readonly<{
  room: Room;
  marks: readonly Mark[];
  stale: boolean;
  groupId: string;
}>;

/** The room as this read has it, else as it was last read. */
function lastOf(
  last: MutableRefObject<Room | null>,
  room: Room | null | undefined,
  roomId: string,
): Room | null {
  if (room && room.id === roomId) last.current = room;
  return last.current?.id === roomId ? last.current : null;
}

export function usePlayerRoom(player: Player | null): PlayerRoom | null {
  useRoomProgress();
  const link = useRoomLink();
  const mine = link !== null && player !== null && link.startedAt === player.startedAt;
  const on = useOnView();
  const { room, stale } = useRoom(mine ? link.groupId : null, on);
  const last = useRef<Room | null>(null);
  if (!mine || player === null) return null;
  const shown = lastOf(last, room, link.roomId);
  if (shown === null) return null;
  const marks = marksOf(shown, progressOf(player), stale);
  return { room: shown, marks, stale, groupId: link.groupId };
}
