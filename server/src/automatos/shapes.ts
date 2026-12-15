// The answers of core's routes this server reads, checked with zod. Only the fields the server uses
// are named; anything else core sends is dropped by the parse.
//
// - GET /api/memory/end-users/{id}/memories: { memories: [{ id, content, created_at }] }.
// - A product room (POST /api/product-rooms, GET /api/product-rooms/{room}): { id, members }, each
//   member { type: "end_user", id, name } or { type: "agent", id (its public id), name }.
// - A room message: { id, author, mentions, replyTo, parts, source, createdAt }. `author` is null once
//   it names no one (an erased end user). `parts` are text parts, the "removed" line an erase leaves, and
//   "picture" (a picture went with it; core keeps no bytes).
// - A page of messages: { messages (oldest first), hasMore, nextBefore }.

import { z } from 'zod';

const ID = z.string().min(1).max(256);
/** A room's id: the shape the server's own table holds (group_rooms.room_id). */
export const KEPT_ID = z.string().regex(/^[A-Za-z0-9-]{1,128}$/);
const TEXT_MAX = 100_000;

export const MemoryList = z.object({
  memories: z.array(z.object({ id: ID, content: z.string().max(TEXT_MAX), created_at: z.string().max(64) })),
});
export type CoreMemory = Readonly<{ id: string; content: string; createdAt: string }>;

const EndUserMember = z.object({ type: z.literal('end_user'), id: ID, name: z.string().nullable() });
const AgentMember = z.object({ type: z.literal('agent'), id: ID.nullable(), name: z.string().nullable() });
export const CoreMember = z.discriminatedUnion('type', [EndUserMember, AgentMember]);
export type CoreMember = z.infer<typeof CoreMember>;

export const CoreRoom = z.object({ id: KEPT_ID, members: z.array(CoreMember) });
export type CoreRoom = z.infer<typeof CoreRoom>;

const Ref = z.object({ type: z.enum(['end_user', 'agent']), id: ID });
const Part = z.union([
  z.object({ type: z.literal('text'), text: z.string().max(TEXT_MAX) }),
  z.object({ type: z.literal('removed') }),
  // a picture sent with the message: core keeps no bytes, only that one was sent
  z.object({ type: z.literal('picture') }),
]);

export const CoreMessage = z.object({
  id: ID,
  author: Ref.nullable(),
  mentions: z.array(Ref).max(100),
  replyTo: ID.nullable(),
  parts: z.array(Part).max(100),
  source: z.object({ origin: z.string().max(64) }).nullable(),
  createdAt: z.string().max(64),
});
export type CoreMessage = z.infer<typeof CoreMessage>;

export const CorePage = z.object({
  messages: z.array(CoreMessage).max(100),
  hasMore: z.boolean(),
  nextBefore: ID.nullable(),
});
export type CorePage = z.infer<typeof CorePage>;

/** An answer whose body the server does not read beyond its being JSON. */
export const Anything = z.unknown();

/** A time core sent, as ISO 8601 in UTC. A time with no zone is read as UTC (core keeps UTC). */
export function utcOf(value: string): string | null {
  const zoned = /([zZ]|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}Z`;
  const time = new Date(zoned);
  return Number.isNaN(time.getTime()) ? null : time.toISOString();
}
