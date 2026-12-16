// The way-out card wired to the app (PRD-003 US-306): the decision (decide.ts) from Auto's latest
// reply in the kept thread and what the person wrote to it (latest.ts), the presses of the last
// seven days (GET /v1/today), the offer this phone can open (GET /v1/me `offer`, offer.ts), whether
// the person is in a group, whether a safety card shows, and the card's memory on the phone
// (memory.ts). Drawing a card, and closing it, is kept there and nowhere else: nothing about the
// card is sent or logged. A store that will not keep it leaves the memory in this screen's state.

import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { useAuthSession } from '../auth/AuthRoot';
import type { ThreadEntry } from '../coaches/thread';
import type { Passing } from '../coaches/turns';
import { groupsOf } from '../group/on-screen';
import type { Me } from '../onboarding/me';
import { useMe } from '../onboarding/use-me';
import { appStorage } from '../storage/mmkv';
import { useToday } from '../today/use-today';
import {
  closedMemory,
  drawnMemory,
  NO_MEMORY,
  wayOutCard,
  type CardMemory,
  type WayOutCard,
  type WayOutInput,
} from './decide';
import { latestReply, showsSafety } from './latest';
import { readCardMemory, writeCardMemory } from './memory';
import { offerLinkOf, type PhoneKind } from './offer';

export const PHONE: PhoneKind = Platform.OS === 'ios' ? 'ios' : 'android';

export type WayOutState = Readonly<{
  card: WayOutCard | null;
  /** A button closed the card; notNow: "Not now" (it rests the offer). */
  close: (notNow: boolean) => void;
}>;

export type WayOutSource = Readonly<{
  entries: readonly ThreadEntry[];
  passing: readonly Passing[];
  /** A reply is streaming now: no card until it is done. */
  streaming: boolean;
}>;

function useMemory(personId: string | null) {
  const [memory, setMemory] = useState<CardMemory>(() =>
    personId === null ? NO_MEMORY : readCardMemory(appStorage(), personId),
  );
  const keep = useCallback(
    (next: CardMemory) => {
      setMemory(next);
      if (personId !== null) writeCardMemory(appStorage(), personId, next);
    },
    [personId],
  );
  return [memory, keep] as const;
}

/** What the decision reads besides the thread: the offer for this phone and whether in a group. */
function fromMe(me: Me | undefined): Pick<WayOutInput, 'offer' | 'inGroup'> {
  if (me === undefined) return { offer: null, inGroup: false };
  // in any group: an older server's `group`, or a newer one's list (PRD-003 US-301)
  return { offer: offerLinkOf(me.offer, PHONE), inGroup: groupsOf(me).length > 0 };
}

export function useWayOut(source: WayOutSource): WayOutState {
  const personId = useAuthSession().ownerId;
  const me = useMe().data;
  // the person's own presses: the same in every group's Today, so the one on screen will do
  const presses = useToday().data?.pint.lastSevenDays ?? null;
  const [memory, keep] = useMemory(personId);
  const reply = source.streaming ? null : latestReply(source.entries);
  const card = wayOutCard({
    ...fromMe(me),
    reply,
    presses,
    safety: showsSafety(source.passing),
    memory,
    now: new Date(),
  });
  const under = reply?.at ?? null;
  useEffect(() => {
    if (card === null || under === null) return;
    // the same card under the same reply is the same memory: nothing is kept twice
    const next = drawnMemory(memory, card, under, new Date());
    if (next !== memory) keep(next);
  }, [card, under, memory, keep]);
  const close = useCallback(
    (notNow: boolean) => keep(closedMemory(memory, notNow, new Date())),
    [keep, memory],
  );
  return { card, close };
}
