// One coach's reply as it streams: the one reducer the private threads, the pint button and the
// group's coach turns all use (docs/api.md, Streams). Text is added in order; a withdraw removes
// the last exact occurrence of its text; an error marks the reply failed (the app shows its one
// fixed sentence); `end` closes it; a stream that stopped without `end` marks it cut off, kept as
// what arrived. Every step is screened (src/safety/screen.ts): what a screen may draw is `screened`
// only, up to the last whole sentence while it streams, and nothing once any of it trips (held
// back, and never kept on the phone). The words as they came are in `unscreened`, read by this file
// and its tests only (src/release/__tests__/safety-gate.test.ts holds that). Pure.

import { NOTHING_SHOWN, screenReply, type Screened } from '../safety/screen';
import type { CoachFrame } from './stream';

/** A reply too long for any coach's answer stops growing here. */
export const REPLY_MOST = 8_000;

export type ReplyState = 'streaming' | 'done' | 'failed' | 'cut';

export type Reply = Readonly<{
  state: ReplyState;
  /** The words as they arrived, after withdraws: never drawn (screened is). */
  unscreened: string;
  /** What may be drawn now: whole screened sentences, or held back. */
  screened: Screened;
  /** The error code a failed reply came with (for the words; never shown). */
  code: string | null;
  /** The reply's id when the stream's `end` named one (slice D's "Report this"). */
  replyId: string | null;
}>;

export const STARTING: Reply = Object.freeze({
  state: 'streaming',
  unscreened: '',
  screened: NOTHING_SHOWN,
  code: null,
  replyId: null,
});

/** The text without its last exact occurrence of `piece`; unchanged when it holds none. */
export function withoutLast(text: string, piece: string): string {
  if (piece === '') return text;
  const at = text.lastIndexOf(piece);
  return at < 0 ? text : text.slice(0, at) + text.slice(at + piece.length);
}

function screened(reply: Reply, unscreened: string, state: ReplyState): Reply {
  const done = state !== 'streaming';
  return { ...reply, state, unscreened, screened: screenReply(unscreened, done, reply.screened) };
}

/** The reply after one frame; frames after it has closed change nothing. */
export function applyFrame(reply: Reply, frame: CoachFrame): Reply {
  if (reply.state !== 'streaming') return reply;
  switch (frame.kind) {
    case 'text':
      return screened(reply, (reply.unscreened + frame.text).slice(0, REPLY_MOST), 'streaming');
    case 'withdraw':
      return screened(reply, withoutLast(reply.unscreened, frame.text), 'streaming');
    case 'error':
      return { ...screened(reply, reply.unscreened, 'failed'), code: frame.code };
    case 'end':
      return { ...screened(reply, reply.unscreened, 'done'), replyId: frame.replyId };
    case 'cut':
      return screened(reply, reply.unscreened, 'cut');
    default:
      return reply;
  }
}

/** True when the reply is held back: a screen draws the fixed line, and the phone keeps nothing. */
export function isHeld(reply: Reply): boolean {
  return reply.screened.held;
}
