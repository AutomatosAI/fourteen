// The week plan's calls and answers (api.ts, schemas.ts; docs/api.md, The week plan): the bodies sent
// are the week whole, a suggestion carries dates and nothing else, "Me too" sends back the plans the
// server holds, the person's own days are read strictly and the group's leanly, and what a refusal says.

import { describe, expect, it } from 'vitest';

import { ApiError } from '../../api/errors';
import { scopedClient } from '../../group/scoped-client';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { addDay, askProposal, dropDays, keepWeekPlan, readWeekPlan } from '../api';
import { weekRefusalWords } from '../refusals';
import { WeekPlanSchema } from '../schemas';
import { WEEK_PLAN_COPY } from '../strings';
import { day, MONDAY, PLAN_BODY, THREE } from './fixtures';

const KEPT = { week: MONDAY, days: THREE };

describe('the calls', () => {
  it('asks for a suggestion with the week and dates to avoid, and nothing of what they are', async () => {
    const server = fakeServer({ 'POST /v1/week-plan/proposal': { status: 200, body: KEPT } });
    expect(await askProposal(server.client, MONDAY, ['2027-01-22'])).toEqual(KEPT);
    expect(server.bodies()).toEqual([{ week: MONDAY, avoid: ['2027-01-22'] }]);
  });

  it('keeps the whole week, each day with its date, part and type only', async () => {
    const server = fakeServer({ 'PUT /v1/week-plan': { status: 200, body: KEPT } });
    const extra = { ...day('2027-01-20'), note: 'no' };
    await keepWeekPlan(server.client, MONDAY, [extra]);
    await keepWeekPlan(server.client, MONDAY, []);
    expect(server.bodies()).toEqual([
      { week: MONDAY, days: [{ date: '2027-01-20', part: 'evening', type: null }] },
      { week: MONDAY, days: [] },
    ]);
  });

  it('“Me too” reads the week first, and sends back every plan the server holds', async () => {
    const server = fakeServer({
      'GET /v1/week-plan': { status: 200, body: PLAN_BODY },
      'PUT /v1/week-plan': { status: 200, body: KEPT },
    });
    await addDay(server.client, MONDAY, day('2027-01-19', 'morning'));
    expect(server.calls()).toEqual(['GET /v1/week-plan', 'PUT /v1/week-plan']);
    expect(server.bodies()[1]).toEqual({
      week: MONDAY,
      days: [
        { date: '2027-01-19', part: 'morning', type: null },
        { date: '2027-01-20', part: 'evening', type: 'run' },
      ],
    });
  });

  it('“Me too” on a day the person is in already leaves it as they have it', async () => {
    const server = fakeServer({
      'GET /v1/week-plan': { status: 200, body: PLAN_BODY },
      'PUT /v1/week-plan': { status: 200, body: KEPT },
    });
    await addDay(server.client, MONDAY, day('2027-01-20', 'morning'));
    expect(server.bodies()[1]).toEqual({ week: MONDAY, days: PLAN_BODY.days });
  });

  it('takes days out one by one, with no body and no group', async () => {
    const server = fakeServer({
      'DELETE /v1/week-plan/days/2027-01-20': { status: 204 },
      'DELETE /v1/week-plan/days/2027-01-23': { status: 204 },
    });
    const aimed = scopedClient(server.client, { id: 'g-2', send: true });
    await dropDays(aimed, ['2027-01-20', '2027-01-23']);
    expect(server.calls()).toEqual([
      'DELETE /v1/week-plan/days/2027-01-20',
      'DELETE /v1/week-plan/days/2027-01-23',
    ]);
    expect(server.bodies()).toEqual([undefined, undefined]);
  });

  it('refuses what the server refuses, for the screen to say', async () => {
    const server = fakeServer({ 'PUT /v1/week-plan': refused(403, 'more_consent_required') });
    await expect(keepWeekPlan(server.client, MONDAY, THREE)).rejects.toMatchObject({
      code: 'more_consent_required',
    });
  });
});

describe('the answers', () => {
  it('reads the person’s days and the group’s', async () => {
    const server = fakeServer({ 'GET /v1/week-plan': { status: 200, body: PLAN_BODY } });
    expect(await readWeekPlan(server.client, MONDAY)).toEqual(PLAN_BODY);
  });

  it('fails on a day of the person’s own it cannot read: keeping would take it away', () => {
    const days = [{ date: '2027-01-20', part: 'midnight', type: null }];
    expect(WeekPlanSchema.safeParse({ ...PLAN_BODY, days }).success).toBe(false);
  });

  it('reads a type it does not know as none', () => {
    const days = [{ date: '2027-01-20', part: 'evening', type: 'curling' }];
    expect(WeekPlanSchema.parse({ ...PLAN_BODY, days }).days[0]?.type).toBeNull();
  });

  it('leaves out a member’s row it cannot read, and a day with nobody left', () => {
    const together = [
      { date: '2027-01-19', members: [{ member: { memberId: '' }, part: 'morning' }] },
      { date: '2027-01-20', members: [...PLAN_BODY.together[1]!.members, 'nonsense'] },
      'nonsense',
    ];
    const read = WeekPlanSchema.parse({ ...PLAN_BODY, together }).together;
    expect(read.map((each) => each.date)).toEqual(['2027-01-20']);
    expect(read[0]?.members).toHaveLength(2);
  });
});

describe('a refused change', () => {
  const error = (status: number, code: string) => new ApiError('conflict', { status, code });

  it('says a day has gone, or the week cannot be planned now', () => {
    expect(weekRefusalWords(error(409, 'day_closed'))).toBe(WEEK_PLAN_COPY.dayClosed);
    expect(weekRefusalWords(error(400, 'invalid_request'))).toBe(WEEK_PLAN_COPY.weekClosed);
  });

  it('says anything else in the taxonomy’s words', () => {
    expect(weekRefusalWords(new Error('x'))).not.toBe(WEEK_PLAN_COPY.weekClosed);
  });
});
