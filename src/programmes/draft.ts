// A programme's draft as the ask screen holds it (PRD-004 US-411): nothing asked yet, being written,
// the whole draft (screened), or why there is none. One that did not fit, was held back by the
// safety gate or that Trainer could not make (502 draft_failed) is never shown: the screen says so
// and offers to ask again. A refusal of the turn says why, as a private turn's does. The person's
// words that tripped the gate are not sent: the safety card shows. Pure.

import { isDraftRefusal } from '../book/api';
import { refusalOf } from '../coaches/refusals';
import { COACH_NAME } from '../coaches/strings';
import type { SendTopic } from '../safety/gate';
import type { DraftRead, ProgrammeDraft } from './schemas';
import { PROGRAMME_COPY } from './strings';

export type DraftState =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{ kind: 'asking' }>
  | Readonly<{ kind: 'shown'; draft: ProgrammeDraft }>
  | Readonly<{ kind: 'failed'; words: string; tryAgain: boolean }>
  | Readonly<{ kind: 'safety'; topic: SendTopic }>;

export const IDLE: DraftState = Object.freeze({ kind: 'idle' });
export const ASKING: DraftState = Object.freeze({ kind: 'asking' });
const COULD_NOT: DraftState = Object.freeze({
  kind: 'failed',
  words: PROGRAMME_COPY.couldNot,
  tryAgain: true,
});

export function stateOfRead(read: DraftRead): DraftState {
  return read.kind === 'draft' ? { kind: 'shown', draft: read.draft } : COULD_NOT;
}

export function stateOfError(error: unknown, now?: number): DraftState {
  if (isDraftRefusal(error)) return COULD_NOT;
  const { words, tryAgain } = refusalOf(error, COACH_NAME.trainer, now);
  return { kind: 'failed', words, tryAgain };
}
