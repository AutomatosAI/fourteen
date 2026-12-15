// Plans (docs/api.md, "Plans"): who is in today and tomorrow, one a person a day, changed in place;
// only today and tomorrow on the group's clock; Today's `plans`; the `plan` line; the push for a
// day's first plan only; sharing and blocks; no season needed; deleted after seven days.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { block, memberIdOf, pushedTo, putSharing, putToken, timeline, tokenFor } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { getJson, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

type Three = Readonly<{ sam: Someone; bob: Someone; ana: Someone }>;
type Plan = Readonly<{ member: { memberId: string; displayName: string; you: boolean }; part: string; type: string | null }>;
type Plans = Readonly<{ today: Plan[]; tomorrow: Plan[] }>;

const [SAM, BOB, ANA] = ['sam', 'bob', 'ana'].map(tokenFor) as [string, string, string];
const TUNING = { tuning: { writeBurst: 200 } };
const TODAY = '2027-01-12';
const TOMORROW = '2027-01-13';

/** Sam, Bob and Ana in Sunday League (Lisbon) at `at`, each with a token. */
async function three(h: Harness, at = '2027-01-12T10:00:00Z'): Promise<Three> {
  setClock(h, at);
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  const ana = await joinsNow(h, sam, 'Ana');
  for (const [who, token] of [[sam, SAM], [bob, BOB], [ana, ANA]] as const) expect((await putToken(h, who, token)).statusCode).toBe(204);
  return { sam, bob, ana };
}

const plan = (h: Harness, who: Someone, date: string, payload: object = { part: 'evening', type: 'run' }) =>
  h.request({ method: 'PUT', url: `/v1/plans/${date}`, headers: who.headers, payload });

const plansOf = async (h: Harness, who: Someone): Promise<Plans> => (await getJson<{ plans: Plans }>(h, who, '/v1/today')).plans;

describe('a plan', () => {
  it('is for today or tomorrow on the group’s clock, and shows in Today and as a line', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob } = await three(h);
    expect((await plan(h, sam, TOMORROW)).statusCode).toBe(204);
    expect((await plan(h, bob, TODAY, { part: 'midday', type: null })).statusCode).toBe(204);
    const samRef = { memberId: await memberIdOf(h, sam), displayName: 'Sam' };
    expect(await plansOf(h, bob)).toEqual({
      today: [{ member: { memberId: await memberIdOf(h, bob), displayName: 'Bob', you: true }, part: 'midday', type: null }],
      tomorrow: [{ member: { ...samRef, you: false }, part: 'evening', type: 'run' }],
    });
    const line = (await timeline(h, bob)).items.find((item) => item.type === 'plan' && item.data?.date === TOMORROW);
    expect(line?.data).toEqual({
      member: { ...samRef, you: false },
      date: TOMORROW,
      part: 'evening',
      type: 'run',
      cheers: { count: 0, you: false, by: [] },
    });
    for (const date of ['2027-01-11', '2027-01-14']) expect(errorOf(await plan(h, sam, date)).code).toBe('day_closed');
    expect(errorOf(await plan(h, sam, '2027-02-30')).code).toBe('invalid_request');
    expect(errorOf(await plan(h, sam, TODAY, { part: 'night', type: null })).code).toBe('invalid_request');
    expect(errorOf(await plan(h, sam, TODAY, { part: 'evening', type: 'run', minutes: 30 })).code).toBe('invalid_request');
  });

  it('works with no season running', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob } = await three(h, '2026-12-14T10:00:00Z');
    expect((await plan(h, sam, '2026-12-15')).statusCode).toBe(204);
    expect((await plansOf(h, bob)).tomorrow).toHaveLength(1);
  });

  it('changes in place, saying nothing to anyone; the next poll sees it; taken back, it goes', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob } = await three(h);
    await plan(h, sam, TOMORROW);
    await h.idle();
    const page = await timeline(h, bob);
    const before = h.expo.sent.length;
    expect((await plan(h, sam, TOMORROW, { part: 'morning', type: 'swim' })).statusCode).toBe(204);
    await h.idle();
    expect(h.expo.sent).toHaveLength(before);
    const poll = await timeline(h, bob, `?after=${page.after ?? ''}`);
    expect(poll.items.filter((item) => item.type === 'plan').map((item) => item.data?.part)).toEqual(['morning']);
    expect((await db.query("SELECT 1 FROM chat_events WHERE type = 'plan'")).rows).toHaveLength(1);
    expect((await h.request({ method: 'DELETE', url: `/v1/plans/${TOMORROW}`, headers: sam.headers })).statusCode).toBe(204);
    expect((await plansOf(h, bob)).tomorrow).toEqual([]);
    const gone = await timeline(h, bob, `?after=${poll.after ?? ''}`);
    expect(gone.gone).toHaveLength(1);
  });

  it('is pushed to the others for the first plan of tomorrow only', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob } = await three(h);
    await plan(h, bob, TODAY);
    await h.idle();
    expect(h.expo.sent).toHaveLength(0);
    await plan(h, sam, TOMORROW);
    await h.idle();
    expect(pushedTo(h, BOB)).toEqual(['Sam is training tomorrow. Are you in?']);
    expect(pushedTo(h, ANA)).toEqual(['Sam is training tomorrow. Are you in?']);
    expect(pushedTo(h, SAM)).toEqual([]);
    await plan(h, bob, TOMORROW);
    await h.request({ method: 'DELETE', url: `/v1/plans/${TOMORROW}`, headers: sam.headers });
    await plan(h, sam, TOMORROW);
    await h.idle();
    expect(h.expo.sent).toHaveLength(2);
    expect(h.logs.join('\n')).not.toContain('training tomorrow');
  });

  it('of one who keeps check-ins to themselves shows to nobody else and is not pushed', async () => {
    const h = await harness(db, TUNING);
    const { sam, ana } = await three(h);
    await putSharing(h, ana, { checkIns: false, dryDays: true, tellOnCheckIn: true });
    await plan(h, ana, TOMORROW);
    await h.idle();
    expect(h.expo.sent).toHaveLength(0);
    expect((await plansOf(h, sam)).tomorrow).toEqual([]);
    expect((await plansOf(h, ana)).tomorrow).toHaveLength(1);
    expect((await timeline(h, sam)).items.filter((item) => item.type === 'plan')).toEqual([]);
    await plan(h, sam, TOMORROW);
    await h.idle();
    expect(pushedTo(h, ANA)).toEqual(['Sam is training tomorrow. Are you in?']);
  });

  it('shows to nobody blocked either way, and is not pushed to them', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob, ana } = await three(h);
    await block(h, sam, await memberIdOf(h, ana));
    await plan(h, sam, TOMORROW);
    await h.idle();
    expect(pushedTo(h, ANA)).toEqual([]);
    expect(pushedTo(h, BOB)).toHaveLength(1);
    expect((await plansOf(h, ana)).tomorrow).toEqual([]);
    await plan(h, ana, TOMORROW);
    expect((await plansOf(h, sam)).tomorrow.map((one) => one.member.displayName)).toEqual(['Sam']);
    expect((await plansOf(h, bob)).tomorrow).toHaveLength(2);
  });
});

describe('old plans', () => {
  it('are deleted after seven days: the line goes, as a removed line with nothing in it', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob } = await three(h);
    await plan(h, sam, TOMORROW);
    const page = await timeline(h, bob);
    setClock(h, '2027-01-20T10:00:00Z');
    await h.jobs();
    expect((await db.query("SELECT 1 FROM chat_events WHERE type = 'plan'")).rows).toHaveLength(1);
    setClock(h, '2027-01-21T10:00:00Z');
    await h.jobs();
    expect((await db.query("SELECT 1 FROM chat_events WHERE type = 'plan'")).rows).toHaveLength(0);
    const kept = await db.query("SELECT member_id, day, data FROM chat_events WHERE type = 'left' AND removed_at IS NOT NULL");
    expect(kept.rows).toEqual([{ member_id: null, day: null, data: {} }]);
    expect((await timeline(h, bob, `?after=${page.after ?? ''}`)).gone).toHaveLength(1);
    expect(h.logs.join('\n')).toContain('"event":"plans.deleted"');
  });
});
