// The calls of the sharing, push, leaving, block and report routes for the tests, made through the
// real routes as the app makes them.

import type { Response as Injected } from 'light-my-request';
import { expect } from 'vitest';

import type { GroupView } from '../../groups/view.js';
import type { Harness } from './harness.js';
import type { Someone } from './people.js';

/** An Expo push token for a test: `ExponentPushToken[…]` around `name`. */
export const tokenFor = (name: string): string => `ExponentPushToken[${name}]`;

export async function groupOf(h: Harness, who: Someone): Promise<GroupView> {
  const answer = await h.request({ method: 'GET', url: '/v1/groups/current', headers: who.headers });
  expect(answer.statusCode).toBe(200);
  return answer.json<{ group: GroupView }>().group;
}

/** The caller's own memberId in their current group. */
export async function memberIdOf(h: Harness, who: Someone): Promise<string> {
  const group = await groupOf(h, who);
  const me = group.members.find((member) => member.you);
  if (me === undefined) throw new Error('Not a member.');
  return me.memberId;
}

export function postMessage(h: Harness, who: Someone, payload: object): Promise<Injected> {
  return h.request({ method: 'POST', url: '/v1/groups/current/chat/messages', headers: who.headers, payload });
}

export type TimelineItem = Readonly<{
  kind: 'message' | 'event';
  id: string;
  type?: string;
  data?: Record<string, unknown>;
  text?: string | null;
  replyTo?: string | null;
  replyHidden?: boolean;
}>;
export type TimelinePage = Readonly<{ items: TimelineItem[]; gone: string[]; before: string | null; after: string | null; messages: string }>;

export async function timeline(h: Harness, who: Someone, query = ''): Promise<TimelinePage> {
  const answer = await h.request({ method: 'GET', url: `/v1/groups/current/chat${query}`, headers: who.headers });
  expect(answer.statusCode).toBe(200);
  return answer.json<TimelinePage>();
}

export function putToken(h: Harness, who: Someone, token: string, platform = 'ios'): Promise<Injected> {
  return h.request({ method: 'PUT', url: '/v1/me/push-token', headers: who.headers, payload: { token, platform } });
}

export function putNotifications(h: Harness, who: Someone, payload: object): Promise<Injected> {
  return h.request({ method: 'PUT', url: '/v1/me/notifications', headers: who.headers, payload });
}

export function putSharing(h: Harness, who: Someone, payload: object): Promise<Injected> {
  return h.request({ method: 'PUT', url: '/v1/me/sharing', headers: who.headers, payload });
}

export function block(h: Harness, who: Someone, memberId: string, method: 'PUT' | 'DELETE' = 'PUT'): Promise<Injected> {
  return h.request({ method, url: `/v1/blocks/${memberId}`, headers: who.headers });
}

export function report(h: Harness, who: Someone, payload: object): Promise<Injected> {
  return h.request({ method: 'POST', url: '/v1/reports', headers: who.headers, payload });
}

export function leave(h: Harness, who: Someone): Promise<Injected> {
  return h.request({ method: 'POST', url: '/v1/groups/current/leave', headers: who.headers });
}

export function removeMember(h: Harness, owner: Someone, memberId: string): Promise<Injected> {
  return h.request({ method: 'DELETE', url: `/v1/groups/current/members/${memberId}`, headers: owner.headers });
}

export function deleteAll(h: Harness, who: Someone): Promise<Injected> {
  return h.request({ method: 'DELETE', url: '/v1/me', headers: who.headers });
}

/** The push bodies Expo was sent for a token, in order. */
export const pushedTo = (h: Harness, token: string): string[] =>
  h.expo.sent.filter((message) => message.to === token).map((message) => message.body);
