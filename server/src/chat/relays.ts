// What the server passes on of a coach's stream, frame by frame (automatos/relay.ts has already
// dropped everything else core sends). A failure while reading is an `e:` line; `end` is always last.
//
// A private turn: text, a withdraw, an error. The conversation's id is kept by the route, never sent.
// A turn in the room: the same, and each coach's turn opening and ending, by the coach's name. An
// agent that is none of the three coaches is named `null`.

import { AutomatosError, type RelayFrame, type StreamCode } from '../automatos/index.js';
import type { AgentIds } from '../settings.js';
import { coachOfAgent } from './coaches.js';
import type { StreamOut } from './stream-out.js';

/** How a stream went: whether it ran to its end, and why not when it did not. */
export type Relayed = Readonly<{ chatId: string | null; failure: AutomatosError | null; errors: readonly StreamCode[] }>;

/** A failure reading the stream, as the app is told it. */
function failed(error: unknown, out: StreamOut): AutomatosError {
  out.error('automatos_unavailable');
  return error instanceof AutomatosError ? error : new AutomatosError('network', null, 0);
}

function privateFrame(frame: RelayFrame, out: StreamOut, errors: StreamCode[]): string | null {
  switch (frame.kind) {
    case 'text':
      out.text(frame.text);
      return null;
    case 'withdraw':
      out.data('withdraw', { text: frame.text });
      return null;
    case 'error':
      errors.push(frame.code);
      out.error(frame.code);
      return null;
    case 'chat-id':
      return frame.chatId;
    default:
      return null; // a room's frames never come on a private turn
  }
}

/** A private turn's frames to the app. Never throws. */
export async function relayPrivate(frames: AsyncIterable<RelayFrame>, out: StreamOut): Promise<Relayed> {
  let chatId: string | null = null;
  const errors: StreamCode[] = [];
  try {
    for await (const frame of frames) chatId = privateFrame(frame, out, errors) ?? chatId;
  } catch (error) {
    return { chatId, failure: failed(error, out), errors };
  }
  return { chatId, failure: null, errors };
}

export type RoomRelay = Readonly<{
  agents: AgentIds;
  /** After each coach's turn ends (its reply is in the room). */
  onTurnEnd: () => Promise<void>;
}>;

async function roomFrame(frame: RelayFrame, out: StreamOut, relay: RoomRelay, errors: StreamCode[]): Promise<void> {
  switch (frame.kind) {
    case 'text':
      out.text(frame.text);
      return;
    case 'withdraw':
      out.data('withdraw', { coach: coachOfAgent(relay.agents, frame.agentId), text: frame.text });
      return;
    case 'error':
      errors.push(frame.code);
      out.error(frame.code);
      return;
    case 'turn':
      out.data('turn', { coach: coachOfAgent(relay.agents, frame.agentId) });
      return;
    case 'turn-end':
      out.data('turn-end', { coach: coachOfAgent(relay.agents, frame.agentId), itemId: frame.messageId });
      await relay.onTurnEnd();
      return;
    default:
      return; // a conversation id never comes on a room's stream
  }
}

/** A room post's turns to the app. Never throws. */
export async function relayRoom(frames: AsyncIterable<RelayFrame>, out: StreamOut, relay: RoomRelay): Promise<Relayed> {
  const errors: StreamCode[] = [];
  try {
    for await (const frame of frames) await roomFrame(frame, out, relay, errors);
  } catch (error) {
    return { chatId: null, failure: failed(error, out), errors };
  }
  return { chatId: null, failure: null, errors };
}
