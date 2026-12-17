// Where the person is in their programmes wired to the phone (record.ts): one entry in the encrypted
// store, read by the programme's page and the player's Start, written when a session starts and ends
// (src/workouts/use-player.ts) and when the person steps one back. Nothing here talks to the server
// or goes through TanStack Query, and nothing is logged. Tests never import this file (it opens the
// native store): they test record.ts.

import { localDateOf } from '../../lib/local-day';
import { keptEntry, useKept } from '../../lib/use-kept';
import type { CheckInType } from '../../today/schemas';
import type { Programme } from '../content';
import {
  NO_STEPS,
  STEPS_STORAGE_KEY,
  StepsSchema,
  withFinished,
  withKept,
  withoutProgramme,
  withStarted,
  withSteppedBack,
  type Finished,
  type Steps,
} from './record';

const stepsEntry = keptEntry(STEPS_STORAGE_KEY, StepsSchema, NO_STEPS);

export function useSteps(): Steps {
  return useKept(stepsEntry);
}

export function noteKept(
  id: string,
  kept: Readonly<{ type: CheckInType; replyId: string | null }>,
): void {
  stepsEntry.set(withKept(stepsEntry.get(), id, { ...kept, now: Date.now() }));
}

export function noteStarted(id: string): void {
  const now = Date.now();
  stepsEntry.set(withStarted(stepsEntry.get(), id, { now, day: localDateOf(new Date(now)) }));
}

export function noteFinished(finished: Finished): void {
  stepsEntry.set(withFinished(stepsEntry.get(), finished));
}

export function stepBack(id: string, session: number, programme: Pick<Programme, 'weeks'>): void {
  stepsEntry.set(withSteppedBack(stepsEntry.get(), id, session, programme));
}

export function forgetProgramme(id: string): void {
  stepsEntry.set(withoutProgramme(stepsEntry.get(), id));
}
