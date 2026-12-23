// A room starting this phone's player at its start (room-view.ts beginOf), from the room's page. The
// player learns nothing of rooms: it is started as any other, at the start when the phone was there
// for it, and from the first move now when it came after. Once, then the player is opened.

import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import type { Workout } from '../book/content';
import { routes } from '../navigation/routes';
import type { StartInput } from '../workouts/player';
import { useOnWatch, useShownPlayer } from '../watch/shown-player';
import { startWorkout, useClock } from '../workouts/use-player';
import type { RoomLink } from './link';
import { roomsPlayer } from './progress';
import { beginOf, type Begin } from './room-view';
import type { Room } from './schemas';
import { changeLink, readLink, useRoomLink } from './use-link';

/** What a finish offers first when neither the room nor the person's own Start says, as the book. */
const USUAL_CHECK_IN = 'strength';
/** How often the countdown is looked at. */
const COUNT_MS = 100;

/** What the player starts with: the room's workout, and what the person opened it with. */
function inputOf(room: Room, mine: RoomLink['mine'], workout: Workout): Omit<StartInput, 'now'> {
  const { itemId = null, type, programme } = mine ?? {};
  return {
    itemId,
    type: room.checkIn ?? type ?? USUAL_CHECK_IN,
    workout,
    programme: programme ?? undefined,
  };
}

function start(room: Room, at: number): boolean {
  const link = readLink();
  if (link === null || link.roomId !== room.id || link.startedAt !== null) return false;
  if (room.content === null) return false;
  startWorkout(inputOf(room, link.mine, room.content), at);
  changeLink(room.id, { startedAt: at });
  return true;
}

export function useBegin(room: Room | null, offset: number | null, on: boolean): Begin {
  const router = useRouter();
  const link = useRoomLink();
  // one going on the watch is asked about too; the room's own may be on either
  const player = roomsPlayer(link, useShownPlayer(), useOnWatch());
  useClock(on && room?.state === 'going' && link?.startedAt === null, COUNT_MS);
  const begin: Begin =
    room === null || offset === null
      ? { kind: 'none' }
      : beginOf({ room, link, player, offset, now: Date.now() });
  const at = begin.kind === 'begin' ? begin.at : null;
  useEffect(() => {
    if (on && room !== null && at !== null && start(room, at)) router.push(routes.workoutPlayer);
  }, [on, room, at, router]);
  return begin;
}
