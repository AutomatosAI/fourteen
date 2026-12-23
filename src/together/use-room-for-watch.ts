// The room of the workout under way, for the wrist (docs/watch-link.md, `room`): read while the person's
// workout is the room's, on this phone or on their watch, whatever screen is on. It opens no stream of
// its own: while a screen follows the room (use-room.ts) it goes by that one's reads, and otherwise it
// reads as a screen with no stream does, and again when the workout moves on, because a step done on the
// watch is what wakes a phone in a pocket. The person's own progress is told here too, so a workout the
// watch has counts in the room with no screen open. A room that has gone, or given way to a newer one,
// stays as it was last read, as in the player (use-player-room.ts).

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';

import { limitHolds, limitLeftMs } from '../api/query-client';
import { queryKeys } from '../api/query-keys';
import { useGroupClient } from '../group/use-on-screen';
import { roomInputOf, type RoomInput } from '../watch/room';
import { useOnWatch } from '../watch/shown-player';
import type { Player } from '../workouts/player';
import { usePlayer } from '../workouts/use-player';
import { readRoom } from './api';
import type { RoomLink } from './link';
import { READ_WITHOUT_STREAM_MS, readEvery } from './live';
import { roomsPlayer } from './progress';
import { lastRead, roomRefusalCode } from './room-view';
import type { Room } from './schemas';
import { isStreamed } from './streams';
import { useRoomLink } from './use-link';
import { useRoomProgress } from './use-room-progress';

/** The room's workout while it is under way, on whichever device has it. */
function useRoomsWorkout(link: RoomLink | null): Player | null {
  const player = roomsPlayer(link, usePlayer(), useOnWatch());
  const isRooms = link !== null && player?.startedAt === link.startedAt;
  return isRooms && player?.finishedAt === null ? player : null;
}

/** The room as last read; asked for again as soon as `place` changes, unless it was a moment ago. */
function useRoomRead(link: RoomLink | null, place: string | null) {
  const isIn = link !== null && place !== null;
  const { client, groupId } = useGroupClient(isIn ? link.groupId : undefined);
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.together(groupId),
    queryFn: () => readRoom(client),
    enabled: isIn,
    retry: false,
    staleTime: READ_WITHOUT_STREAM_MS,
    refetchInterval: (read) => readEvery(isIn, isIn && isStreamed(link.roomId), limitLeftMs(read)),
  });
  const { refetch } = query;
  useEffect(() => {
    const state = isIn ? queryClient.getQueryState(queryKeys.together(groupId)) : undefined;
    if (place === null || state === undefined || limitHolds({ state })) return;
    if (Date.now() - state.dataUpdatedAt >= READ_WITHOUT_STREAM_MS) void refetch();
  }, [isIn, place, queryClient, groupId, refetch]);
  return query;
}

export function useRoomForWatch(): RoomInput | null {
  useRoomProgress();
  const link = useRoomLink();
  const player = useRoomsWorkout(link);
  const place =
    player === null ? null : `${player.startedAt} ${player.index} ${player.pausedAt ?? ''}`;
  const { data, error, isError, fetchStatus } = useRoomRead(link, place);
  const last = useRef<Room | null>(null);
  // out of that group now: nothing of its room is shown, not even as it was last read
  const isShown = link !== null && player !== null && roomRefusalCode(error) !== 'no_group';
  last.current = isShown ? lastRead(last.current, data?.together, link.roomId) : null;
  const people = last.current?.people;
  const isLive = !isError && fetchStatus !== 'paused';
  return useMemo(
    () => (people === undefined ? null : roomInputOf({ people }, isLive)),
    [people, isLive],
  );
}
