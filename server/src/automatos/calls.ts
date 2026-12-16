// Every call the server makes to Automatos, one function each, as core's routes take them (core's
// product rooms API page; orchestrator/api/chat.py with api/chat_server_key.py; and
// orchestrator/api/end_user_memory.py; orchestrator/api/content_reports.py). The key's scopes:
// memory:write (consent, forgetting, the erase), memory:read (listing memories), agents:chat (a
// private turn), rooms:manage, rooms:read and rooms:post (the group's room), reports:write (a report
// of a coach's private reply).
//
//   PUT    /api/memory/end-users/{id}                      consent, with the product's retention
//   GET    /api/memory/end-users/{id}/memories?limit=200   the person's memories
//   DELETE /api/memory/end-users/{id}/memories/{mid}       forgets one (404: already gone)
//   DELETE /api/memory/end-users/{id}                      erases the end user (404: none, or already erased)
//   POST   /api/chat                                       a private turn: a stream (with a picture: Picture;
//                                                          with appContext: words for that reply only)
//   POST   /api/product-rooms                              makes a room with its first members
//   GET    /api/product-rooms/{room}                       the room and its members (404: gone)
//   DELETE /api/product-rooms/{room}                       deletes the room (404: already gone)
//   POST   /api/product-rooms/{room}/members               adds one
//   PATCH  /api/product-rooms/{room}/members               renames an end user
//   DELETE /api/product-rooms/{room}/members?type=&id=     removes one
//   GET    /api/product-rooms/{room}/messages              a page, read for a member
//   POST   /api/product-rooms/{room}/messages              a member's post: the saved message, or a stream
//   POST   /api/product-rooms/{room}/agent-posts           an agent's own post, with an Idempotency-Key
//   POST   /api/v1/reports                                 a report of an assistant message for an end user

import { z } from 'zod';

import type { PersonId } from '../people/ids.js';
import { AutomatosError } from './errors.js';
import {
  Anything,
  CoreMessage,
  CorePage,
  CoreRoom,
  MemoryList,
  utcOf,
  type CoreMemory,
  type CorePage as Page,
  type CoreRoom as Room,
} from './shapes.js';
import { framesFrom, streamCall, type StreamOptions } from './streams.js';
import type { RelayFrame } from './relay.js';
import { exchange, exchangeIgnoringBody, readJson, send } from './transport.js';

export type ClientOptions = StreamOptions & Readonly<{ retentionDays: number }>;

const END_USERS = '/api/memory/end-users';
const ROOMS = '/api/product-rooms';
const MEMORY_LIST_MAX = 200;
/** A consent answer is a few dozen bytes; anything far longer is not one. */
const CONSENT_ANSWER_MAX_CHARS = 16_384;
const ConsentAnswer = z.object({ end_user_id: z.string() });

const endUser = (personId: PersonId): string => `${END_USERS}/${encodeURIComponent(personId)}`;
const room = (roomId: string): string => `${ROOMS}/${encodeURIComponent(roomId)}`;

export async function recordConsent(options: ClientOptions, personId: PersonId): Promise<void> {
  const answer = await exchange(
    options,
    {
      method: 'PUT',
      path: endUser(personId),
      body: { consent: true, retention_days: options.retentionDays },
      maxChars: CONSENT_ANSWER_MAX_CHARS,
    },
    ConsentAnswer,
  );
  if (answer.end_user_id !== personId) throw new AutomatosError('unreadable', 200, 0);
}

export async function listMemories(options: ClientOptions, personId: PersonId): Promise<CoreMemory[]> {
  const answer = await exchange(
    options,
    { method: 'GET', path: `${endUser(personId)}/memories?limit=${MEMORY_LIST_MAX}` },
    MemoryList,
  );
  return answer.memories.flatMap((memory) => {
    const createdAt = utcOf(memory.created_at);
    return createdAt === null ? [] : [{ id: memory.id, content: memory.content, createdAt }];
  });
}

/** Forgets one memory: 'forgotten', or 'gone' when Automatos has none of that id for the person. */
export async function forgetMemory(options: ClientOptions, personId: PersonId, memoryId: string): Promise<'forgotten' | 'gone'> {
  try {
    await exchangeIgnoringBody(options, { method: 'DELETE', path: `${endUser(personId)}/memories/${encodeURIComponent(memoryId)}` });
    return 'forgotten';
  } catch (error) {
    if (error instanceof AutomatosError && error.kind === 'refused' && error.status === 404) return 'gone';
    throw error;
  }
}

/**
 * A picture sent with one turn or one room post, as core takes it: a JPEG's bytes in base64 with no
 * `data:` prefix. One a message; core reads it in that turn only and keeps no bytes (its history says
 * a picture was sent). Core refuses one over 2 MB decoded (413), and one it cannot read or a coach
 * whose model cannot read pictures (422): nothing is saved then.
 */
export type Picture = Readonly<{ mediaType: 'image/jpeg'; data: string }>;

/** `appContext`: words for that one reply only (a lean agent reads them with the turn; core keeps them
 * nowhere: not with the message, in the history or in the person's memories). The week's sentence
 * goes here (chat/week.ts). */
export type PrivateTurn = Readonly<{
  agentId: string;
  personId: PersonId;
  text: string;
  chatId: string | null;
  picture?: Picture;
  appContext?: string;
}>;

/** A private turn: the frames of the agent's reply. Throws before the stream for a refusal. */
export async function privateTurn(options: ClientOptions, turn: PrivateTurn): Promise<AsyncIterable<RelayFrame>> {
  const body = {
    ...(turn.chatId === null ? {} : { id: turn.chatId }),
    message: { role: 'user', content: turn.text },
    agentId: turn.agentId,
    endUserId: turn.personId,
    ...(turn.picture === undefined ? {} : { picture: turn.picture }),
    ...(turn.appContext === undefined ? {} : { appContext: turn.appContext }),
  };
  const opened = await streamCall(options, { method: 'POST', path: '/api/chat', body });
  return opened.frames;
}

export type RoomMember =
  | Readonly<{ type: 'end_user'; id: PersonId; name: string }>
  | Readonly<{ type: 'agent'; id: string }>;

export function createRoom(options: ClientOptions, title: string, members: readonly RoomMember[]): Promise<Room> {
  return exchange(options, { method: 'POST', path: ROOMS, body: { title, members } }, CoreRoom);
}

/** The room, or null when Automatos has no such room. */
export async function getRoom(options: ClientOptions, roomId: string): Promise<Room | null> {
  try {
    return await exchange(options, { method: 'GET', path: room(roomId) }, CoreRoom);
  } catch (error) {
    if (error instanceof AutomatosError && error.kind === 'refused' && error.status === 404) return null;
    throw error;
  }
}

export async function addRoomMember(options: ClientOptions, roomId: string, member: RoomMember): Promise<void> {
  await exchange(options, { method: 'POST', path: `${room(roomId)}/members`, body: member }, Anything);
}

export async function renameRoomMember(options: ClientOptions, roomId: string, personId: PersonId, name: string): Promise<void> {
  await exchange(options, { method: 'PATCH', path: `${room(roomId)}/members`, body: { endUserId: personId, name } }, Anything);
}

export async function removeRoomMember(options: ClientOptions, roomId: string, type: 'end_user' | 'agent', id: string): Promise<void> {
  const query = new URLSearchParams({ type, id }).toString();
  await exchangeIgnoringBody(options, { method: 'DELETE', path: `${room(roomId)}/members?${query}` });
}

export type PageAsk = Readonly<{ roomId: string; personId: PersonId; before: string | null; limit: number }>;

export function roomMessages(options: ClientOptions, ask: PageAsk): Promise<Page> {
  const query = new URLSearchParams({
    endUserId: ask.personId,
    limit: String(ask.limit),
    ...(ask.before === null ? {} : { before: ask.before }),
  }).toString();
  return exchange(options, { method: 'GET', path: `${room(ask.roomId)}/messages?${query}` }, CorePage);
}

export type RoomPost = Readonly<{
  personId: PersonId;
  content: string;
  mentions: readonly Readonly<{ type: 'end_user' | 'agent'; id: string }>[];
  replyTo: string | null;
  appContext: string | null;
  /** Goes to each mentioned coach in its own turn; `content` may then be empty. */
  picture?: Picture;
}>;

export type Posted =
  | Readonly<{ kind: 'saved'; message: CoreMessage }>
  | Readonly<{ kind: 'turns'; messageId: string; frames: AsyncIterable<RelayFrame> }>;

const MESSAGE_ID = /^[A-Za-z0-9-]{1,128}$/;

/** A member's post: the saved message when no agent was mentioned, else the stream of the turns. */
export async function postRoomMessage(options: ClientOptions, roomId: string, post: RoomPost): Promise<Posted> {
  const body = {
    endUserId: post.personId,
    content: post.content,
    mentions: post.mentions,
    ...(post.replyTo === null ? {} : { replyTo: post.replyTo }),
    ...(post.appContext === null ? {} : { appContext: post.appContext }),
    ...(post.picture === undefined ? {} : { picture: post.picture }),
  };
  const call = { method: 'POST', path: `${room(roomId)}/messages`, body, accept: 'application/json, text/plain' } as const;
  const sent = await send(options, call);
  if ((sent.response.headers.get('content-type') ?? '').includes('application/json')) {
    return { kind: 'saved', message: await readJson(sent, CoreMessage) };
  }
  sent.settle();
  const messageId = sent.response.headers.get('x-room-message-id') ?? '';
  if (!MESSAGE_ID.test(messageId)) {
    await sent.response.body?.cancel().catch(() => undefined);
    throw new AutomatosError('unreadable', sent.response.status, sent.elapsed());
  }
  return { kind: 'turns', messageId, frames: framesFrom(options, sent) };
}

export type AgentPost = Readonly<{ roomId: string; agentId: string; instruction: string; appContext: string; key: string }>;

/** An agent's own post, once for its key: the posted message. */
export function agentPost(options: ClientOptions, post: AgentPost): Promise<CoreMessage> {
  return exchange(
    options,
    {
      method: 'POST',
      path: `${room(post.roomId)}/agent-posts`,
      body: { agentId: post.agentId, instruction: post.instruction, appContext: post.appContext },
      headers: { 'Idempotency-Key': post.key },
    },
    CoreMessage,
  );
}

/** Erases the end user: 'erased', or 'gone' when Automatos holds no consent record for them (never
 * consented, or already erased). A repeat after a partial run finishes it. */
export async function eraseEndUser(options: ClientOptions, personId: PersonId): Promise<'erased' | 'gone'> {
  try {
    await exchangeIgnoringBody(options, { method: 'DELETE', path: endUser(personId) });
    return 'erased';
  } catch (error) {
    if (error instanceof AutomatosError && error.kind === 'refused' && error.status === 404) return 'gone';
    throw error;
  }
}

/** Deletes a room: 'deleted', or 'gone' when Automatos has no such room. */
export async function deleteRoom(options: ClientOptions, roomId: string): Promise<'deleted' | 'gone'> {
  try {
    await exchangeIgnoringBody(options, { method: 'DELETE', path: room(roomId) });
    return 'deleted';
  } catch (error) {
    if (error instanceof AutomatosError && error.kind === 'refused' && error.status === 404) return 'gone';
    throw error;
  }
}

export type ReplyReport = Readonly<{ personId: PersonId; messageId: string; reason: string; note: string | null }>;

const ReportAnswer = z.object({ report_id: z.string().min(1).max(128), status: z.enum(['received', 'already_received']) });

/** Reports a coach's reply in the person's private conversation: Automatos's answer, or 'not_found'
 * when Automatos finds no such reply for the person. */
export async function reportReply(
  options: ClientOptions,
  report: ReplyReport,
): Promise<'received' | 'already_received' | 'not_found'> {
  const body = {
    target_type: 'message',
    target_id: report.messageId,
    reason: report.reason,
    ...(report.note === null ? {} : { note: report.note }),
    end_user_id: report.personId,
  };
  try {
    return (await exchange(options, { method: 'POST', path: '/api/v1/reports', body }, ReportAnswer)).status;
  } catch (error) {
    if (error instanceof AutomatosError && error.kind === 'refused' && error.status === 404) return 'not_found';
    throw error;
  }
}
