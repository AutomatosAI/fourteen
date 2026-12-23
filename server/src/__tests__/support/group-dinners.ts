// A group of three who agreed to the wording 2027-06, and the calls of a group's dinners
// (PRD-009 US-904), made through the real routes as the app makes them.

import type { Response as Injected } from 'light-my-request';
import { expect } from 'vitest';

import type { GroupDinnersView, ListItem } from '../../dinners/shared-schemas.js';
import { dinnersFor } from '../../drafts/__tests__/support/ahead.js';
import { SHARED_CONSENT_VERSION } from '../../consent/store.js';
import { groupOf, memberIdOf } from './actions.js';
import { harness, type Harness } from './harness.js';
import type { Someone } from './people.js';
import type { TestDb } from './pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './season.js';

/** The clock starts on Tuesday 12 January 2027, 10:00 in Lisbon. */
export const NOW = '2027-01-12T10:00:00.000Z';
export const WEEK = '2027-01-11';
export const NEXT_WEEK = '2027-01-18';
export const MISSING_ID = '5b0f2c1e-0000-4000-8000-0000000000ff';

export type Trio = Readonly<{
  h: Harness;
  sam: Someone;
  bob: Someone;
  ann: Someone;
  samId: string;
  bobId: string;
  annId: string;
  groupId: string;
}>;

export async function agreedToShared(h: Harness, who: Someone): Promise<void> {
  const answer = await h.request({ method: 'POST', url: '/v1/consent', headers: who.headers, payload: { version: SHARED_CONSENT_VERSION } });
  expect(answer.statusCode).toBe(200);
}

/** Sam owns the group; Bob and Ann are members. All three agreed to 2027-06. */
export async function trio(db: TestDb, writeBurst = 500): Promise<Trio> {
  const h = await harness(db, { tuning: { personBurst: 500, writeBurst } });
  setClock(h, NOW);
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  const ann = await joinsNow(h, sam, 'Ann');
  for (const who of [sam, bob, ann]) await agreedToShared(h, who);
  const [samId, bobId, annId] = [await memberIdOf(h, sam), await memberIdOf(h, bob), await memberIdOf(h, ann)];
  return { h, sam, bob, ann, samId, bobId, annId, groupId: (await groupOf(h, sam)).id };
}

const path = (week: string, rest = ''): string => `/v1/groups/current/dinners/${week}${rest}`;

export async function kept(h: Harness, who: Someone, content: object = dinnersFor('mon', 'tue'), week = WEEK): Promise<void> {
  const answer = await h.request({ method: 'PUT', url: `/v1/dinners/${week}`, headers: who.headers, payload: { content, by: null } });
  expect(answer.statusCode).toBe(200);
}

export const share = (h: Harness, who: Someone, replace = false, week = WEEK): Promise<Injected> =>
  h.request({ method: 'PUT', url: path(week), headers: who.headers, payload: { replace } });
export const read = (h: Harness, who: Someone, week = WEEK): Promise<Injected> => h.request({ method: 'GET', url: path(week), headers: who.headers });
export const takeBack = (h: Harness, who: Someone, week = WEEK): Promise<Injected> =>
  h.request({ method: 'DELETE', url: path(week), headers: who.headers });
export const add = (h: Harness, who: Someone, item: string, week = WEEK): Promise<Injected> =>
  h.request({ method: 'POST', url: path(week, '/list'), headers: who.headers, payload: { aisle: 'other', item, amount: null } });
export const tick = (h: Harness, who: Someone, itemId: string, ticked = true, at = NOW): Promise<Injected> =>
  h.request({ method: 'PUT', url: path(WEEK, `/list/${itemId}`), headers: who.headers, payload: { ticked, at } });
export const takeOff = (h: Harness, who: Someone, itemId: string): Promise<Injected> =>
  h.request({ method: 'DELETE', url: path(WEEK, `/list/${itemId}`), headers: who.headers });

export async function viewed(h: Harness, who: Someone, week = WEEK): Promise<GroupDinnersView> {
  const answer = await read(h, who, week);
  expect(answer.statusCode).toBe(200);
  return answer.json<GroupDinnersView>();
}

/** The line of the list with these words, as `who` reads it. */
export async function lineCalled(h: Harness, who: Someone, item: string): Promise<ListItem> {
  const line = (await viewed(h, who)).list.find((one) => one.item === item);
  if (line === undefined) throw new Error(`No line called ${item}.`);
  return line;
}

/** Adds a thing and returns its line's id. */
export async function added(h: Harness, who: Someone, item: string): Promise<string> {
  const answer = await add(h, who, item);
  expect(answer.statusCode).toBe(201);
  return answer.json<{ item: ListItem }>().item.id;
}

/** Sam shares the week's dinners: the trio with a list to work on. */
export async function sharedTrio(db: TestDb, writeBurst?: number): Promise<Trio> {
  const t = await trio(db, writeBurst);
  await kept(t.h, t.sam);
  expect((await share(t.h, t.sam)).statusCode).toBe(200);
  return t;
}
