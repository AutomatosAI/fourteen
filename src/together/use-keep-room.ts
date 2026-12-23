// What a change to the person's place in a room leaves on the phone: the room kept (link.ts), the
// read of it the screens share, and Today read again, so its card says what is so now.

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { queryKeys } from '../api/query-keys';
import { newLink, type RoomLink } from './link';
import type { Room } from './schemas';
import { writeLink } from './use-link';

export function useKeepRoom(groupId: string) {
  const queryClient = useQueryClient();
  const today = useCallback(
    () => void queryClient.invalidateQueries({ queryKey: queryKeys.today(groupId) }),
    [queryClient, groupId],
  );
  return useMemo(
    () => ({
      /** The person is in it: opened or joined. */
      entered: (room: Room, how: Pick<RoomLink, 'replaces' | 'mine'>) => {
        writeLink(newLink({ roomId: room.id, groupId, ...how }, Date.now()));
        queryClient.setQueryData(queryKeys.together(groupId), { together: room });
        today();
      },
      /** The person left it: what was read of it, with them in it, is dropped. */
      left: (forget: boolean) => {
        if (forget) writeLink(null);
        queryClient.setQueryData(queryKeys.together(groupId), { together: null });
        today();
      },
    }),
    [queryClient, groupId, today],
  );
}
