// The big nights wired to the app (nights.ts, change.ts): the one entry in the encrypted store, for
// the person signed in, shared by every screen that reads it, and the changes. After a telling or a
// taking back, Today and the chats are read again, so the line and the day's card follow. What was
// told is read from the server where nights are shown or marked (told.ts). Nothing is written once
// the session the work started in is over (store.ts). Tests never import this file (it opens the
// native store).

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';

import { KEY_FAMILIES } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { useAuthSession } from '../auth/AuthRoot';
import { useGroupClient } from '../group/use-on-screen';
import { logger } from '../lib/logger';
import { memoryStore } from '../lib/memory-store';
import { keptEntry, useKept } from '../lib/use-kept';
import { liveInSession } from '../session/generation';
import type { Today } from '../today/schemas';
import { useWeekOffered } from '../week-plan/use-week-plan';
import { keepToMyself, takeBack, tellGroup, type MarkedNight, type NightPorts } from './change';
import {
  afterToday,
  BIG_NIGHTS_STORAGE_KEY,
  nightsOf,
  NightsSchema,
  withoutGroup,
  withoutNight,
  type BigNight,
} from './nights';
import { openNights, type NightStore } from './store';
import { followTold } from './told';

const entry = keptEntry(BIG_NIGHTS_STORAGE_KEY, NightsSchema, null);

/** The nights told to a group the person is no longer in, off the phone (src/leaving). */
export function forgetGroupNights(groupId: string): void {
  const kept = entry.get();
  if (kept !== null) entry.set({ ...kept, nights: withoutGroup(kept.nights, groupId) });
}

export function useNights(): readonly BigNight[] {
  const owner = useAuthSession().ownerId;
  const kept = useKept(entry);
  return useMemo(() => nightsOf(kept, owner), [kept, owner]);
}

/** Opens the signed-in person's nights for one piece of work, in the session it starts in. */
function useOpenNights(): () => NightStore {
  const { ownerId, currentSession } = useAuthSession();
  return useCallback(
    () => openNights(entry, ownerId, liveInSession(currentSession)),
    [ownerId, currentSession],
  );
}

export type NightChanges = Readonly<{
  justMe: (night: MarkedNight) => Promise<void>;
  tell: (night: MarkedNight) => Promise<void>;
  takeBack: (date: string) => Promise<void>;
}>;

/** The changes; `groupId` is the group "Tell" names, the one on screen when left out. */
export function useNightChanges(today: string, named?: string): NightChanges {
  const { client, groupId } = useGroupClient(named);
  const open = useOpenNights();
  const queryClient = useQueryClient();
  return useMemo(() => {
    const readAgain = () => {
      for (const { pattern } of [KEY_FAMILIES.today, KEY_FAMILIES.chat])
        void queryClient.invalidateQueries({ queryKey: pattern });
    };
    const start = () => {
      const store = open();
      const ports: NightPorts = { ...store, client, today, now: Date.now };
      const after = (sent: boolean) => (sent && store.live() ? readAgain() : undefined);
      return { ports, after };
    };
    return {
      justMe: (night) => {
        const { ports, after } = start();
        return keepToMyself(ports, night).then(after);
      },
      tell: (night) => {
        const { ports, after } = start();
        return tellGroup(ports, night, groupId).finally(() => after(true));
      },
      takeBack: (date) => {
        const { ports, after } = start();
        return takeBack(ports, date).then(after);
      },
    };
  }, [client, groupId, open, today, queryClient]);
}

/** The session whose told nights have been read, for every screen: in memory, never kept. */
const settledIn = memoryStore<string | null>(null);

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

/** Whether the told nights have been read once in this session. */
export function useToldSettled(): boolean {
  const { sessionId } = useAuthSession();
  const settled = useSyncExternalStore(settledIn.subscribe, settledIn.get, settledIn.get);
  return sessionId !== null && settled === sessionId;
}

/**
 * Reads which nights were told, as the screen opens, and brings the phone's to them (told.ts).
 * Answers whether that has been done once in this session: until then "only you" is not known.
 */
export function useFollowTold(today: string): boolean {
  const { sessionId } = useAuthSession();
  const client = useApiClient();
  const offered = useWeekOffered();
  const open = useOpenNights();
  useEffect(() => {
    if (!offered || sessionId === null) return;
    followTold({ client, store: open(), today, now: Date.now })
      .then((settled) => (settled ? settledIn.update(() => sessionId) : undefined))
      .catch((error: unknown) =>
        logger.warn('[week] could not read what was told', classOf(error)),
      );
  }, [client, offered, open, sessionId, today]);
  return useToldSettled();
}

/** The night answered about: it goes from the phone, and nobody is told anything. */
export function useForgetNight(): (date: string) => void {
  const open = useOpenNights();
  return useCallback(
    (date) => {
      const store = open();
      store.write(withoutNight(store.read(), date));
    },
    [open],
  );
}

/** Keeps today's told night to what the server says of it, each time Today answers. */
export function useNightsFollowToday(today: Today, readAt: number): void {
  const open = useOpenNights();
  useEffect(() => {
    const store = open();
    const nights = store.read();
    const next = afterToday(nights, today, readAt);
    if (next !== nights) store.write(next);
  }, [open, today, readAt]);
}
