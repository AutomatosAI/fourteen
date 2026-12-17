// A draft from Trainer or Chef as a screen holds it (PRD-002 US-204, US-205): nothing asked yet,
// being written, the whole draft (screened), or why there is none. A draft that did not fit the
// shape, was held back by the safety gate, or that the server could not make (502 draft_failed)
// is never shown, half or whole: the screen says the coach could not, and offers to ask again. A
// refusal of the turn says why, as a private turn's does (src/coaches/refusals.ts). The person's
// words that tripped the gate are not sent: the safety card shows. Pure.

import { refusalOf } from '../coaches/refusals';
import type { SendTopic } from '../safety/gate';
import { isDraftRefusal } from './api';
import type { Content } from './content';
import type { DraftRead } from './schemas';
import { ASK_COPY } from './strings';

export type DraftState<T extends Content> =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{ kind: 'asking' }>
  | Readonly<{ kind: 'shown'; content: T }>
  | Readonly<{
      kind: 'failed';
      words: string;
      tryAgain: boolean;
      /** What the phone knew of the person is behind the server: read them again (US-415). */
      personChanged?: true;
    }>
  | Readonly<{ kind: 'safety'; topic: SendTopic }>;

export const IDLE = Object.freeze({ kind: 'idle' }) as DraftState<never>;
export const ASKING = Object.freeze({ kind: 'asking' }) as DraftState<never>;

const couldNotWords = (coachName: string, kind: Content['kind']) =>
  ASK_COPY.couldNot(coachName, kind);

/** What the screen shows after the server answered. */
export function stateOfRead<T extends Content>(
  read: DraftRead<T>,
  coachName: string,
  kind: Content['kind'],
): DraftState<T> {
  if (read.kind === 'draft') return { kind: 'shown', content: read.content };
  return { kind: 'failed', words: couldNotWords(coachName, kind), tryAgain: true };
}

/** What the screen shows after the ask was refused or failed before an answer. */
export function stateOfError<T extends Content>(
  error: unknown,
  coachName: string,
  kind: Content['kind'],
  now?: number,
): DraftState<T> {
  if (isDraftRefusal(error)) {
    return { kind: 'failed', words: couldNotWords(coachName, kind), tryAgain: true };
  }
  const refusal = refusalOf(error, coachName, now);
  return { kind: 'failed', words: refusal.words, tryAgain: refusal.tryAgain };
}
