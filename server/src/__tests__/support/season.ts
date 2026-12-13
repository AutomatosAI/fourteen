// A group in a season for the tests of the season's days: started through the real routes in the
// zone asked for, the clock set on the group's calendar, and the calls a person makes.

import type { Response as Injected } from 'light-my-request';

import type { Harness } from './harness.js';
import { consented, GROUP_BODY, joined, startGroup, type Someone } from './people.js';

export type SeasonGroup = Readonly<{ sam: Someone }>;

/** A group with Sam as its owner, January 2027 by default, in `zone`. */
export async function seasonGroup(h: Harness, zone = 'Europe/Lisbon', season = GROUP_BODY.season): Promise<SeasonGroup> {
  const sam = await consented(h, 'Sam');
  await startGroup(h, sam, { ...GROUP_BODY, timeZone: zone, season });
  return { sam };
}

/** A person who joins the owner's group now, with a fresh invite (the first one may have expired). */
export async function joinsNow(h: Harness, owner: Someone, name: string): Promise<Someone> {
  const invite = await h.request({ method: 'POST', url: '/v1/groups/current/invite', headers: owner.headers });
  const person = await consented(h, name);
  await joined(h, person, invite.json<{ code: string }>().code);
  return person;
}

export function setClock(h: Harness, iso: string): void {
  h.clock.now = new Date(iso);
}

export function answerDry(h: Harness, who: Someone, date: string, payload: object = { answer: 'dry' }): Promise<Injected> {
  return h.request({ method: 'PUT', url: `/v1/dry-days/${date}`, headers: who.headers, payload });
}

export const CHECK_IN = Object.freeze({ startedAt: '2027-01-17T07:00:00Z', minutes: 42, type: 'run', source: 'manual' });

export function checkIn(h: Harness, who: Someone, payload: object = CHECK_IN): Promise<Injected> {
  return h.request({ method: 'POST', url: '/v1/check-ins', headers: who.headers, payload });
}

export function setTargets(h: Harness, who: Someone, payload: object): Promise<Injected> {
  return h.request({ method: 'PUT', url: '/v1/me/targets', headers: who.headers, payload });
}

export function getJson<T>(h: Harness, who: Someone, url: string): Promise<T> {
  return h.request({ method: 'GET', url, headers: who.headers }).then((answer) => answer.json<T>());
}
