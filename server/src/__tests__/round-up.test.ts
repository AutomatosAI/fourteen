// The Sunday round-up and the crown lines, run as the job runs them with the clock as an argument:
// due from 19:00 on the week's last day until it is final; claimed once however many jobs race;
// the ask to Auto tried once more 30 minutes later when Automatos is down, then never; a person who
// has not agreed to the current wording left out of the table and Auto's words; no figure in them.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { json } from '../automatos/__tests__/support/fake-core.js';
import { rowsAllowed } from '../chat/round-up.js';
import { ROUND_UP_INSTRUCTION } from '../chat/words.js';
import { leave, putSharing } from './support/actions.js';
import { harness, TEST_AGENTS, type Harness } from './support/harness.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { checkIn, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

type Line = { type: string; week_monday: string; data: Record<string, unknown> };

async function lines(type: string): Promise<Line[]> {
  const result = await db.query("SELECT type, week_monday::text AS week_monday, data FROM chat_events WHERE type = $1 ORDER BY seq", [type]);
  return result.rows as Line[];
}

const agentPosts = (h: Harness) => h.core.calls().filter((call) => call.url.endsWith('/agent-posts'));

/** Sam, Bob and Ana in a January group from Monday 4th; each trains on the 4th and 5th. */
async function week(h: Harness): Promise<{ sam: Someone; bob: Someone; ana: Someone; groupId: string }> {
  setClock(h, '2027-01-04T06:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  const ana = await joinsNow(h, sam, 'Ana');
  setClock(h, '2027-01-04T20:00:00Z');
  await checkIn(h, sam, { startedAt: '2027-01-04T18:00:00Z', minutes: 30, type: 'yoga', source: 'manual' });
  setClock(h, '2027-01-05T20:00:00Z');
  for (const who of [sam, bob, ana]) {
    await checkIn(h, who, { startedAt: '2027-01-05T07:00:00Z', minutes: 45, type: 'run', source: 'health' });
  }
  const group = (await db.query('SELECT id FROM groups')).rows[0] as { id: string };
  return { sam, bob, ana, groupId: group.id };
}

async function notAgreed(who: Someone): Promise<void> {
  await db.query("UPDATE consents SET version = '2026-01' WHERE person_id = $1", [who.id]);
}

describe('the Sunday round-up', () => {
  it('is not due before 19:00 on the week’s last day', async () => {
    const h = await harness(db);
    await week(h);
    setClock(h, '2027-01-10T18:59:00Z');
    await h.roundUps();
    expect(await lines('round_up')).toEqual([]);
  });

  it('is claimed once with two jobs racing: one line, one ask, one post', async () => {
    const h = await harness(db);
    const { groupId } = await week(h);
    setClock(h, '2027-01-10T19:00:00Z');
    await Promise.all([h.roundUps(), h.roundUps()]);
    await h.roundUps();
    expect(await lines('round_up')).toHaveLength(1);
    expect(agentPosts(h)).toHaveLength(1);
    const [call] = agentPosts(h);
    expect(call?.headers['idempotency-key']).toBe(`round-up-${groupId}-2027-01-04`);
    expect(call?.body).toMatchObject({ agentId: TEST_AGENTS.auto, instruction: ROUND_UP_INSTRUCTION });
  });

  it('still asks when a server stopped between writing the line and opening the ask', async () => {
    const h = await harness(db);
    await week(h);
    setClock(h, '2027-01-10T19:00:00Z');
    await h.roundUps();
    await db.query('DELETE FROM round_up_asks');
    h.core.world.agentPosts.clear();
    const before = agentPosts(h).length;
    setClock(h, '2027-01-10T19:01:00Z');
    await h.roundUps();
    expect(await lines('round_up')).toHaveLength(1);
    expect(agentPosts(h)).toHaveLength(before + 1);
  });

  it('holds the week’s table, ranked among the people who agreed, and leaves out one who has not', async () => {
    const h = await harness(db);
    const { sam, bob } = await week(h);
    await notAgreed(bob);
    setClock(h, '2027-01-10T19:30:00Z');
    await h.roundUps();
    const [line] = await lines('round_up');
    const table = line?.data as { week: { number: number }; people: { memberId: string; rank: number; score: number }[]; bars: unknown };
    expect(table.week).toMatchObject({ number: 2, startsOn: '2027-01-04', endsOn: '2027-01-10' });
    expect(table.people.map((row) => row.rank)).toEqual([1, 2]);
    const view = (await h.request({ method: 'GET', url: '/v1/groups/current/chat', headers: sam.headers })).json<{
      items: { type?: string; data?: { week: object; people: { member: { displayName: string } }[] } }[];
    }>();
    const shown = view.items.find((item) => item.type === 'round_up');
    expect(shown?.data?.people.map((row) => row.member.displayName)).toEqual(['Sam', 'Ana']);
    expect(shown?.data?.week).toEqual({ number: 2, startsOn: '2027-01-04', endsOn: '2027-01-10' });
    const context = (agentPosts(h)[0]?.body as { appContext: string }).appContext;
    expect(context).toContain('"Sam" leads the week.');
    expect(context).not.toContain('Bob');
    expect(context.replaceAll('Sam', '').replaceAll('Ana', '')).not.toMatch(/\d/);
  });

  it('tries the ask once more 30 minutes later when Automatos was down, and the table shows meanwhile', async () => {
    const h = await harness(db);
    await week(h);
    setClock(h, '2027-01-10T19:00:00Z');
    h.core.answerWith(() => Promise.resolve(json(503, {})));
    await h.roundUps();
    expect(await lines('round_up')).toHaveLength(1);
    h.core.answerAsCore();
    setClock(h, '2027-01-10T19:20:00Z');
    await h.roundUps();
    expect(agentPosts(h)).toHaveLength(0);
    setClock(h, '2027-01-10T19:31:00Z');
    await h.roundUps();
    expect(agentPosts(h)).toHaveLength(1);
    setClock(h, '2027-01-10T20:30:00Z');
    await h.roundUps();
    expect(agentPosts(h)).toHaveLength(1);
  });

  it('names on the second try only the people the group still allows: not one who stopped sharing, nor one who left', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const { bob, ana } = await week(h);
    h.core.answerWith(() => Promise.resolve(json(503, {})));
    setClock(h, '2027-01-10T19:00:00Z');
    await h.roundUps();
    h.core.answerAsCore();
    const [first] = await lines('round_up');
    expect((first?.data as { people: unknown[] }).people).toHaveLength(3);
    expect((await putSharing(h, bob, { checkIns: false, dryDays: true, tellOnCheckIn: true })).statusCode).toBe(200);
    expect((await leave(h, ana)).statusCode).toBe(204);
    await h.idle();
    setClock(h, '2027-01-10T19:31:00Z');
    await h.roundUps();
    expect(agentPosts(h)).toHaveLength(1);
    const context = (agentPosts(h)[0]?.body as { appContext: string }).appContext;
    expect(context).toContain('"Sam" leads the week.');
    expect(context).not.toContain('Bob');
    expect(context).not.toContain('Ana');
  });

  it('ranks the people kept among themselves again', () => {
    const row = (memberId: string, score: number, rank: number) => ({
      memberId,
      rank,
      score,
      outOf: 14,
      sessions: 1,
      dryDays: 0,
      holdsCrown: false,
      mostImproved: null,
      metTarget: false,
    });
    const rows = [row('a', 9, 1), row('b', 5, 2), row('c', 5, 2), row('d', 1, 4)];
    expect(rowsAllowed(rows, (id) => id !== 'a').map((one) => [one.memberId, one.rank])).toEqual([
      ['b', 1],
      ['c', 1],
      ['d', 3],
    ]);
  });

  it('gives the week no words when both tries fail', async () => {
    const h = await harness(db);
    await week(h);
    h.core.answerWith(() => Promise.resolve(json(503, {})));
    setClock(h, '2027-01-10T19:00:00Z');
    await h.roundUps();
    setClock(h, '2027-01-10T19:31:00Z');
    await h.roundUps();
    h.core.answerAsCore();
    setClock(h, '2027-01-10T20:31:00Z');
    await h.roundUps();
    expect(agentPosts(h)).toHaveLength(0);
    expect(h.logs.filter((one) => one.includes('round_up.failed'))).toHaveLength(2);
  });

  it('catches up until Monday noon, and after that the week has none', async () => {
    const h = await harness(db);
    await week(h);
    setClock(h, '2027-01-11T11:59:00Z');
    await h.roundUps();
    expect(await lines('round_up')).toHaveLength(1);
    const late = await harness(db);
    await week(late);
    setClock(late, '2027-01-11T12:00:00Z');
    await late.roundUps();
    expect(await lines('round_up')).toEqual([]);
  });
});

describe('the crown line', () => {
  it('is written once when the week turns final, naming the holders', async () => {
    const h = await harness(db);
    await week(h);
    setClock(h, '2027-01-11T11:00:00Z');
    await h.roundUps();
    expect(await lines('crown')).toEqual([]);
    setClock(h, '2027-01-11T12:00:00Z');
    await h.roundUps();
    await h.roundUps();
    const crowns = await lines('crown');
    expect(crowns).toHaveLength(1);
    expect(crowns[0]).toMatchObject({ week_monday: '2027-01-04', data: { week: 2 } });
    expect((crowns[0]?.data as { holders: string[] }).holders).toHaveLength(1);
  });
});
