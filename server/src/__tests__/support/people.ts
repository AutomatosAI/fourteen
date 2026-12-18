// People and groups for a test, made through the real routes: signed up (GET /v1/me), agreed
// (POST /v1/consent), named (PUT /v1/me/name), a group started (POST /v1/groups) and joined.

import { expect } from 'vitest';

import { CURRENT_CONSENT_VERSION, MORE_CONSENT_VERSION } from '../../consent/store.js';
import type { GroupView } from '../../groups/view.js';
import { bearer, type Harness } from './harness.js';

export type Someone = Readonly<{ token: string; clerkUserId: string; id: string; headers: Record<string, string> }>;

export const GROUP_BODY = Object.freeze({
  name: 'Sunday League',
  timeZone: 'Europe/Lisbon',
  season: { startsOn: '2027-01-01', endsOn: '2027-01-31' },
  targets: { sessions: null, dryDays: null },
  forfeit: 'Last place buys dinner on 1 February.',
});

export async function signedUp(h: Harness): Promise<Someone> {
  const { token, clerkUserId } = h.clerk.signUp();
  const answer = await h.request({ method: 'GET', url: '/v1/me', headers: bearer(token) });
  expect(answer.statusCode).toBe(200);
  return { token, clerkUserId, id: answer.json<{ id: string }>().id, headers: bearer(token) };
}

export async function consented(h: Harness, displayName?: string): Promise<Someone> {
  const someone = await signedUp(h);
  const agreed = await h.request({
    method: 'POST',
    url: '/v1/consent',
    headers: someone.headers,
    payload: { version: CURRENT_CONSENT_VERSION },
  });
  expect(agreed.statusCode).toBe(200);
  if (displayName !== undefined) {
    const named = await h.request({ method: 'PUT', url: '/v1/me/name', headers: someone.headers, payload: { displayName } });
    expect(named.statusCode).toBe(200);
  }
  return someone;
}

/** The person agrees to the wording that names the week ahead ("2027-05", PRD-004). */
export async function agreedToMore(h: Harness, person: Someone): Promise<void> {
  const answer = await h.request({ method: 'POST', url: '/v1/consent', headers: person.headers, payload: { version: MORE_CONSENT_VERSION } });
  expect(answer.statusCode).toBe(200);
}

export async function startGroup(h: Harness, owner: Someone, body: object = GROUP_BODY): Promise<GroupView> {
  const answer = await h.request({ method: 'POST', url: '/v1/groups', headers: owner.headers, payload: body });
  expect(answer.statusCode).toBe(201);
  return answer.json<{ group: GroupView }>().group;
}

export function inviteCodeIn(group: GroupView): string {
  const code = group.invite?.code;
  if (code === undefined) throw new Error('The group has no open invite.');
  return code;
}

export async function joined(h: Harness, person: Someone, code: string): Promise<GroupView> {
  const answer = await h.request({ method: 'POST', url: `/v1/invites/${code}/join`, headers: person.headers });
  expect(answer.statusCode).toBe(200);
  return answer.json<{ group: GroupView }>().group;
}
