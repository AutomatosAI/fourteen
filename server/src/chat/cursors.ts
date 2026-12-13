// The timeline's cursors: opaque to the app (base64url JSON), checked with zod when they come back,
// and good only for the group that gave them (a cursor of another group is 400 invalid_request).
//
// A `before` cursor holds where each source stands going back: the room's messages before a message
// id (Automatos pages by one), and the event lines before a line's time and id. `top` means from the
// newest, `end` means there is nothing further back.
//
// An `after` cursor holds what the last read saw: the highest event seq, the room's changed counter,
// and the newest message (its id and time). A poll reads Automatos only when the counter has moved
// (or the room is being watched), so a quiet room costs Automatos nothing.

import { z } from 'zod';

import { invalidRequest } from '../http/failure.js';

const ID = z.string().min(1).max(256);
const TIME = z.string().max(64);

const MessagePos = z.union([z.literal('top'), z.literal('end'), z.strictObject({ before: ID })]);
/** An event line's place: its time as the server wrote it, and its id (a UUID). */
const EventPos = z.union([z.literal('top'), z.literal('end'), z.strictObject({ at: z.iso.datetime(), id: z.uuid() })]);
export type MessagePos = z.infer<typeof MessagePos>;
export type EventPos = z.infer<typeof EventPos>;

const BeforeCursor = z.strictObject({ g: ID, k: z.literal('b'), m: MessagePos, e: EventPos });
const AfterCursor = z.strictObject({
  g: ID,
  k: z.literal('a'),
  s: z.number().int().min(0),
  c: z.number().int().min(0),
  m: ID.nullable(),
  t: TIME.nullable(),
});

export type BeforeCursor = z.infer<typeof BeforeCursor>;
export type AfterCursor = z.infer<typeof AfterCursor>;

/** A cursor is short; anything far longer is not one. */
const CURSOR_MAX_CHARS = 2048;

export function encodeCursor(cursor: BeforeCursor | AfterCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decoded(text: string): unknown {
  if (text.length > CURSOR_MAX_CHARS || !/^[A-Za-z0-9_-]+$/.test(text)) return undefined;
  try {
    return JSON.parse(Buffer.from(text, 'base64url').toString('utf8')) as unknown;
  } catch {
    return undefined;
  }
}

function forGroup<S extends z.ZodType<{ g: string }>>(schema: S, text: string, groupId: string): z.output<S> {
  const parsed = schema.safeParse(decoded(text));
  if (!parsed.success || parsed.data.g !== groupId) throw invalidRequest();
  return parsed.data;
}

export function beforeCursorOf(text: string, groupId: string): BeforeCursor {
  return forGroup(BeforeCursor, text, groupId);
}

export function afterCursorOf(text: string, groupId: string): AfterCursor {
  return forGroup(AfterCursor, text, groupId);
}
