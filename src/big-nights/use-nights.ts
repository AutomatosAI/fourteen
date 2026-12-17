// The big nights wired to the app (nights.ts, change.ts): the one entry in the encrypted store, for
// the person signed in, shared by every screen that reads it, and the changes. After a telling or a
// taking back, Today and the chats are read again, so the line and the day's card follow. Tests
// never import this file (it opens the native store).

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';

import { KEY_FAMILIES } from '../api/query-keys';
import { useAuthSession } from '../auth/AuthRoot';
import { useGroupClient } from '../group/use-on-screen';
import { keptEntry, useKept } from '../lib/use-kept';
import type { Today } from '../today/schemas';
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

const entry = keptEntry(BIG_NIGHTS_STORAGE_KEY, NightsSchema, null);

/** The nights told to a group the person is no longer in, off the phone (src/leaving). */
export function forgetGroupNights(groupId: string): void {
  const kept = entry.get();
  if (kept !== null) entry.set({ ...kept, nights: [...withoutGroup(kept.nights, groupId)] });
}

export function useNights(): readonly BigNight[] {
  const owner = useAuthSession().ownerId;
  const kept = useKept(entry);
  return useMemo(() => nightsOf(kept, owner), [kept, owner]);
}

/** Reads and writes the signed-in person's nights; a write with nobody signed in does nothing. */
function useNightStore() {
  const owner = useAuthSession().ownerId;
  return useMemo(
    () => ({
      read: () => nightsOf(entry.get(), owner),
      write: (nights: readonly BigNight[]) => {
        if (owner !== null) entry.set({ owner, nights: [...nights] });
      },
    }),
    [owner],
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
  const store = useNightStore();
  const queryClient = useQueryClient();
  return useMemo(() => {
    const ports: NightPorts = { client, ...store, today, now: Date.now };
    const readAgain = () => {
      for (const { pattern } of [KEY_FAMILIES.today, KEY_FAMILIES.chat])
        void queryClient.invalidateQueries({ queryKey: pattern });
    };
    const readAfter = (sent: boolean) => (sent ? readAgain() : undefined);
    return {
      justMe: (night) => keepToMyself(ports, night).then(readAfter),
      tell: (night) => tellGroup(ports, night, groupId).finally(readAgain),
      takeBack: (date) => takeBack(ports, date).then(readAfter),
    };
  }, [client, groupId, store, today, queryClient]);
}

/** The night answered about: it goes from the phone, and nobody is told anything. */
export function useForgetNight(): (date: string) => void {
  const store = useNightStore();
  return useCallback((date) => store.write(withoutNight(store.read(), date)), [store]);
}

/** Keeps today's told night to what the server says of it, each time Today answers. */
export function useNightsFollowToday(today: Today, readAt: number): void {
  const store = useNightStore();
  useEffect(() => {
    const nights = store.read();
    const next = afterToday(nights, today, readAt);
    if (next !== nights) store.write(next);
  }, [store, today, readAt]);
}
