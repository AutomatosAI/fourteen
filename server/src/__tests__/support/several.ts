// A person in two groups on two clocks, for the tests of "More than one group" (docs/api.md): Sam's
// group in Lisbon, Cat's in Madrid, and Ana in both, Lisbon first. Madrid's clock is an hour ahead
// of Lisbon's in January, so 23:30 in Lisbon is already the next day in Madrid.

import type { Response as Injected } from 'light-my-request';

import type { GroupView } from '../../groups/view.js';
import type { Harness } from './harness.js';
import { consented, GROUP_BODY, inviteCodeIn, joined, startGroup, type Someone } from './people.js';

export const LISBON = Object.freeze({ ...GROUP_BODY, name: 'Lisbon Lads', timeZone: 'Europe/Lisbon' });
export const MADRID = Object.freeze({ ...GROUP_BODY, name: 'Madrid Mornings', timeZone: 'Europe/Madrid' });

export type TwoGroups = Readonly<{ sam: Someone; cat: Someone; ana: Someone; lisbon: GroupView; madrid: GroupView }>;

/** Sam's Lisbon group, Cat's Madrid group (with `madridBody`), and Ana in both, Lisbon first. */
export async function twoGroups(h: Harness, madridBody: object = MADRID): Promise<TwoGroups> {
  const sam = await consented(h, 'Sam');
  const lisbon = await startGroup(h, sam, LISBON);
  const cat = await consented(h, 'Cat');
  const madrid = await startGroup(h, cat, madridBody);
  const ana = await consented(h, 'Ana');
  await joined(h, ana, inviteCodeIn(lisbon));
  h.clock.now = new Date(h.clock.now.getTime() + 1000);
  await joined(h, ana, inviteCodeIn(madrid));
  return { sam, cat, ana, lisbon, madrid };
}

/** The url with `?group=` (or `&group=`) for the group. */
export const inGroup = (url: string, group: Readonly<{ id: string }>): string => `${url}${url.includes('?') ? '&' : '?'}group=${group.id}`;

export function call(h: Harness, who: Someone, method: 'GET' | 'PUT' | 'POST' | 'DELETE', url: string, payload?: object): Promise<Injected> {
  return h.request({ method, url, headers: who.headers, ...(payload === undefined ? {} : { payload }) });
}

/** The caller's memberId in the group. */
export async function memberIn(h: Harness, who: Someone, group: Readonly<{ id: string }>): Promise<string> {
  const answer = await call(h, who, 'GET', inGroup('/v1/groups/current', group));
  const members = answer.json<{ group: { members: { memberId: string; you: boolean }[] } }>().group.members;
  const me = members.find((member) => member.you);
  if (me === undefined) throw new Error('Not a member of that group.');
  return me.memberId;
}
