// What the app tells the link and what its screens read from it (link.ts). The link is told who is
// here, the note's figures, the workouts to keep ready, the player as it changes and how the pint
// button is pressed, all from what the app already holds: the note asks the server for nothing
// (skipToken), as the widgets' does. The figures and the workouts are made only while a watch is
// paired with Fourteen on it. WatchLink.tsx mounts all of it in the signed-in gate.

import { skipToken, useQuery } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { useAuthSession } from '../auth/AuthRoot';
import type { Boards } from '../boards/schemas';
import { useBookLibrary } from '../book/library/use-book-library';
import { useBook } from '../book/use-book';
import { sessionTurns } from '../coaches/use-thread';
import { appEraseStore } from '../erase/erase-store';
import { groupsOf, takesGroup } from '../group/on-screen';
import { scopedClient } from '../group/scoped-client';
import { NO_GROUP_KEY, useMyGroups } from '../group/use-on-screen';
import { isReading } from '../health/memory';
import { useHealthMemory } from '../health/use-health';
import { isForeground } from '../lib/foreground';
import type { Me } from '../onboarding/me';
import { pressPint } from '../pint/api';
import { useNextSession } from '../programmes/use-next-session';
import { liveNow } from '../session/generation';
import { useTheme } from '../styles/theme';
import type { Today } from '../today/schemas';
import type { Player } from '../workouts/player';
import { usePlayer } from '../workouts/use-player';
import { appWatchLink, whenDeleting } from './app-link';
import type { WatchView } from './link';
import { answeredOf, figuresOf } from './note';
import type { RoomInput } from './room';
import { bookThings, nextThing } from './shelf';
import { useWatchVoice } from './voice';

/** What the cache holds under a key, read without ever fetching it. */
function useCached<T>(queryKey: readonly unknown[]) {
  return useQuery<T>({ queryKey, queryFn: skipToken });
}

/** The watch as the screens may know it: near or not, and the workout it has. */
export function useWatch(): WatchView {
  const { view } = appWatchLink();
  return useSyncExternalStore(view.subscribe, view.get, view.get);
}

/** Nobody is signed in on this phone: the watch is cleared (AppGate, beside its own forgetting). */
export function useWatchSignedOut(signedOut: boolean): void {
  useEffect(() => {
    if (signedOut) appWatchLink().signedOut();
  }, [signedOut]);
}

/** Who is here, from the person as the app last read them: in a group, or in none any more. */
export function useWatchPerson(sessionId: string): void {
  const { ownerId } = useAuthSession();
  const me = useCached<Me>(queryKeys.me()).data;
  const inGroup = me === undefined ? null : groupsOf(me).length > 0;
  useEffect(() => {
    whenDeleting(() => appEraseStore.get(sessionId).kind !== 'idle');
  }, [sessionId]);
  useEffect(() => {
    if (inGroup === null || ownerId === null) return;
    if (inGroup) void appWatchLink().person(ownerId);
    else appWatchLink().noGroup();
  }, [inGroup, ownerId]);
}

/** The iPhone's own player each time it is another, and the app coming to the front. */
export function useWatchPlayer(): void {
  const player = usePlayer();
  useEffect(() => appWatchLink().player(player), [player]);
  useEffect(() => {
    const listening = AppState.addEventListener('change', (state) => {
      if (isForeground(state)) appWatchLink().front();
    });
    return () => listening.remove();
  }, []);
}

/** The pint button pressed for the watch, for the group it named, as this phone's own sheet does. */
export function useWatchPint(): void {
  const client = useApiClient();
  const { ownerId: personId } = useAuthSession();
  const me = useCached<Me>(queryKeys.me()).data;
  useEffect(() => {
    if (me === undefined || personId === null) return undefined;
    const link = appWatchLink();
    link.setPress((id) => {
      if (!groupsOf(me).some((group) => group.id === id)) {
        return Promise.resolve({ kind: 'refused', error: new Error('not in that group') });
      }
      const aimed = scopedClient(client, { id, send: takesGroup(me) });
      const open = () => pressPint(aimed, 'group');
      return sessionTurns().pint({ personId, open, live: liveNow() });
    });
    return () => link.setPress(null);
  }, [client, me, personId]);
}

/** The note, each time the phone holds another Today, other boards, or another group on screen. */
export function useWatchNote(): void {
  const { look } = useTheme();
  const { onScreen } = useMyGroups();
  const key = onScreen?.id ?? NO_GROUP_KEY;
  const { data: today, dataUpdatedAt: readAt } = useCached<Today>(queryKeys.today(key));
  const boards = useCached<Boards>(queryKeys.boards(key)).data;
  const [id, name] = [onScreen?.id, onScreen?.name];
  const voice = useWatchVoice();
  useEffect(() => {
    if (today === undefined || readAt === 0 || id === undefined || name === undefined) return;
    const figures = figuresOf({ today, boards, group: { id, name }, look, readAt, voice });
    appWatchLink().note({ figures, answered: [...answeredOf(today)] });
  }, [today, readAt, boards, id, name, look, voice]);
}

/** The workouts to keep ready: the next session or the last done, and the person's own book. */
export function useWatchShelf(): void {
  const next = useNextSession();
  const book = useBook().data;
  const library = useBookLibrary().data;
  useEffect(() => {
    // before the book has been read, what the watch has stays
    if (book === undefined) return;
    appWatchLink().shelve({
      next: next === null ? null : nextThing(next),
      book: bookThings(book, library),
      sources: { book, library },
    });
  }, [next, book, library]);
}

/** The others in the person's room, for the wrist; null for none. */
export function useWatchRoom(room: RoomInput | null): void {
  useEffect(() => appWatchLink().room(room), [room]);
}

/** Whether Apple Health will bring this finish in by itself, so no check-in by hand is offered. */
export function useSavedByWatch(player: Player): boolean {
  const reading = isReading(useHealthMemory());
  return reading && appWatchLink().savedByWatch(player);
}
