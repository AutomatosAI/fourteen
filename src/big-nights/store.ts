// The big nights' one entry, opened for a change or a read (nights.ts, PRD-004 US-403): it reads the
// signed-in person's nights, and writes only while the session the work started in is still the
// phone's (src/session/generation.ts). An answer that comes after Sign out, or once somebody else has
// signed in, writes nothing. Each write is counted, so a read that a change overlapped is known
// (told.ts). Pure over the entry: use-nights.ts gives it the encrypted store.

import type { Live } from '../session/generation';
import { nightsOf, type BigNight, type Nights } from './nights';

export type NightsEntry = Readonly<{
  get: () => Nights;
  set: (nights: Nights) => void;
}>;

export type NightStore = Readonly<{
  read: () => readonly BigNight[];
  write: (nights: readonly BigNight[]) => void;
  live: Live;
  /** How many times the nights have been written since the app started. */
  writes: () => number;
}>;

let written = 0;

export function openNights(entry: NightsEntry, owner: string | null, live: Live): NightStore {
  return Object.freeze({
    read: () => (live() ? nightsOf(entry.get(), owner) : []),
    write: (nights: readonly BigNight[]) => {
      if (owner === null || !live()) return;
      written += 1;
      entry.set({ owner, nights });
    },
    live,
    writes: () => written,
  });
}
