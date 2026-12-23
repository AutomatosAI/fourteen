// The group list's ticks wired to the app (outbox.ts): the box in the encrypted store, and the one
// sender for the session, run when something was ticked, when the server has just answered
// something (`freshAt`) and when the app comes back to the front. So a tick made with no signal goes
// later from whichever screen is up, also after the app was closed. Tests never import this file (it
// opens the native store): they test outbox.ts.

import { focusManager } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { useAuthSession } from '../auth/AuthRoot';
import { keptEntry, useKept } from '../lib/use-kept';
import { liveNow } from '../session/generation';
import { tickOnList } from './api';
import {
  createTapper,
  createTickSender,
  TICKS_OUTBOX_KEY,
  waitingFor,
  WaitingTicksSchema,
  withoutGroup,
  type Run,
  type WaitingTick,
} from './outbox';
import type { ListItem } from './schemas';
import { useClientFor, useGroupDinnerChanges, useGroupDinnersOffered } from './use-group-dinners';
import { withItem } from './view';

const NONE: readonly WaitingTick[] = [];
const box = keptEntry(TICKS_OUTBOX_KEY, WaitingTicksSchema, NONE);
const send = createTickSender();
const tap = createTapper(box);

/** The person is no longer in the group: what waited for it goes (src/leaving/group-steps.ts). */
export function forgetGroupTicks(groupId: string): void {
  box.set(withoutGroup(box.get(), groupId));
}

export type TickSending = Readonly<{
  /** Sends what waits; `onConsent` runs when the server wants the wording first. */
  flush: () => void;
  /** The last run could not reach the server. */
  ended: Run['ended'];
}>;

export function useSendTicks(freshAt: number): TickSending {
  const owner = useAuthSession().ownerId;
  const offered = useGroupDinnersOffered();
  const clientFor = useClientFor();
  const { apply, reread } = useGroupDinnerChanges();
  const [ended, setEnded] = useState<Run['ended']>('done');
  const flush = useCallback(() => {
    if (!offered || owner === null || box.get().length === 0) return;
    const live = liveNow();
    void send({
      box,
      owner,
      live,
      send: (entry) => tickOnList(clientFor(entry.groupId), entry.week, entry.itemId, entry),
      sent: (entry, item) => apply(entry, (was) => was && withItem(was, item), live),
      gone: reread,
    }).then((run) => {
      if (live()) setEnded(run.ended);
    });
  }, [offered, owner, clientFor, apply, reread]);
  useEffect(() => flush(), [flush, freshAt]);
  useEffect(() => focusManager.subscribe((focused) => focused && flush()), [flush]);
  return { flush, ended };
}

export type ListTicks = TickSending &
  Readonly<{
    waiting: ReadonlyMap<string, WaitingTick>;
    /** Ticks or unticks a thing as the list shows it: kept, then sent. */
    toggle: (item: ListItem) => void;
  }>;

/** The person's ticks that wait for a week of the group's, by the thing's id. */
export function useWaitingTicks(
  groupId: string,
): (week: string) => ReadonlyMap<string, WaitingTick> {
  const owner = useAuthSession().ownerId;
  const kept = useKept(box);
  return (week) => waitingFor(kept, owner, groupId, week);
}

export function useListTicks(groupId: string, week: string, freshAt: number): ListTicks {
  const owner = useAuthSession().ownerId;
  const kept = useKept(box);
  const sending = useSendTicks(freshAt);
  const { flush } = sending;
  const toggle = useCallback(
    (item: ListItem) => {
      if (owner === null) return;
      tap({ owner, groupId, week }, item, Date.now());
      flush();
    },
    [owner, groupId, week, flush],
  );
  return { ...sending, waiting: waitingFor(kept, owner, groupId, week), toggle };
}
