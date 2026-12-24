// The coach whose words the workout on screen is (writer.ts), for the voice. The link to the watch knows
// it first (src/watch, `wrote`): the device a workout begins on says it, so one the watch has, or had, is
// known here too, and it stays known once its room has gone. Otherwise, as on a phone no watch can be
// paired with, it is read from what the phone holds. Nothing is asked of the server for it.

import { useQueryClient } from '@tanstack/react-query';

import { appStorage } from '../../storage/mmkv';
import type { PlayerRoom } from '../../together/use-player-room';
import { useRoomLink } from '../../together/use-link';
import { useWatch } from '../../watch/use-watch-link';
import type { Player } from '../player';
import { heldBookBy, heldRoomBy } from './held-writer';
import { coachOf, isDraft, writerOf, type Writer } from './writer';

export function useWriter(player: Player | null, room: PlayerRoom | null): Writer {
  const link = useRoomLink();
  const cache = useQueryClient();
  const { wrote } = useWatch();
  if (player === null) return null;
  const said = wrote?.startedAt === player.startedAt ? wrote.by : null;
  if (said !== null) return coachOf(said);
  // the player's own reading of the room outlasts the cache's
  const roomBy = heldRoomBy(cache, link, player);
  const by = writerOf(player, {
    room: roomBy === null ? (room?.room.writer ?? null) : roomBy,
    draft: isDraft(appStorage(), player),
    bookBy: (itemId) => heldBookBy(cache, itemId),
  });
  return coachOf(by);
}
