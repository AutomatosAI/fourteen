// What the room's page does: join, start everyone, leave. A refusal says why and the room is read
// again; a join refused for want of the wording shows its lines. An answer that arrives after the
// person has left the app's session writes nothing (link.ts keptWhileLive).

import { useMutation } from '@tanstack/react-query';

import { isSharedRefusal } from '../consent/MoreFirst';
import { useGroupClient } from '../group/use-on-screen';
import { useOneAtATime } from '../lib/one-at-a-time';
import { liveNow } from '../session/generation';
import { useToast } from '../ui';
import { joinRoom, leaveRoom, startRoom } from './api';
import { keptWhileLive } from './link';
import { closedToJoin, roomRefusalWords } from './room-view';
import type { Room } from './schemas';
import { useKeepRoom } from './use-keep-room';
import { readLink } from './use-link';

type Ports = Readonly<{
  groupId: string;
  room: Room;
  /** Shows the wording's lines, then runs it. */
  ask: (run: () => void) => void;
  refetch: () => void;
  /** The person is out of the room: the page closes, if it is still the one on screen. */
  left: () => void;
  /** A join found the room closed to them. */
  closed?: (roomId: string) => void;
}>;

/** One call at a time, its refusal said. */
function useSend({ ask, refetch }: Pick<Ports, 'ask' | 'refetch'>) {
  const toast = useToast();
  const once = useOneAtATime();
  const action = useMutation({ mutationFn: (run: () => Promise<unknown>) => run() });
  const send = (
    run: () => Promise<unknown>,
    again: () => void,
    refused: (error: unknown) => void = () => undefined,
  ) =>
    once((settled) =>
      action.mutate(run, {
        onError: (error) => {
          if (isSharedRefusal(error)) return ask(again);
          refused(error);
          toast.show(roomRefusalWords(error));
          refetch();
        },
        onSettled: settled,
      }),
    );
  return { send, busy: action.isPending };
}

export function useRoomActions({ groupId, room, ask, refetch, left, closed }: Ports) {
  const { client, groupId: scoped } = useGroupClient(groupId);
  const keep = useKeepRoom(scoped);
  const { send, busy } = useSend({ ask, refetch });
  const join = (replaces: number | null, roomId = room.id): void =>
    send(
      () =>
        keptWhileLive(
          liveNow(),
          () => joinRoom(client, roomId),
          (joined) => keep.entered(joined, { replaces, mine: null }),
        ),
      () => join(replaces, roomId),
      (error) => closedToJoin(error) && closed?.(roomId),
    );
  const startAll = (): void =>
    send(() => keptWhileLive(liveNow(), () => startRoom(client, room.id), refetch), startAll);
  const leave = (): void =>
    send(
      () =>
        keptWhileLive(
          liveNow(),
          () => leaveRoom(client, room.id),
          () => {
            keep.left(readLink()?.roomId === room.id);
            left();
          },
        ),
      leave,
    );
  return { join, startAll, leave, busy };
}
