// The private threads wired to the app: one set of turns in flight for the session (turns.ts, over
// the encrypted store), made again after a leave so nothing this launch showed reaches the next
// person, and each screen's view of one coach: the thread as kept, what this launch shows and does
// not keep, and the reply streaming now. A picture to Chef (US-209) is uploaded by the turn, after
// the screen (turns.ts), and its id named on the turn. While the person lets coaches see their week
// (US-305), the week goes with a turn to the coaches who take it, read at the time of sending and
// never holding the message up (src/coach-week weekForTurn); a refusal for want of the health
// wording turns the switch off (weekRefused).

import { useCallback, useMemo, useSyncExternalStore } from 'react';

import { useApiClient } from '../app-state/session';
import { useAuthSession } from '../auth/AuthRoot';
import { currentGeneration, liveNow } from '../session/generation';
import { appStorage } from '../storage/mmkv';
import { uploadPhoto } from '../photos/api';
import { photoOf, uploadedDraft, type PhotoDraft } from '../photos/draft';
import type { PhotoRef } from '../photos/schemas';
import type { ApiClient } from '../api/client';
import { weekForTurn, weekRefused } from '../coach-week/use-coach-week';
import { sendTurn } from './api';
import type { Coach } from './coaches';
import { readThread, type ThreadEntry } from './thread';
import { createTurns, type CoachTurn, type SendResult, type Turns } from './turns';

let made: Readonly<{ generation: number; turns: Turns }> | null = null;

/** This session's turns; a leave (a new generation) starts a fresh set. */
export function sessionTurns(): Turns {
  const generation = currentGeneration();
  if (made === null || made.generation !== generation) {
    made = { generation, turns: createTurns({ store: appStorage(), now: () => new Date() }) };
  }
  return made.turns;
}

/** A picture uploaded (once, by its key) as the thread keeps it: its id, words and size. */
async function uploadedRef(client: ApiClient, draft: PhotoDraft): Promise<PhotoRef> {
  const uploaded = await uploadedDraft(draft, (photo, key) => uploadPhoto(client, photo, key));
  const { photoId, alt } = photoOf(uploaded);
  return { id: photoId, alt, width: uploaded.photo.width, height: uploaded.photo.height };
}

/** Opens a private turn, with the week when the person lets this coach see it. */
async function openTurn(client: ApiClient, coach: Coach, text: string, photoId?: string) {
  const week = await weekForTurn(coach);
  try {
    return await sendTurn(client, coach, text, undefined, photoId, week);
  } catch (error) {
    weekRefused(error);
    throw error;
  }
}

export function useCoachTurn(coach: Coach): CoachTurn {
  const turns = sessionTurns();
  const get = useCallback(() => turns.turn(coach), [turns, coach]);
  return useSyncExternalStore(turns.subscribe, get, get);
}

export type CoachThread = Readonly<{
  entries: readonly ThreadEntry[];
  turn: CoachTurn;
  send: (text: string, draft?: PhotoDraft) => Promise<SendResult>;
  ready: boolean;
}>;

export function useCoachThread(coach: Coach): CoachThread {
  const client = useApiClient();
  const personId = useAuthSession().ownerId;
  const turn = useCoachTurn(coach);
  const { version } = turn;
  const entries = useMemo(() => {
    // read again whenever the turns say the kept thread changed (version)
    if (personId === null || version < 0) return [];
    return readThread(appStorage(), personId, coach);
  }, [personId, coach, version]);
  const send = useCallback(
    (text: string, draft?: PhotoDraft): Promise<SendResult> => {
      if (personId === null) return Promise.resolve({ kind: 'busy' });
      return sessionTurns().send({
        coach,
        personId,
        text,
        photo: draft === undefined ? undefined : () => uploadedRef(client, draft),
        open: (photoId) => openTurn(client, coach, text.trim(), photoId),
        live: liveNow(),
      });
    },
    [client, coach, personId],
  );
  return { entries, turn, send, ready: personId !== null };
}
