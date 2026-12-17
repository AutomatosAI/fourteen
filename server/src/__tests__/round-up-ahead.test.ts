// The week ahead in the Sunday round-up (docs/api.md, "The Sunday round-up"; PRD-004 US-406), as Auto
// is given it: who is in together next week by the day's name, and the big nights told to this group;
// never a figure or a date, and never a person the whole room may not be told about.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { block, memberIdOf, putSharing } from './support/actions.js';
import { keptWeek, on, ROOMY, tellNight, three } from './support/ahead.js';
import { harness, type Harness } from './support/harness.js';
import { agreedToMore, startGroup, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, setClock } from './support/season.js';
import { call, inGroup, MADRID } from './support/several.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

// Sunday 17 January 2027; the week ahead is that of Monday 18.
const NEXT = '2027-01-18';
const [WED, FRI, SAT] = ['2027-01-20', '2027-01-22', '2027-01-23'] as const;
const HEADING = 'The week ahead:';

/** The context Auto was given at 19:00, from the week ahead's heading on; '' when it has none. */
async function aheadAtSeven(h: Harness): Promise<string> {
  setClock(h, '2027-01-17T19:00:00Z');
  await h.roundUps();
  await h.idle();
  const posts = h.core.calls().filter((one) => one.url.endsWith('/agent-posts'));
  expect(posts).toHaveLength(1);
  const { appContext } = posts[0]?.body as { appContext: string };
  const from = appContext.indexOf(HEADING);
  return from < 0 ? '' : appContext.slice(from);
}

const withCal = async (h: Harness, sam: Someone): Promise<Someone> => {
  setClock(h, '2027-01-17T10:01:00Z');
  const cal = await joinsNow(h, sam, 'Cal');
  await agreedToMore(h, cal);
  return cal;
};

describe('the round-up’s week ahead', () => {
  it('names who is in together by day, then the nights told, with no figure and no date', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h, '2027-01-17T10:00:00Z');
    await keptWeek(h, sam, NEXT, [on(WED, 'evening', 'run'), on(FRI)]);
    await keptWeek(h, bob, NEXT, [on(WED), on(SAT)]);
    await keptWeek(h, ana, NEXT, [on(WED, 'morning'), on(FRI)]);
    expect((await tellNight(h, bob, SAT, 'wedding')).statusCode).toBe(204);
    expect((await tellNight(h, ana, '2027-01-17', 'match')).statusCode).toBe(204);
    const ahead = await aheadAtSeven(h);
    expect(ahead.split('\n')).toEqual([
      HEADING,
      '- "Sam", "Bob" and "Ana" are in on Wednesday.',
      '- "Sam" and "Ana" are in on Friday.',
      '- "Bob" has a wedding on Saturday.',
    ]);
    expect(ahead).not.toMatch(/\d/);
  });

  it('says nothing of a week with nobody in together and no night told', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h, '2027-01-17T10:00:00Z');
    await keptWeek(h, sam, NEXT, [on(WED)]);
    await keptWeek(h, bob, NEXT, [on(FRI)]);
    expect(await aheadAtSeven(h)).toBe('');
  });

  it('names nobody who keeps check-ins private or has stepped back', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h, '2027-01-17T10:00:00Z');
    for (const who of [sam, bob, ana]) {
      await keptWeek(h, who, NEXT, [on(WED)]);
      expect((await tellNight(h, who, SAT, 'birthday')).statusCode).toBe(204);
    }
    await putSharing(h, bob, { checkIns: false, dryDays: true, tellOnCheckIn: true });
    await putSharing(h, ana, { checkIns: true, dryDays: true, tellOnCheckIn: true, steppedBack: true });
    expect((await aheadAtSeven(h)).split('\n')).toEqual([HEADING, '- "Sam" has a birthday on Saturday.']);
  });

  it('names neither of two people in a block, either way round, and still names the rest', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h, '2027-01-17T10:00:00Z');
    const cal = await withCal(h, sam);
    for (const [minute, who] of [sam, bob, ana, cal].entries()) {
      setClock(h, `2027-01-17T11:0${minute}:00Z`); // nights on one day are told in the order they came
      await keptWeek(h, who, NEXT, [on(WED)]);
      expect((await tellNight(h, who, SAT, 'work_do')).statusCode).toBe(204);
    }
    // Friday is one of the pair and one of the rest: one name left, so no fact.
    await keptWeek(h, sam, NEXT, [on(WED), on(FRI)]);
    await keptWeek(h, bob, NEXT, [on(WED), on(FRI)]);
    expect((await block(h, ana, await memberIdOf(h, bob))).statusCode).toBe(204);
    const ahead = await aheadAtSeven(h);
    expect(ahead.split('\n')).toEqual([
      HEADING,
      '- "Sam" and "Cal" are in on Wednesday.',
      '- "Sam" has a work do on Saturday.',
      '- "Cal" has a work do on Saturday.',
    ]);
    expect(ahead).not.toMatch(/Bob|Ana|block|left out|hidden/);
  });

  it('still names one whose block is with nobody in the group now', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h, '2027-01-17T10:00:00Z');
    await keptWeek(h, sam, NEXT, [on(WED)]);
    await keptWeek(h, bob, NEXT, [on(WED)]);
    expect((await block(h, bob, await memberIdOf(h, ana))).statusCode).toBe(204);
    expect((await call(h, ana, 'POST', '/v1/groups/current/leave')).statusCode).toBe(204);
    await h.idle();
    expect((await aheadAtSeven(h)).split('\n')).toEqual([HEADING, '- "Sam" and "Bob" are in on Wednesday.']);
  });

  it('knows nothing of a night told to another of the person’s groups', async () => {
    const h = await harness(db, ROOMY);
    const { sam } = await three(h, '2027-01-17T10:00:00Z');
    const other = await startGroup(h, sam, { ...MADRID, season: { startsOn: '2027-02-01', endsOn: '2027-02-28' } });
    expect((await call(h, sam, 'PUT', inGroup(`/v1/big-nights/${SAT}`, other), { kind: 'wedding' })).statusCode).toBe(204);
    setClock(h, '2027-01-17T19:00:00Z');
    await h.roundUps();
    await h.idle();
    const group = (await call(h, sam, 'GET', '/v1/groups/current')).json<{ group: { id: string } }>().group;
    const first = h.core.calls().find((one) => one.url.endsWith('/agent-posts') && one.headers['idempotency-key']?.includes(group.id));
    expect(first).toBeDefined();
    expect((first?.body as { appContext: string }).appContext).not.toContain('wedding');
  });
});
