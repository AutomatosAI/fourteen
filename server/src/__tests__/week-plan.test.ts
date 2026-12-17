// The week plan (docs/api.md, "The week plan"), on the real schema: the week suggested, kept whole,
// read with the group's, a day taken out; today's and tomorrow's days plans at once, a later day
// waiting for noon the day before; the one `week_planned` line; who sees whose days; what leaving takes.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { dropDay, keptWeek, namesByDay, on, propose, putWeek, ROOMY, tellNight, three, weekOf, ANA, BOB, SAM } from './support/ahead.js';
import { block, leave, memberIdOf, pushedTo, putSharing, timeline } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { consented, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { checkIn, getJson, joinsNow, setClock, setTargets } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

// The clock starts on Tuesday 12 January 2027, at 10:00 in Lisbon.
const WEEK = '2027-01-11';
const NEXT = '2027-01-18';
const [TUE, WED, THU, FRI] = ['2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15'] as const;
const TRAINING = 'Sam is training tomorrow. Are you in?';

const count = async (sql: string): Promise<number> => (await db.query(sql)).rows.length;
const waiting = (): Promise<number> => count('SELECT 1 FROM week_plans');
const plansMade = (): Promise<number> => count("SELECT 1 FROM chat_events WHERE type = 'plan' AND removed_at IS NULL");
const plansTold = (h: Harness, token: string): string[] => pushedTo(h, token).filter((body) => body.includes('training tomorrow'));
const linesOf = async (h: Harness, who: Someone, type: string) => (await timeline(h, who)).items.filter((item) => item.type === type);

async function jobsAt(h: Harness, iso: string): Promise<void> {
  setClock(h, iso);
  await h.jobs();
  await h.idle();
}

describe('POST /v1/week-plan/proposal', () => {
  it('goes by the person’s own sessions, target and told nights, and keeps nothing', async () => {
    const h = await harness(db, ROOMY);
    const { sam } = await three(h, '2027-01-06T10:00:00Z');
    expect((await setTargets(h, sam, { sessionsAWeek: 1, dry: true })).statusCode).toBe(200);
    expect((await checkIn(h, sam, { startedAt: '2027-01-06T07:00:00Z', minutes: 30, type: 'run', source: 'manual' })).statusCode).toBe(201);
    setClock(h, '2027-01-17T19:00:00Z');
    const days = async (payload: object) => (await propose(h, sam, { week: NEXT, ...payload })).json<{ week: string; days: object[] }>();
    expect(await days({})).toEqual({ week: NEXT, days: [on('2027-01-20', 'morning')] });
    expect((await days({ avoid: ['2027-01-19'] })).days).toEqual([on('2027-01-20', 'midday')]);
    expect((await tellNight(h, sam, '2027-01-19')).statusCode).toBe(204);
    expect((await days({})).days).toEqual([on('2027-01-20', 'midday')]);
    expect((await weekOf(h, sam, NEXT)).days).toEqual([]);
    expect(await waiting()).toBe(0);
  });

  it('works in a group with no season begun and no history, and needs no newer wording', async () => {
    const h = await harness(db, ROOMY);
    const { sam } = await three(h, '2026-12-14T10:00:00Z');
    const fresh = await joinsNow(h, sam, 'Cal');
    const answer = await propose(h, fresh, { week: '2026-12-14', avoid: [] });
    expect(answer.statusCode).toBe(200);
    expect(answer.json<{ days: unknown[] }>().days.length).toBeGreaterThan(0);
  });

  it('refuses a day that is no Monday, a week it does not plan, and a night outside the week', async () => {
    const h = await harness(db, ROOMY);
    const { sam } = await three(h);
    for (const payload of [
      {},
      { week: TUE },
      { week: '2027-01-04' },
      { week: '2027-01-25' },
      { week: WEEK, avoid: ['2027-01-18'] },
      { week: WEEK, avoid: ['2027-01-09'] },
      { week: WEEK, drinks: 3 },
    ]) {
      expect(errorOf(await propose(h, sam, payload)).code).toBe('invalid_request');
    }
    expect((await propose(h, sam, { week: WEEK, avoid: ['2027-01-10', '2027-01-17'] })).statusCode).toBe(200);
  });
});

describe('PUT /v1/week-plan', () => {
  it('makes today and tomorrow plans at once, keeps the rest waiting, and says it once', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    const days = [on(TUE, 'evening', 'run'), on(WED, 'morning'), on(FRI, 'midday', 'swim')];
    expect(await keptWeek(h, sam, WEEK, [...days].reverse())).toEqual(days);
    await h.idle();
    expect(await plansMade()).toBe(2);
    expect(await waiting()).toBe(1);
    expect(h.expo.sent.map((message) => message.body)).toEqual([TRAINING, TRAINING]);
    const [line, ...more] = await linesOf(h, bob, 'week_planned');
    expect(more).toEqual([]);
    expect(line?.data).toEqual({
      member: { memberId: await memberIdOf(h, sam), displayName: 'Sam', you: false },
      week: WEEK,
      cheers: { count: 0, you: false, by: [] },
    });
    const today = await getJson<{ plans: { today: unknown[]; tomorrow: unknown[] } }>(h, bob, '/v1/today');
    expect([today.plans.today.length, today.plans.tomorrow.length]).toEqual([1, 1]);
    expect(h.logs.join('\n')).not.toMatch(/2027-01-15|midday|swim/);
  });

  it('kept twice changes nothing and tells nobody again', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    const days = [on(WED), on(FRI)];
    await keptWeek(h, sam, WEEK, days);
    await h.idle();
    const page = await timeline(h, bob);
    const sent = h.expo.sent.length;
    expect(await keptWeek(h, sam, WEEK, days)).toEqual(days);
    await h.idle();
    expect(h.expo.sent).toHaveLength(sent);
    const poll = await timeline(h, bob, `?after=${page.after ?? ''}`);
    expect([poll.items, poll.gone]).toEqual([[], []]);
    await Promise.all([putWeek(h, sam, WEEK, days), putWeek(h, sam, WEEK, days)]);
    expect(await linesOf(h, bob, 'week_planned')).toHaveLength(1);
    expect(await waiting()).toBe(1);
  });

  it('is the whole week from today on: what it leaves out goes, a day gone by stays', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h, '2027-01-11T10:00:00Z');
    await keptWeek(h, sam, WEEK, [on('2027-01-11'), on(TUE), on(FRI)]);
    setClock(h, '2027-01-12T10:00:00Z');
    const days = [on(WED, 'morning', 'yoga'), on(FRI, 'midday')];
    expect(await keptWeek(h, sam, WEEK, days)).toEqual(days);
    const plans = (await linesOf(h, bob, 'plan')).map((item) => item.data?.date);
    expect(plans.sort()).toEqual(['2027-01-11', WED]);
    expect(await linesOf(h, bob, 'week_planned')).toHaveLength(1);
  });

  it('takes the week back with its line when nothing of it is left, and brings the same line back', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    await keptWeek(h, sam, WEEK, [on(WED), on(FRI)]);
    const [line] = await linesOf(h, bob, 'week_planned');
    const page = await timeline(h, bob);
    expect(await keptWeek(h, sam, WEEK, [])).toEqual([]);
    expect((await timeline(h, bob, `?after=${page.after ?? ''}`)).gone).toHaveLength(2);
    await keptWeek(h, sam, WEEK, [on(THU)]);
    expect((await linesOf(h, bob, 'week_planned')).map((item) => item.id)).toEqual([line?.id]);
  });

  it('takes a plan already made by a tap into the week, and sits beside a day trained', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    expect((await checkIn(h, sam, { startedAt: '2027-01-12T07:00:00Z', minutes: 30, type: 'run', source: 'manual' })).statusCode).toBe(201);
    await h.request({ method: 'PUT', url: `/v1/plans/${WED}`, headers: sam.headers, payload: { part: 'evening', type: 'run' } });
    await h.idle();
    const proposed = (await propose(h, sam, { week: WEEK })).json<{ days: { date: string }[] }>().days;
    expect(proposed[0]).toEqual(on(WED, 'evening', 'run'));
    expect(proposed.map((day) => day.date)).not.toContain(TUE);
    expect(await keptWeek(h, sam, WEEK, [on(TUE), on(WED, 'midday')])).toEqual([on(TUE), on(WED, 'midday')]);
    await h.idle();
    expect(plansTold(h, BOB)).toEqual([TRAINING]);
    expect(await linesOf(h, bob, 'plan')).toHaveLength(2);
    expect(await linesOf(h, bob, 'check_in')).toHaveLength(1);
  });

  it('needs the wording that names it: 403 more_consent_required, with nothing kept, and the rest open', async () => {
    const h = await harness(db, ROOMY);
    const { sam } = await three(h);
    const cal = await joinsNow(h, sam, 'Cal');
    for (const days of [[on(WED)], []]) {
      const refused = await putWeek(h, cal, WEEK, days);
      expect([refused.statusCode, errorOf(refused).code]).toEqual([403, 'more_consent_required']);
    }
    expect((await plansMade()) + (await waiting())).toBe(0);
    expect((await weekOf(h, cal, WEEK)).days).toEqual([]);
    expect((await dropDay(h, cal, WED)).statusCode).toBe(204);
  });

  it('refuses a week that is not whole, real and open, and keeps nothing of it', async () => {
    const h = await harness(db, ROOMY);
    const { sam } = await three(h);
    const refusal = async (week: string, days: readonly object[]): Promise<string> => errorOf(await putWeek(h, sam, week, days)).code;
    expect(await refusal(TUE, [])).toBe('invalid_request');
    expect(await refusal('2027-01-25', [])).toBe('invalid_request');
    expect(await refusal(WEEK, [on('2027-01-18')])).toBe('invalid_request');
    expect(await refusal(WEEK, [on(WED), on(WED, 'morning')])).toBe('invalid_request');
    expect(await refusal(WEEK, [on(WED, 'night')])).toBe('invalid_request');
    expect(await refusal(WEEK, [{ ...on(WED), minutes: 30 }])).toBe('invalid_request');
    expect(await refusal(WEEK, [on(WED), on('2027-01-11')])).toBe('day_closed');
    expect((await plansMade()) + (await waiting())).toBe(0);
    expect(errorOf(await putWeek(h, await consented(h, 'Dee'), WEEK, [])).code).toBe('more_consent_required');
    expect(await keptWeek(h, sam, WEEK, [{ date: WED, part: 'evening' }])).toEqual([on(WED)]);
  });

  it('works before a season has begun', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h, '2026-12-14T10:00:00Z');
    await keptWeek(h, sam, '2026-12-14', [on('2026-12-14'), on('2026-12-18')]);
    expect(namesByDay(await weekOf(h, bob, '2026-12-14'))).toEqual(['2026-12-14: Sam', '2026-12-18: Sam']);
  });
});

describe('a day waiting', () => {
  it('becomes a plan at noon the day before, with the push a plan makes, once however often the job runs', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    await keptWeek(h, sam, WEEK, [on(FRI, 'evening', 'run')]);
    await jobsAt(h, '2027-01-14T11:59:00Z');
    expect([await plansMade(), await waiting()]).toEqual([0, 1]);
    setClock(h, '2027-01-14T12:00:00Z');
    await Promise.all([h.jobs(), h.jobs()]);
    await h.jobs();
    await h.idle();
    expect([await plansMade(), await waiting()]).toEqual([1, 0]);
    expect([SAM, BOB, ANA].map((token) => plansTold(h, token))).toEqual([[], [TRAINING], [TRAINING]]);
    const [plan] = await linesOf(h, bob, 'plan');
    expect(plan?.data).toMatchObject({ date: FRI, part: 'evening', type: 'run' });
    expect((await weekOf(h, sam, WEEK)).days).toEqual([on(FRI, 'evening', 'run')]);
  });

  it('run late, becomes today’s plan with no push, and one gone by is deleted', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    await keptWeek(h, sam, WEEK, [on(THU), on(FRI)]);
    await jobsAt(h, '2027-01-15T09:00:00Z');
    expect((await linesOf(h, bob, 'plan')).map((item) => item.data?.date)).toEqual([FRI]);
    expect(await waiting()).toBe(0);
    expect(plansTold(h, BOB)).toEqual([]);
  });

  it('taken out before noon never comes back, and nor does a plan taken back', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    await keptWeek(h, sam, WEEK, [on(WED), on(THU), on(FRI)]);
    await h.idle();
    expect((await dropDay(h, sam, THU)).statusCode).toBe(204);
    expect((await dropDay(h, sam, WED)).statusCode).toBe(204);
    await jobsAt(h, '2027-01-13T12:00:00Z');
    expect(await linesOf(h, bob, 'plan')).toEqual([]);
    expect((await weekOf(h, sam, WEEK)).days).toEqual([on(FRI)]);
    expect(await linesOf(h, bob, 'week_planned')).toHaveLength(1);
    expect((await dropDay(h, sam, FRI)).statusCode).toBe(204);
    expect((await dropDay(h, sam, FRI)).statusCode).toBe(204);
    expect(await linesOf(h, bob, 'week_planned')).toEqual([]);
    expect(errorOf(await dropDay(h, sam, TUE)).code).toBe('day_closed');
  });

  it('changed by a tap on Today’s plans is that plan, and noon makes no second one', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    await keptWeek(h, sam, WEEK, [on(FRI)]);
    setClock(h, '2027-01-14T09:00:00Z');
    const tapped = { method: 'PUT' as const, url: `/v1/plans/${FRI}`, headers: sam.headers, payload: { part: 'midday', type: 'swim' } };
    expect((await h.request(tapped)).statusCode).toBe(204);
    await jobsAt(h, '2027-01-14T12:00:00Z');
    expect((await linesOf(h, bob, 'plan')).map((item) => item.data?.part)).toEqual(['midday']);
    expect(plansTold(h, BOB)).toEqual([TRAINING]);
  });

  it('is not pushed for one who keeps check-ins to themselves, nor to one who stepped back', async () => {
    const h = await harness(db, ROOMY);
    const { sam, ana, bob } = await three(h);
    await putSharing(h, ana, { checkIns: false, dryDays: true, tellOnCheckIn: true });
    await putSharing(h, bob, { checkIns: true, dryDays: true, tellOnCheckIn: true, steppedBack: true });
    await keptWeek(h, ana, WEEK, [on(FRI)]);
    await jobsAt(h, '2027-01-14T12:00:00Z');
    expect(await plansMade()).toBe(1);
    expect(h.expo.sent.filter((message) => message.body.includes('training tomorrow'))).toEqual([]);
    await keptWeek(h, sam, WEEK, [on(FRI)]);
    await h.idle();
    expect([plansTold(h, ANA), plansTold(h, BOB)]).toEqual([[TRAINING], []]);
  });
});

describe('GET /v1/week-plan', () => {
  it('shows who is in on each day, plans and days waiting alike, the same for every member', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h);
    await keptWeek(h, sam, WEEK, [on(WED, 'evening', 'run'), on(FRI)]);
    await keptWeek(h, ana, WEEK, [on(FRI, 'morning')]);
    await h.request({ method: 'PUT', url: `/v1/plans/${WED}`, headers: bob.headers, payload: { part: 'evening', type: null } });
    for (const who of [sam, bob, ana]) expect(namesByDay(await weekOf(h, who, WEEK))).toEqual([`${WED}: Sam, Bob`, `${FRI}: Sam, Ana`]);
    const view = await weekOf(h, ana, WEEK);
    expect(view.together[1]?.members).toEqual([
      { member: { memberId: await memberIdOf(h, sam), displayName: 'Sam', you: false }, part: 'evening', type: null },
      { member: { memberId: await memberIdOf(h, ana), displayName: 'Ana', you: true }, part: 'morning', type: null },
    ]);
    expect(view.days).toEqual([on(FRI, 'morning')]);
    expect((await weekOf(h, bob, NEXT)).together).toEqual([]);
    for (const query of ['', '?week=2027-01-04', '?week=2027-01-25', `?week=${WED}`, `?week=${WEEK}&days=1`]) {
      expect(errorOf(await h.request({ method: 'GET', url: `/v1/week-plan${query}`, headers: bob.headers })).code).toBe('invalid_request');
    }
  });

  it('leaves out one who keeps check-ins private or stepped back, line and days, with nothing said', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h);
    await keptWeek(h, sam, WEEK, [on(FRI)]);
    await keptWeek(h, ana, WEEK, [on(FRI), on(WED)]);
    for (const sharing of [
      { checkIns: false, dryDays: true, tellOnCheckIn: true },
      { checkIns: true, dryDays: true, tellOnCheckIn: true, steppedBack: true },
    ]) {
      await putSharing(h, ana, sharing);
      const view = await weekOf(h, bob, WEEK);
      expect(namesByDay(view)).toEqual([`${FRI}: Sam`]);
      expect(JSON.stringify(view)).not.toMatch(/private|hidden|Ana/);
      expect(await linesOf(h, bob, 'week_planned')).toHaveLength(1);
      expect(namesByDay(await weekOf(h, ana, WEEK))).toEqual([`${WED}: Ana`, `${FRI}: Sam, Ana`]);
      await putSharing(h, ana, { checkIns: true, dryDays: true, tellOnCheckIn: true, steppedBack: false });
    }
  });

  it('leaves out a block either way', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h);
    for (const who of [sam, bob, ana]) await keptWeek(h, who, WEEK, [on(FRI)]);
    await block(h, sam, await memberIdOf(h, ana));
    expect(namesByDay(await weekOf(h, sam, WEEK))).toEqual([`${FRI}: Sam, Bob`]);
    expect(namesByDay(await weekOf(h, ana, WEEK))).toEqual([`${FRI}: Bob, Ana`]);
    expect(namesByDay(await weekOf(h, bob, WEEK))).toEqual([`${FRI}: Sam, Bob, Ana`]);
    expect(await linesOf(h, ana, 'week_planned')).toHaveLength(2);
  });
});

describe('leaving the group', () => {
  it('takes the week plan, the told nights and their lines with it', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    await keptWeek(h, bob, WEEK, [on(WED), on(FRI)]);
    expect((await tellNight(h, bob, FRI)).statusCode).toBe(204);
    expect((await leave(h, bob)).statusCode).toBe(204);
    await h.idle();
    expect([await waiting(), await count('SELECT 1 FROM big_nights')]).toEqual([0, 0]);
    for (const type of ['week_planned', 'big_night', 'plan']) expect(await linesOf(h, sam, type)).toEqual([]);
    expect((await weekOf(h, sam, WEEK)).together).toEqual([]);
    expect(errorOf(await putWeek(h, bob, WEEK, [on(FRI)])).code).toBe('no_group');
  });
});
