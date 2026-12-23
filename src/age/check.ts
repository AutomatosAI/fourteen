// When the store's age signal is read, and what follows (US-309). Pure over its ports: the
// platform's reader (native.ts) and the encrypted store. Read once a launch on the way to sign-up,
// after "Who it's for": an answer that lets the person carry on is not asked for again this launch.
// Under 18 keeps the phone's mark (mark.ts) and the app goes no further; at the next open a phone
// with the mark reads again, and only a clear 18 or over takes the mark away. Never throws.

import type { KeyValueStorage } from '../storage/encrypted-storage';
import { keepUnder18, readUnder18 } from './mark';
import { decideWithMark, mayCarryOn, type AgeDecision, type AgeReading } from './signal';

export type AgeCheckDeps = {
  readonly read: () => Promise<AgeReading>;
  readonly storage: () => KeyValueStorage;
};

export type AgeCheck = {
  /** On the way to sign-up: the decision, read at most once a launch unless it was under 18. */
  readonly beforeSignUp: () => Promise<AgeDecision>;
  /** At an open with the mark kept: read again; false once the mark is gone. */
  readonly readAgain: () => Promise<boolean>;
  /** The mark as the phone holds it now. */
  readonly marked: () => boolean;
};

async function readSafely(read: AgeCheckDeps['read']): Promise<AgeReading> {
  try {
    return await read();
  } catch {
    // a reader that throws despite its contract is a failure, and a failure is no answer
    return { kind: 'failed' };
  }
}

/** Reads, decides and keeps the mark, or takes it away at a clear 18 or over. */
export async function decideAndKeep(deps: AgeCheckDeps): Promise<AgeDecision> {
  const reading = await readSafely(deps.read);
  const decision = decideWithMark(reading, readUnder18(deps.storage()));
  keepUnder18(deps.storage(), decision === 'under-18');
  return decision;
}

export function createAgeCheck(deps: AgeCheckDeps): AgeCheck {
  let settled: AgeDecision | null = null;
  return Object.freeze({
    beforeSignUp: async () => {
      if (settled !== null) return settled;
      const decision = await decideAndKeep(deps);
      if (mayCarryOn(decision)) settled = decision;
      return decision;
    },
    readAgain: async () => (await decideAndKeep(deps)) === 'under-18',
    marked: () => readUnder18(deps.storage()),
  });
}
