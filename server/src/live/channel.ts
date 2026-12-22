// The live chat's two Postgres channels (migrations/1797465600003_fourteen-live.sql; docs/api.md,
// GET /v1/groups/current/chat/live) and the rooms' one, and what each payload may hold. Pure.
//
// fourteen_chat: a group's timeline changed. The payload is the group's id and nothing else; the
//   database's triggers send it.
// fourteen_chat_answering: a coach's turn in a group started or ended. The payload is the group's
//   id, the coach's fixed name and `on` or `off`, space-separated; the server sends it
//   (announce.ts). Never a person, a message or a word.
//
// fourteen_together: something in a room to train in changed (docs/api.md, "Train together"). The payload
//   is the room's id and nothing else; the server sends it inside the write's transaction
//   (together/store.ts). It is not a chat notice: only the rooms' own hub (rooms-hub.ts) hears it.
//
// A payload that is not one of these shapes is dropped: nothing a listener reads is trusted.

import { coachSchema, type Coach } from '../chat/coaches.js';

export const CHANGED_CHANNEL = 'fourteen_chat';
export const ANSWERING_CHANNEL = 'fourteen_chat_answering';
export const ROOMS_CHANNEL = 'fourteen_together';
export const LIVE_CHANNELS = Object.freeze([CHANGED_CHANNEL, ANSWERING_CHANNEL] as const);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** What a notification says, once read. */
export type Notice =
  | Readonly<{ kind: 'changed'; groupId: string }>
  | Readonly<{ kind: 'answering'; groupId: string; coach: Coach; on: boolean }>;

export function isGroupId(value: string): boolean {
  return UUID.test(value);
}

/** The answering payload for a coach's turn in a group. */
export function answeringPayload(groupId: string, coach: Coach, on: boolean): string {
  return `${groupId} ${coach} ${on ? 'on' : 'off'}`;
}

function answeringOf(payload: string): Notice | null {
  const [groupId, coach, state, ...rest] = payload.split(' ');
  if (rest.length > 0 || groupId === undefined || !isGroupId(groupId)) return null;
  const named = coachSchema.safeParse(coach);
  if (!named.success || (state !== 'on' && state !== 'off')) return null;
  return { kind: 'answering', groupId, coach: named.data, on: state === 'on' };
}

/** A notification as the hub reads it; null for a channel or payload it does not know. */
export function noticeOf(channel: string, payload: string): Notice | null {
  if (channel === CHANGED_CHANNEL) return isGroupId(payload) ? { kind: 'changed', groupId: payload } : null;
  if (channel === ANSWERING_CHANNEL) return answeringOf(payload);
  return null;
}

/** The room a notification on the rooms' channel is about; null for a payload that is not a room's id. */
export const roomIdOf = (payload: string): string | null => (isGroupId(payload) ? payload : null);
