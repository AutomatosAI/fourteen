// What the room's page does: join, start everyone, leave. A refusal says why and the room is read
// again; a join refused for want of the wording shows its lines. Join keeps the room on the phone
// (link.ts), with the workout the person agreed to put away for it.

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { isSharedRefusal } from '../consent/MoreFirst';
import { useGroupClient } from '../group/use-on-screen';
import { useOneAtATime } from '../lib/one-at-a-time';
import { useToast } from '../ui';
import { joinRoom, leaveRoom, startRoom } from './api';
import { newLink } from './link';
import { roomRefusalWords } from './room-view';
import type { Room } from './schemas';
import { readLink, writeLink } from './use-link';

type Ports = Readonly<{
  groupId: string;
  room: Room;
  /** Shows the wording's lines, then runs it. */
  ask: (run: () => void) => void;
  refetch: () => void;
  left: () => void;
}>;

export function useRoomActions({ groupId, room, ask, refetch, left }: Ports) {
  const { client, groupId: scoped } = useGroupClient(groupId);
  const queryClient = useQueryClient();
  const toast = useToast();
  const once = useOneAtATime();
  const action = useMutation({ mutationFn: (run: () => Promise<void>) => run() });
  const send = (run: () => Promise<void>, again: () => void) =>
    once((settled) =>
      action.mutate(run, {
        onError: (error) => {
          if (isSharedRefusal(error)) return ask(again);
          toast.show(roomRefusalWords(error));
          refetch();
        },
        onSettled: settled,
      }),
    );
  const join = (replaces: number | null): void =>
    send(
      async () => {
        const joined = await joinRoom(client, room.id);
        const link = { roomId: joined.id, groupId: scoped, replaces, mine: null };
        writeLink(newLink(link, Date.now()));
        queryClient.setQueryData(queryKeys.together(scoped), { together: joined });
      },
      () => join(replaces),
    );
  const startAll = (): void =>
    send(async () => {
      await startRoom(client, room.id);
      refetch();
    }, startAll);
  const leave = (): void =>
    send(async () => {
      await leaveRoom(client, room.id);
      if (readLink()?.roomId === room.id) writeLink(null);
      refetch();
      left();
    }, leave);
  return { join, startAll, leave, busy: action.isPending };
}
