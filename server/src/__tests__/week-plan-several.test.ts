// The week plan of a person in more than one group (docs/api.md, "The week plan" and "More than one
// group"), on two clocks: Lisbon's, and Madrid's an hour ahead of it.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { pushedTo, putToken, tokenFor } from './support/actions.js';
import { keptWeek, namesByDay, on, propose, putWeek, ROOMY, weekOf } from './support/ahead.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { agreedToMore, consented, inviteCodeIn, joined, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { setClock } from './support/season.js';
import { call, inGroup, twoGroups, type TwoGroups } from './support/several.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const WEEK = '2027-01-11';
const [WED, FRI] = ['2027-01-13', '2027-01-15'] as const;
const TRAINING = 'Ana is training tomorrow. Are you in?';
const [SAM, CAT, BOB] = ['sam', 'cat', 'bob'].map(tokenFor) as [string, string, string];

/** The two groups, with Bob in both too, and tokens for the three who may be told of Ana. */
async function withBob(h: Harness): Promise<TwoGroups & { bob: Someone }> {
  setClock(h, '2027-01-12T10:00:00Z');
  const groups = await twoGroups(h);
  const bob = await consented(h, 'Bob');
  for (const group of [groups.lisbon, groups.madrid]) await joined(h, bob, inviteCodeIn(group));
  for (const [who, token] of [[groups.sam, SAM], [groups.cat, CAT], [bob, BOB]] as const) await putToken(h, who, token);
  await agreedToMore(h, groups.ana);
  return { ...groups, bob };
}

const told = (h: Harness): string[][] => [SAM, CAT, BOB].map((token) => pushedTo(h, token).filter((body) => body === TRAINING));
const named = (group: Readonly<{ id: string }>): string => `&group=${group.id}`;

async function jobsAt(h: Harness, iso: string): Promise<void> {
  setClock(h, iso);
  await h.jobs();
  await h.idle();
}

describe('a week kept in every group', () => {
  it('shows in each, and tells a person in both of them once', async () => {
    const h = await harness(db, ROOMY);
    const { sam, cat, ana, madrid } = await withBob(h);
    expect(await keptWeek(h, ana, WEEK, [on(WED), on(FRI)])).toEqual([on(WED), on(FRI)]);
    await h.idle();
    for (const who of [sam, cat]) expect(namesByDay(await weekOf(h, who, WEEK))).toEqual([`${WED}: Ana`, `${FRI}: Ana`]);
    expect((await weekOf(h, ana, WEEK, named(madrid))).days).toEqual([on(WED), on(FRI)]);
    expect(told(h)).toEqual([[TRAINING], [TRAINING], [TRAINING]]);
  });

  it('turns at each group’s own noon, and one told by the first noon is not told by the second', async () => {
    const h = await harness(db, ROOMY);
    const { ana } = await withBob(h);
    await keptWeek(h, ana, WEEK, [on(FRI)]);
    await jobsAt(h, '2027-01-14T11:00:00Z');
    expect(told(h)).toEqual([[], [TRAINING], [TRAINING]]);
    expect((await db.query('SELECT 1 FROM week_plans')).rows).toHaveLength(1);
    await jobsAt(h, '2027-01-14T12:00:00Z');
    await jobsAt(h, '2027-01-14T12:01:00Z');
    expect(told(h)).toEqual([[TRAINING], [TRAINING], [TRAINING]]);
    expect((await db.query('SELECT 1 FROM week_plans')).rows).toEqual([]);
  });

  it('goes to the groups that plan that week on their own clock', async () => {
    const h = await harness(db, ROOMY);
    const { sam, cat, ana, lisbon, madrid } = await withBob(h);
    setClock(h, '2027-01-17T23:30:00Z'); // Sunday in Lisbon, Monday 18 in Madrid
    expect(await keptWeek(h, ana, WEEK, [on('2027-01-17')], `?group=${madrid.id}`)).toEqual([on('2027-01-17')]);
    expect(namesByDay(await weekOf(h, sam, WEEK))).toEqual(['2027-01-17: Ana']);
    expect((await keptWeek(h, ana, '2027-01-25', [on('2027-01-27')])).map((day) => day.date)).toEqual(['2027-01-27']);
    expect(namesByDay(await weekOf(h, cat, '2027-01-25'))).toEqual(['2027-01-27: Ana']);
    const inLisbon = await call(h, ana, 'GET', `/v1/week-plan?week=2027-01-25&group=${lisbon.id}`);
    expect(errorOf(inLisbon).code).toBe('invalid_request');
    expect(errorOf(await putWeek(h, ana, '2027-02-01', [])).code).toBe('invalid_request');
    expect(errorOf(await propose(h, ana, { week: '2027-01-18' })).code).toBe('group_needed');
    expect((await propose(h, ana, { week: '2027-01-25' }, `?group=${madrid.id}`)).statusCode).toBe(200);
  });

  it('comes along to no group joined later, and is there once kept again', async () => {
    const h = await harness(db, ROOMY);
    setClock(h, '2027-01-12T10:00:00Z');
    const { sam, cat, lisbon, madrid } = await twoGroups(h);
    const dee = await consented(h, 'Dee');
    await joined(h, dee, inviteCodeIn(lisbon));
    await agreedToMore(h, dee);
    await keptWeek(h, dee, WEEK, [on(FRI)]);
    setClock(h, '2027-01-12T11:00:00Z');
    await joined(h, dee, inviteCodeIn(madrid));
    expect((await weekOf(h, cat, WEEK)).together).toEqual([]);
    expect((await weekOf(h, dee, WEEK, named(madrid))).days).toEqual([on(FRI)]);
    await keptWeek(h, dee, WEEK, [on(FRI)]);
    expect(namesByDay(await weekOf(h, cat, WEEK))).toEqual([`${FRI}: Dee`]);
    expect((await call(h, dee, 'POST', inGroup('/v1/groups/current/leave', lisbon))).statusCode).toBe(204);
    expect((await weekOf(h, sam, WEEK)).together).toEqual([]);
    expect((await weekOf(h, dee, WEEK)).days).toEqual([on(FRI)]);
  });
});
