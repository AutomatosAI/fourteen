// The sessions of the programme the person follows, for another screen (the week's, PRD-004 US-401):
// [] while they follow none, while it is read, and from a server without programmes. Read from the
// list the phone holds and the person's own record on it; start one with StartWorkout and
// startInputOf (next-session.ts).

import { useMemo } from 'react';

import { sessionsAhead, type NextSession } from './next-session';
import { followedOf } from './steps/record';
import { useSteps } from './steps/use-steps';
import { useProgrammes } from './use-programmes';

/** The next `count` sessions of the programme followed, the first the one to do now. */
export function useSessionsAhead(count: number): readonly NextSession[] {
  const items = useProgrammes().data;
  const steps = useSteps();
  return useMemo(() => {
    const item = followedOf(steps, items ?? []);
    return item === null ? [] : sessionsAhead(item, steps, count);
  }, [items, steps, count]);
}

/** The next session of the programme followed; null with none. */
export function useNextSession(): NextSession | null {
  return useSessionsAhead(1)[0] ?? null;
}
