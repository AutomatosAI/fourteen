// What the server takes from a core stream: the lines of the AI SDK data stream core sends on
// POST /api/chat and on a product room's post, read into the few frames the server relays. Every
// other line (reasoning, progress, tool calls, usage, memory notices, a finish, anything new) is
// dropped here, so it can never reach the app. Each frame is checked with zod.
//
//   0:"text"                                        text
//   d:{"type":"narration","data":{"text"}}          withdraw (a private turn's narration)
//   d:{"type":"room-turn","data":{"agentId"}}      a room turn starting
//   d:{"type":"room-turn-withdraw","data":{...}}   withdraw (a room turn's)
//   d:{"type":"room-turn-end","data":{...}}        a room turn ending, with the reply's id
//   d:{"type":"chat-id","chatId","messageId"?}     the conversation a private turn is in, and the
//                                                   reply's saved id (a UUID, or none)
//   e:{"message","code"?}                           an error: only its code is kept, from a fixed list

import { z } from 'zod';

/** The codes an error frame may carry to the app. Anything else core sends becomes turn_failed. */
export const STREAM_CODES = [
  'rate_limited',
  'model_unavailable',
  'provider_failed',
  'turn_failed',
  'turn_stopped',
  'room_busy',
  'turn_in_progress',
  'limit_reached',
  'automatos_unavailable',
] as const;

export type StreamCode = (typeof STREAM_CODES)[number];

/** The core codes passed on as they are. */
const PASSED_ON: ReadonlySet<string> = new Set([
  'rate_limited',
  'model_unavailable',
  'provider_failed',
  'turn_failed',
  'turn_stopped',
  'room_busy',
]);

export type RelayFrame =
  | Readonly<{ kind: 'text'; text: string }>
  | Readonly<{ kind: 'withdraw'; text: string; agentId: string | null }>
  | Readonly<{ kind: 'error'; code: StreamCode }>
  | Readonly<{ kind: 'turn'; agentId: string | null }>
  | Readonly<{ kind: 'turn-end'; agentId: string | null; messageId: string | null }>
  | Readonly<{ kind: 'chat-id'; chatId: string; messageId: string | null }>;

const ID = z.string().min(1).max(128);
const Narration = z.object({ type: z.literal('narration'), data: z.object({ text: z.string().min(1) }) });
const RoomTurn = z.object({ type: z.literal('room-turn'), data: z.object({ agentId: ID.nullable() }) });
const RoomWithdraw = z.object({
  type: z.literal('room-turn-withdraw'),
  data: z.object({ agentId: ID.nullable(), text: z.string().min(1) }),
});
const RoomTurnEnd = z.object({
  type: z.literal('room-turn-end'),
  data: z.object({ agentId: ID.nullable(), messageId: ID.nullable() }),
});
/** A conversation id the server can keep (coach_threads.chat_id); any other is not passed on. */
const ChatId = z.object({
  type: z.literal('chat-id'),
  chatId: z.string().regex(/^[A-Za-z0-9-]{1,128}$/),
  messageId: z.unknown().optional(),
});
/** The reply's id as a report may name it: a UUID only. */
const ReplyId = z.uuid();
const ErrorFrame = z.object({ code: z.unknown().optional() });

function json(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function dataFrame(value: unknown): RelayFrame | null {
  const narration = Narration.safeParse(value);
  if (narration.success) return { kind: 'withdraw', text: narration.data.data.text, agentId: null };
  const turn = RoomTurn.safeParse(value);
  if (turn.success) return { kind: 'turn', agentId: turn.data.data.agentId };
  const withdraw = RoomWithdraw.safeParse(value);
  if (withdraw.success) return { kind: 'withdraw', text: withdraw.data.data.text, agentId: withdraw.data.data.agentId };
  const end = RoomTurnEnd.safeParse(value);
  if (end.success) return { kind: 'turn-end', agentId: end.data.data.agentId, messageId: end.data.data.messageId };
  const chat = ChatId.safeParse(value);
  if (!chat.success) return null;
  const reply = ReplyId.safeParse(chat.data.messageId);
  return { kind: 'chat-id', chatId: chat.data.chatId, messageId: reply.success ? reply.data : null };
}

/** A core error's code as the app may see it. */
export function streamCodeOf(code: unknown): StreamCode {
  return typeof code === 'string' && PASSED_ON.has(code) ? (code as StreamCode) : 'turn_failed';
}

/** One core line as a frame the server relays, or null when it is not one. */
export function frameOf(line: string): RelayFrame | null {
  const colon = line.indexOf(':');
  if (colon !== 1) return null;
  const value = json(line.slice(2));
  switch (line[0]) {
    case '0':
      return typeof value === 'string' && value !== '' ? { kind: 'text', text: value } : null;
    case 'd':
      return dataFrame(value);
    case 'e': {
      const parsed = ErrorFrame.safeParse(value);
      return { kind: 'error', code: streamCodeOf(parsed.success ? parsed.data.code : undefined) };
    }
    default:
      return null;
  }
}

/** The frames of a stream's lines, in order, the dropped ones left out. */
export async function* framesOf(lines: AsyncIterable<string>): AsyncGenerator<RelayFrame> {
  for await (const line of lines) {
    const frame = frameOf(line.trimEnd());
    if (frame !== null) yield frame;
  }
}
