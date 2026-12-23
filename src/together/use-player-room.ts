// The room of the workout under way, for the player and its finish: null for a workout done alone.
// The room is told how far the person is (use-room-progress.ts), and followed while the player is on
// screen. A room that has gone, or given way to a newer one, stays as it was last read.

import { useRef } from 'react';

import type { Player } from '../workouts/player';
import { progressOf } from './progress';
import { lastRead, marksOf, roomRefusalCode, type Mark } from './room-view';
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
  /** When it was last read, by the phone's clock. */
  readAt: number;
}>;

export function usePlayerRoom(player: Player | null): PlayerRoom | null {
  useRoomProgress();
  const link = useRoomLink();
  const mine = link !== null && player !== null && link.startedAt === player.startedAt;
  const on = useOnView();
  const { room, stale, error, readAt } = useRoom(mine ? link.groupId : null, on);
  const last = useRef<Room | null>(null);
  // out of that group now: nothing of its room is shown, not even as it was last read
  if (!mine || player === null || roomRefusalCode(error) === 'no_group') return null;
  const shown = lastRead(last.current, room, link.roomId);
  last.current = shown;
  if (shown === null) return null;
  const marks = marksOf(shown, progressOf(player), stale);
  return { room: shown, marks, stale, groupId: link.groupId, readAt };
}
