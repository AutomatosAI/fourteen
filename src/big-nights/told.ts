// What the server says a group was told (PRD-004 US-403; docs/api.md, Big nights): read where nights
// are shown or marked, because a night can be told on another phone, before a sign-out, or by a call
// whose answer was lost. It only ever asks; nothing about a night kept to yourself goes with it. A
// change made while the read was under way makes its answer an old one, so it is read again. Pure
// over its ports: use-nights.ts wires them.

import type { ApiClient } from '../api/client';
import { readToldNights } from './api';
import { afterToldRead } from './nights';
import type { NightStore } from './store';

const READS_AT_MOST = 3;

export type ToldPorts = Readonly<{
  client: ApiClient;
  store: NightStore;
  today: string;
  now: () => number;
}>;

/** Brings the phone's told nights to the server's; false when that could not be settled. */
export async function followTold({ client, store, today, now }: ToldPorts): Promise<boolean> {
  for (let reads = 0; reads < READS_AT_MOST; reads += 1) {
    const [writes, readAt] = [store.writes(), now()];
    const told = await readToldNights(client);
    if (!store.live()) return false;
    if (store.writes() !== writes) continue;
    const nights = store.read();
    const next = afterToldRead(nights, told, { readAt, today });
    if (next !== nights) store.write(next);
    return true;
  }
  return false;
}
