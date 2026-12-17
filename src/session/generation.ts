// The session's generation: one number the one leave path (leave.ts) advances before it clears the
// phone. Work that awaits (a Health sync, a dry answer waiting to send, a weight read, the
// reminder's scheduling) captures a live check when it starts and asks it before every store write,
// send and schedule call after an await: once the person has left, the check answers false and the
// work writes, sends and schedules nothing into the cleared phone.

let generation = 0;

/** The generation now. */
export function currentGeneration(): number {
  return generation;
}

/** Advanced by leave.ts only, before it clears anything of the person's. */
export function advanceGeneration(): void {
  generation += 1;
}

/** true while the session the work started in is still the phone's. */
export type Live = () => boolean;

/** A live check for work starting now. */
export function liveNow(): Live {
  const started = generation;
  return () => generation === started;
}

/** A check that never ends: for tests and callers outside a session's lifetime. */
export const ALWAYS_LIVE: Live = () => true;

/**
 * A live check for the one session the work started in, too: false from the moment its sign-in ends,
 * which is before the phone is cleared, and for work started with nobody signed in. `currentSession`
 * is read each time it is asked (src/auth/AuthRoot.tsx).
 */
export function liveInSession(currentSession: () => string | null): Live {
  const [live, started] = [liveNow(), currentSession()];
  return () => live() && started !== null && currentSession() === started;
}
