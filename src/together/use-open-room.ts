// Train together's call: the room opened and kept, then its page. With the person in a room already,
// the page of the group that room is in. An answer that arrives after the person has left the app's
// session writes nothing (link.ts keptWhileLive).

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';

import { isSharedRefusal } from '../consent/MoreFirst';
import { useGroupClient } from '../group/use-on-screen';
import { useOneAtATime } from '../lib/one-at-a-time';
import { liveNow } from '../session/generation';
import { useToast } from '../ui';
import type { StartInput } from '../workouts/player';
import { openRoom } from './api';
import { keptWhileLive } from './link';
import { roomPath } from './path';
import { roomRefusalCode, roomRefusalWords } from './room-view';
import type { WorkoutSource } from './schemas';
import { useKeepRoom } from './use-keep-room';
import { readLink } from './use-link';

export type StartingInput = () => Omit<StartInput, 'now'>;

export function useOpenRoom(
  groupId: string | null,
  input: StartingInput,
  ask: (run: () => void) => void,
) {
  const { client, groupId: scoped } = useGroupClient(groupId ?? undefined);
  const keep = useKeepRoom(scoped);
  const router = useRouter();
  const toast = useToast();
  const once = useOneAtATime();
  const open = useMutation({
    mutationFn: ({ source, replaces }: Opening) =>
      keptWhileLive(
        liveNow(),
        () => openRoom(client, source),
        (room) => {
          const { itemId, type, programme = null } = input();
          keep.entered(room, { replaces, mine: { itemId, type, programme } });
        },
      ),
  });
  const run = (source: WorkoutSource, replaces: number | null) =>
    once((settled) =>
      open.mutate(
        { source, replaces },
        {
          onSuccess: (kept) => (kept ? router.push(roomPath(scoped)) : undefined),
          onError: (error) => {
            if (isSharedRefusal(error)) return ask(() => run(source, replaces));
            toast.show(roomRefusalWords(error));
            // the room they are in is on that page, in its own group
            if (roomRefusalCode(error) === 'already_open') {
              router.push(roomPath(readLink()?.groupId ?? scoped));
            }
          },
          onSettled: settled,
        },
      ),
    );
  return { run, busy: open.isPending };
}

type Opening = Readonly<{ source: WorkoutSource; replaces: number | null }>;
