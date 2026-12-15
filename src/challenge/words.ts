// The challenge's words, from Today's answer (PRD-002 US-206): who has done it ("you" for the
// person), the person's progress or the group's. Every number is the server's. Pure.

import { listInWords } from '../lib/words';
import type { Challenge } from '../today/schemas';
import { CHALLENGE_COPY } from './strings';

/** "Done by Ana, Tom and you"; null when nobody has. */
export function doneByWords(challenge: Challenge): string | null {
  if (challenge.doneBy.length === 0) return null;
  const others = challenge.doneBy
    .filter((member) => !member.you)
    .map((member) => member.displayName);
  const you = challenge.doneBy.some((member) => member.you) ? [CHALLENGE_COPY.you_] : [];
  return CHALLENGE_COPY.doneBy(listInWords([...others, ...you]));
}

/** The progress line: the person's own, or the group's for a group challenge; null for none. */
export function progressWords(challenge: Challenge): string | null {
  if (challenge.you !== null) {
    const { done, target, met } = challenge.you;
    return met ? CHALLENGE_COPY.youMet : CHALLENGE_COPY.you(done, target);
  }
  if (challenge.group !== null) {
    const { done, target, met } = challenge.group;
    return met ? CHALLENGE_COPY.groupMet : CHALLENGE_COPY.group(done, target);
  }
  return null;
}
