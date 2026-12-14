// A group post that names a coach (docs/api.md, POST /v1/groups/current/chat/messages): its stream
// as one state. First the person's message, saved (from then on it is kept, whatever follows);
// then each mentioned coach's turn, one at a time, each reply read with the one reducer the
// private threads use (src/coaches/reply.ts, screened as it streams); an `e:` between turns
// (room_busy) means the rest did not run; then `end`. A stream that stops before `saved` did not
// post: the message is "Not sent". Pure.

import type { Coach } from '../coaches/coaches';
import { applyFrame, STARTING, type Reply } from '../coaches/reply';
import type { CoachFrame } from '../coaches/stream';
import { MessageSchema, type Message } from './schemas';

export type CoachTurn = Readonly<{ coach: Coach | null; reply: Reply; itemId: string | null }>;

export type PostState = Readonly<{
  /** The person's message as the server saved it; null until `saved`. */
  saved: Message | null;
  turns: readonly CoachTurn[];
  /** An error between turns (the room was busy): the rest did not run. */
  stopped: string | null;
  /** `end` came, or the stream was cut off. */
  over: boolean;
}>;

export const POSTING: PostState = Object.freeze({
  saved: null,
  turns: [],
  stopped: null,
  over: false,
});

function onLastTurn(state: PostState, frame: CoachFrame): PostState {
  const last = state.turns.at(-1);
  if (last === undefined || last.reply.state !== 'streaming') {
    return frame.kind === 'error' ? { ...state, stopped: frame.code ?? 'turn_failed' } : state;
  }
  const reply = applyFrame(last.reply, frame);
  return { ...state, turns: [...state.turns.slice(0, -1), { ...last, reply }] };
}

function endTurn(state: PostState, itemId: string | null): PostState {
  const last = state.turns.at(-1);
  if (last === undefined) return state;
  const reply = applyFrame(last.reply, { kind: 'end', replyId: itemId, itemId });
  return { ...state, turns: [...state.turns.slice(0, -1), { ...last, reply, itemId }] };
}

export function applyPostFrame(state: PostState, frame: CoachFrame): PostState {
  if (state.over) return state;
  switch (frame.kind) {
    case 'saved': {
      const item = MessageSchema.safeParse(frame.item);
      return item.success ? { ...state, saved: item.data } : state;
    }
    case 'turn':
      return {
        ...state,
        turns: [...state.turns, { coach: frame.coach, reply: STARTING, itemId: null }],
      };
    case 'turn-end':
      return endTurn(state, frame.itemId);
    case 'end':
      return { ...onLastTurn(state, { kind: 'cut' }), over: true };
    case 'cut':
      return { ...onLastTurn(state, frame), over: true };
    default:
      return onLastTurn(state, frame);
  }
}

/** True when the post went: the server saved the person's message. */
export function posted(state: PostState): boolean {
  return state.saved !== null;
}

/** Replies held back are dropped: only the fixed line shows for them, and nothing is kept. */
export function isHeldTurn(turn: CoachTurn): boolean {
  return turn.reply.screened.held;
}
