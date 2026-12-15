// The one caller of Automatos, with the product's one server key: consent, a person's memories, a
// private turn with an agent, the group's room, the erase of a person and a report of a reply. Each call is in calls.ts, as core's routes take
// it. Every call has a time limit; a stream has its own (lines.ts). Any answer that is not a 2xx,
// or a 2xx the call cannot read, is an AutomatosError, and the caller decides what the app is told.
// A refusal's body is thrown away unread, and a success is read by the fields the route names
// only: nothing Automatos sends reaches the app unchecked. Nothing here logs or retries: the
// caller logs the failure's kind, status and time (errors.ts).

import type { PersonId } from '../people/ids.js';
import * as calls from './calls.js';
import { DEFAULT_STREAM_LIMITS, REAL_TIMERS, type StreamLimits, type Timers } from './lines.js';
import type { RelayFrame } from './relay.js';
import type { CoreMemory, CoreMessage, CorePage, CoreRoom } from './shapes.js';
import type { FetchLike } from './transport.js';

export { DEFAULT_TIMEOUT_MS, type FetchLike } from './transport.js';

export type AutomatosOptions = Readonly<{
  /** The Automatos API's https address (AUTOMATOS_API_URL). */
  apiUrl: string;
  /** The product's server key (AUTOMATOS_SERVER_KEY). */
  serverKey: string;
  /** Days Automatos keeps the person's memories, chats and group words (AUTOMATOS_RETENTION_DAYS). */
  retentionDays: number;
  fetch?: FetchLike;
  timeoutMs?: number;
  now?: () => number;
  /** A stream's limits: the first frame, between frames, in all. */
  streamLimits?: StreamLimits;
  /** The waits behind the stream's limits; the tests' own drive them. */
  timers?: Timers;
}>;

export interface Automatos {
  /** Records the person's consent, with the product's retention. */
  recordConsent(personId: PersonId): Promise<void>;
  listMemories(personId: PersonId): Promise<CoreMemory[]>;
  forgetMemory(personId: PersonId, memoryId: string): Promise<'forgotten' | 'gone'>;
  /** A private turn with an agent: the frames of its reply. */
  privateTurn(turn: calls.PrivateTurn): Promise<AsyncIterable<RelayFrame>>;
  createRoom(title: string, members: readonly calls.RoomMember[]): Promise<CoreRoom>;
  /** The room, or null when there is none of that id. */
  getRoom(roomId: string): Promise<CoreRoom | null>;
  addRoomMember(roomId: string, member: calls.RoomMember): Promise<void>;
  renameRoomMember(roomId: string, personId: PersonId, name: string): Promise<void>;
  removeRoomMember(roomId: string, type: 'end_user' | 'agent', id: string): Promise<void>;
  roomMessages(ask: calls.PageAsk): Promise<CorePage>;
  postRoomMessage(roomId: string, post: calls.RoomPost): Promise<calls.Posted>;
  agentPost(post: calls.AgentPost): Promise<CoreMessage>;
  /** Erases the end user (delete all): their memories, conversations, room words and consent. */
  eraseEndUser(personId: PersonId): Promise<'erased' | 'gone'>;
  deleteRoom(roomId: string): Promise<'deleted' | 'gone'>;
  reportReply(report: calls.ReplyReport): Promise<'received' | 'already_received' | 'not_found'>;
}

export function createAutomatos(options: AutomatosOptions): Automatos {
  const o: calls.ClientOptions = Object.freeze({
    ...options,
    streamLimits: options.streamLimits ?? DEFAULT_STREAM_LIMITS,
    timers: options.timers ?? REAL_TIMERS,
  });
  return Object.freeze({
    recordConsent: (personId: PersonId) => calls.recordConsent(o, personId),
    listMemories: (personId: PersonId) => calls.listMemories(o, personId),
    forgetMemory: (personId: PersonId, memoryId: string) => calls.forgetMemory(o, personId, memoryId),
    privateTurn: (turn: calls.PrivateTurn) => calls.privateTurn(o, turn),
    createRoom: (title: string, members: readonly calls.RoomMember[]) => calls.createRoom(o, title, members),
    getRoom: (roomId: string) => calls.getRoom(o, roomId),
    addRoomMember: (roomId: string, member: calls.RoomMember) => calls.addRoomMember(o, roomId, member),
    renameRoomMember: (roomId: string, personId: PersonId, name: string) => calls.renameRoomMember(o, roomId, personId, name),
    removeRoomMember: (roomId: string, type: 'end_user' | 'agent', id: string) => calls.removeRoomMember(o, roomId, type, id),
    roomMessages: (ask: calls.PageAsk) => calls.roomMessages(o, ask),
    postRoomMessage: (roomId: string, post: calls.RoomPost) => calls.postRoomMessage(o, roomId, post),
    agentPost: (post: calls.AgentPost) => calls.agentPost(o, post),
    eraseEndUser: (personId: PersonId) => calls.eraseEndUser(o, personId),
    deleteRoom: (roomId: string) => calls.deleteRoom(o, roomId),
    reportReply: (report: calls.ReplyReport) => calls.reportReply(o, report),
  });
}
