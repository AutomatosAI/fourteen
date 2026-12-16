// A private turn with one coach, for POST /v1/coaches/{coach}/turns and the pint button: the person's
// words go to the coach's agent in the person's own conversation with it (the one the server keeps
// the id of), and the reply comes back as a stream. Nothing about the person's group goes in: no
// board, no other member's name, no event line. With the week (chat/week.ts), its one sentence goes
// as the turn's app context, for that reply only. The server keeps none of the words.

import type { AutomatosError, Picture, RelayFrame } from '../automatos/index.js';
import type { AppDeps } from '../deps.js';
import { errorKindOf } from '../logger.js';
import type { PersonId } from '../people/ids.js';
import { agentOf, type Coach } from './coaches.js';
import { relayPrivate } from './relays.js';
import type { StreamOut } from './stream-out.js';

export type PrivateDeps = Pick<AppDeps, 'automatos' | 'chat' | 'coaches' | 'log' | 'now'>;

export type TurnAsk = Readonly<{ personId: PersonId; coach: Coach; requestId: string }>;

/** What may go with a turn's words: a picture for Chef, the week's sentence for its one reply. */
export type TurnExtras = Readonly<{ picture?: Picture; appContext?: string }>;

/** Opens the turn: its frames, or an AutomatosError before anything is sent. */
export async function openPrivateTurn(
  deps: PrivateDeps,
  ask: TurnAsk,
  text: string,
  extras: TurnExtras = {},
): Promise<AsyncIterable<RelayFrame>> {
  const chatId = await deps.chat.coaches.chatIdOf(ask.personId, ask.coach);
  const turn = { agentId: agentOf(deps.coaches, ask.coach), personId: ask.personId, text, chatId };
  return deps.automatos.privateTurn({
    ...turn,
    ...(extras.picture === undefined ? {} : { picture: extras.picture }),
    ...(extras.appContext === undefined ? {} : { appContext: extras.appContext }),
  });
}

/** A failure of Automatos, logged by its kind, status and time only. */
export function logAutomatosFailure(deps: Pick<AppDeps, 'log'>, call: string, error: AutomatosError, requestId?: string): void {
  deps.log.warn('automatos.failed', {
    call,
    kind: error.kind,
    ...(error.status === null ? {} : { status: error.status }),
    ms: error.ms,
    ...(requestId === undefined ? {} : { requestId }),
  });
}

/** Sends the turn's frames to the app, keeps the conversation's id, and ends the stream. */
export async function streamPrivateTurn(deps: PrivateDeps, ask: TurnAsk, frames: AsyncIterable<RelayFrame>, out: StreamOut): Promise<void> {
  const relayed = await relayPrivate(frames, out);
  if (relayed.chatId !== null) {
    try {
      await deps.chat.coaches.keepChatId(ask.personId, ask.coach, relayed.chatId, deps.now());
    } catch (error) {
      deps.log.error('request.failed', { requestId: ask.requestId, call: 'keep-thread', kind: errorKindOf(error) });
    }
  }
  if (relayed.failure !== null) logAutomatosFailure(deps, 'private-turn', relayed.failure, ask.requestId);
  const failedCode = relayed.errors[0];
  deps.log.info(relayed.failure === null && failedCode === undefined ? 'coach.turn' : 'coach.turn_failed', {
    person: ask.personId,
    coach: ask.coach,
    requestId: ask.requestId,
    ...(failedCode === undefined ? {} : { kind: failedCode }),
  });
  out.end({ replyId: relayed.failure === null && failedCode === undefined ? relayed.replyId : null });
}
