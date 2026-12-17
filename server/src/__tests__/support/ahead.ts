// The week ahead's calls for the tests (docs/api.md, "The week plan" and "Big nights"), made through
// the real routes, and a group of three who have all agreed to the wording that names them.

import type { Response as Injected } from 'light-my-request';
import { expect } from 'vitest';

import { putToken, tokenFor } from './actions.js';
import type { Harness } from './harness.js';
import { agreedToMore, type Someone } from './people.js';
import { joinsNow, seasonGroup, setClock } from './season.js';

export type Day = Readonly<{ date: string; part: string; type: string | null }>;
type InOn = Readonly<{ member: { memberId: string; displayName: string; you: boolean }; part: string; type: string | null }>;
export type WeekView = Readonly<{ week: string; days: Day[]; together: { date: string; members: InOn[] }[] }>;
export type Three = Readonly<{ sam: Someone; bob: Someone; ana: Someone }>;

export const [SAM, BOB, ANA] = ['sam', 'bob', 'ana'].map(tokenFor) as [string, string, string];
export const ROOMY = { tuning: { writeBurst: 300, personBurst: 300 } };

/** A day of a week, in the evening with no kind of session unless given. */
export const on = (date: string, part = 'evening', type: string | null = null): Day => ({ date, part, type });

const MINUTE_MS = 60_000;

/** Sam, Bob and Ana in Sunday League (Lisbon) at `at`, joined a minute apart so the group's order is
 * theirs, each with a token and the newest wording agreed. */
export async function three(h: Harness, at = '2027-01-12T10:00:00Z'): Promise<Three> {
  const before = (minutes: number): void => setClock(h, new Date(Date.parse(at) - minutes * MINUTE_MS).toISOString());
  before(2);
  const { sam } = await seasonGroup(h);
  before(1);
  const bob = await joinsNow(h, sam, 'Bob');
  before(0);
  const ana = await joinsNow(h, sam, 'Ana');
  for (const [who, token] of [[sam, SAM], [bob, BOB], [ana, ANA]] as const) {
    expect((await putToken(h, who, token)).statusCode).toBe(204);
    await agreedToMore(h, who);
  }
  return { sam, bob, ana };
}

export function putWeek(h: Harness, who: Someone, week: string, days: readonly object[], query = ''): Promise<Injected> {
  return h.request({ method: 'PUT', url: `/v1/week-plan${query}`, headers: who.headers, payload: { week, days } });
}

/** The week kept, or the test fails. */
export async function keptWeek(h: Harness, who: Someone, week: string, days: readonly object[], query = ''): Promise<Day[]> {
  const answer = await putWeek(h, who, week, days, query);
  expect(answer.statusCode).toBe(200);
  return answer.json<{ days: Day[] }>().days;
}

export async function weekOf(h: Harness, who: Someone, week: string, query = ''): Promise<WeekView> {
  const answer = await h.request({ method: 'GET', url: `/v1/week-plan?week=${week}${query}`, headers: who.headers });
  expect(answer.statusCode).toBe(200);
  return answer.json<WeekView>();
}

export function propose(h: Harness, who: Someone, payload: object, query = ''): Promise<Injected> {
  return h.request({ method: 'POST', url: `/v1/week-plan/proposal${query}`, headers: who.headers, payload });
}

export function dropDay(h: Harness, who: Someone, date: string): Promise<Injected> {
  return h.request({ method: 'DELETE', url: `/v1/week-plan/days/${date}`, headers: who.headers });
}

export function tellNight(h: Harness, who: Someone, date: string, kind = 'wedding', query = ''): Promise<Injected> {
  return h.request({ method: 'PUT', url: `/v1/big-nights/${date}${query}`, headers: who.headers, payload: { kind } });
}

export function takeNightBack(h: Harness, who: Someone, date: string): Promise<Injected> {
  return h.request({ method: 'DELETE', url: `/v1/big-nights/${date}`, headers: who.headers });
}

/** Who is in on each day, as "date: names". */
export const namesByDay = (view: WeekView): string[] =>
  view.together.map((day) => `${day.date}: ${day.members.map((one) => one.member.displayName).join(', ')}`);
