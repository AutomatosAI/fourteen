// The room told how far the person is (progress.ts, sender.ts), from the player and the link. One
// sender for a room, kept for the launch, so a send still waiting goes even when the screen that
// asked has gone. Mounted where the player can change or be put away: the player, Today's card,
// the room, and beside the link to the person's watch, which may have the workout (src/watch).

import { useEffect } from 'react';

import type { ApiClient } from '../api/client';
import { useApiClient } from '../app-state/session';
import { liveNow } from '../session/generation';
import { useOnWatch } from '../watch/shown-player';
import { usePlayer } from '../workouts/use-player';
import { sendProgress } from './api';
import { isEnd, roomsPlayer, toTell } from './progress';
import { createProgressSender, type ProgressSender } from './sender';
import { changeLink, readLink, useRoomLink } from './use-link';

/** One for each time the person came into a room: someone who left may join it again. */
const senders = new Map<string, ProgressSender>();

function senderFor(roomId: string, joinedAt: number, client: ApiClient): ProgressSender {
  const key = `${roomId} ${joinedAt}`;
  const kept = senders.get(key);
  if (kept !== undefined) return kept;
  const live = liveNow();
  // the session left, the room left, or another since: nothing of this one is sent
  const stillOurs = () => {
    const link = live() ? readLink() : null;
    return link?.roomId === roomId && link.joinedAt === joinedAt;
  };
  const sender = createProgressSender({
    send: (progress) =>
      stillOurs() ? sendProgress(client, roomId, progress) : new Promise<void>(() => undefined),
    now: () => Date.now(),
    wait: (ms, run) => void setTimeout(() => (stillOurs() ? run() : senders.delete(key)), ms),
    delivered: (progress) => {
      if (isEnd(progress)) changeLink(roomId, { closed: true });
    },
    gone: () => changeLink(roomId, { closed: true }),
  });
  senders.set(key, sender);
  return sender;
}

export function useRoomProgress(): void {
  const client = useApiClient();
  const link = useRoomLink();
  const player = roomsPlayer(link, usePlayer(), useOnWatch());
  const progress = toTell(link, player);
  const roomId = link?.roomId ?? null;
  const joinedAt = link?.joinedAt ?? 0;
  const state = progress?.state ?? null;
  const step = progress?.step ?? null;
  useEffect(() => {
    if (roomId === null || state === null || step === null) return;
    changeLink(roomId, { last: { state, step } });
    senderFor(roomId, joinedAt, client).offer({ state, step });
  }, [client, roomId, joinedAt, state, step]);
}
