// The group's room as a screen follows it: read (GET /v1/together/current), and again when its
// stream says `changed`; every 5 seconds while there is no stream. With no signal what was read
// stays, marked `stale`. The difference between the two clocks is kept with it (clock.ts).

import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { limitHolds } from '../api/query-client';
import { queryKeys } from '../api/query-keys';
import { useGroupClient } from '../group/use-on-screen';
import { readRoom } from './api';
import { nextOffset } from './clock';
import { readEvery } from './live';
import { readSoFar } from './room-view';
import type { Room } from './schemas';
import { useRoomLive } from './use-room-live';

export type FollowedRoom = Readonly<{
  /** undefined until read; null when the group has none for this person. */
  room: Room | null | undefined;
  error: unknown;
  stale: boolean;
  /** The server's clock less the phone's; null until an answer says. */
  offset: number | null;
  refetch: () => void;
}>;

export function useRoom(groupId: string | null, on: boolean): FollowedRoom {
  const { client, groupId: scoped } = useGroupClient(groupId ?? undefined);
  const up = useRef(false);
  const query = useQuery({
    queryKey: queryKeys.together(scoped),
    queryFn: () => readRoom(client),
    enabled: groupId !== null,
    retry: false,
    staleTime: 0,
    // a limit the server named is not polled through: it is read as seldom as beside a stream
    refetchInterval: (read) => readEvery(on, up.current || limitHolds(read)),
  });
  const kept = groupId === null ? undefined : query.data?.together;
  const room = readSoFar(kept, query.isFetchedAfterMount);
  const { refetch } = query;
  const again = useCallback(() => void refetch(), [refetch]);
  const streamed = on && room !== undefined && room !== null && room.state !== 'over';
  up.current = useRoomLive(streamed ? room.id : null, client, again);
  const offset = useRef<number | null>(null);
  if (room) offset.current = nextOffset(offset.current, room.now, query.dataUpdatedAt);
  return {
    room,
    error: query.error,
    stale: query.isError || query.fetchStatus === 'paused',
    offset: offset.current,
    refetch: again,
  };
}
