// The weekly totals and the owner's report (docs/api.md, "The weekly counts"; PRD-004 US-417 and
// US-418): when a week becomes totals, that it is counted once whatever happens to the job, who is in
// a share, the size bands, groups of one and groups deleted first, the two years they are kept, and
// what `npm run usage` prints.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EXIT, NOTHING_COUNTED, OF_WHOM, reportOf, runUsageCommand, USAGE, weeksAsked } from '../usage/command.js';
import { countWeeks } from '../usage/jobs.js';
import type { Mark } from '../usage/marks-store.js';
import { createTotalsStore, type UsageRow } from '../usage/totals-store.js';
import { cohortOf, lastFinalWeek, sizeBandOf, weekNumberOf, weeksDue } from '../usage/weeks.js';
import type { PersonId } from '../people/ids.js';
import { deleteAll, leave } from './support/actions.js';
import { harness, type Harness, type HarnessOptions } from './support/harness.js';
import { agreedToMore, consented, GROUP_BODY, startGroup, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './support/season.js';
import { call } from './support/several.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const ROOMY: HarnessOptions = Object.freeze({ tuning: { personBurst: 200, writeBurst: 50 } });
/** Lisbon's Monday noon after the week of 11 January 2027, when that week is final. */
const FINAL = '2027-01-18T12:00:00Z';

/** Sam's group of three, started on Tuesday 12 January 2027, everybody agreed to be counted. */
async function three(h: Harness): Promise<Readonly<{ sam: Someone; bob: Someone; ana: Someone }>> {
  setClock(h, '2027-01-12T10:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  const ana = await joinsNow(h, sam, 'Ana');
  for (const who of [sam, bob, ana]) await agreedToMore(h, who);
  return { sam, bob, ana };
}

async function did(h: Harness, who: Someone, ...marks: readonly Mark[]): Promise<void> {
  for (const mark of marks) await h.deps.usage.marks.mark({ personId: who.id as PersonId, mark, at: h.clock.now });
}

const jobAt = async (h: Harness, iso: string): Promise<void> => {
  setClock(h, iso);
  await countWeeks(h.deps, h.clock.now);
};
const marksLeft = async (): Promise<number> => (await db.query('SELECT 1 FROM usage_marks')).rows.length;

/** The totals as [cohort, band, week, groups, members, opened, checked in, dry, coach]. */
async function totals(): Promise<unknown[][]> {
  const found = await db.query(
    `SELECT cohort::text AS cohort, size_band, week_number, groups, members, opened, checked_in, answered_dry, used_coach
       FROM usage_totals ORDER BY cohort, week_number, size_band`,
  );
  return found.rows.map((row) => Object.values(row as object) as unknown[]);
}

describe('the weeks', () => {
  it('a week is final at noon on the Monday after it, on the group’s own clock', () => {
    expect(lastFinalWeek(new Date('2027-01-18T11:59:00Z'), 'Europe/Lisbon')).toBe('2027-01-04');
    expect(lastFinalWeek(new Date('2027-01-18T12:00:00Z'), 'Europe/Lisbon')).toBe('2027-01-11');
    expect(lastFinalWeek(new Date('2027-01-18T11:00:00Z'), 'Europe/Madrid')).toBe('2027-01-11');
    expect(lastFinalWeek(new Date('2027-01-24T23:30:00Z'), 'Europe/Lisbon')).toBe('2027-01-11');
    expect(cohortOf(new Date('2027-01-17T23:30:00Z'), 'Europe/Lisbon')).toBe('2027-01-11');
    expect(cohortOf(new Date('2027-01-17T23:30:00Z'), 'Europe/Madrid')).toBe('2027-01-18');
  });

  it('counts from the cohort’s own week, or the one after the last counted, and bands every size', () => {
    expect(weeksDue('2027-01-11', null, '2027-01-18')).toEqual(['2027-01-11', '2027-01-18']);
    expect(weeksDue('2027-01-11', '2027-01-11', '2027-01-11')).toEqual([]);
    expect(weeksDue('2027-01-11', null, '2027-01-04')).toEqual([]);
    expect(weekNumberOf('2027-01-25', '2027-01-11')).toBe(3);
    expect([1, 2, 4, 5, 9, 10, 20].map(sizeBandOf)).toEqual(['1', '2-4', '2-4', '5-9', '5-9', '10-20', '10-20']);
  });
});

describe('a final week', () => {
  it('becomes totals at Monday’s noon and its marks are gone, the new week’s kept', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    await did(h, sam, 'opened', 'checkedIn', 'answeredDry', 'usedCoach');
    await did(h, bob, 'opened');
    setClock(h, '2027-01-18T09:00:00Z');
    await did(h, sam, 'opened');
    await jobAt(h, '2027-01-18T11:59:00Z');
    expect([await totals(), await marksLeft()]).toEqual([[], 3]);
    setClock(h, FINAL);
    await h.jobs();
    expect([await totals(), await marksLeft()]).toEqual([[['2027-01-11', '2-4', 1, 1, 3, 2, 1, 1, 1]], 1]);
    const line = h.logs.find((one) => one.includes('"usage.totalled"'));
    expect(JSON.parse(line ?? '{}')).toMatchObject({ count: 1 });
  });

  it('is counted once by a job run twice, and by two servers at the same moment', async () => {
    const h = await harness(db, ROOMY);
    const { sam } = await three(h);
    await did(h, sam, 'opened');
    setClock(h, FINAL);
    await Promise.all([countWeeks(h.deps, h.clock.now), countWeeks({ ...h.deps, usage: { ...h.deps.usage, totals: createTotalsStore(db) } }, h.clock.now)]);
    await jobAt(h, '2027-01-18T12:01:00Z');
    expect(await totals()).toEqual([['2027-01-11', '2-4', 1, 1, 3, 1, 0, 0, 0]]);
  });

  it('is counted in full by a late job: every week it missed, each in its own number, a quiet one too', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    await did(h, sam, 'opened');
    setClock(h, '2027-01-27T10:00:00Z');
    await did(h, bob, 'checkedIn');
    await jobAt(h, '2027-02-03T10:00:00Z');
    expect(await totals()).toEqual([
      ['2027-01-11', '2-4', 1, 1, 3, 1, 0, 0, 0],
      ['2027-01-11', '2-4', 2, 1, 3, 0, 0, 0, 0],
      ['2027-01-11', '2-4', 3, 1, 3, 0, 1, 0, 0],
    ]);
    expect(await marksLeft()).toBe(0);
  });

  it('a crash halfway leaves no total and every mark, and the next run counts the week once', async () => {
    const h = await harness(db, ROOMY);
    const { sam } = await three(h);
    await did(h, sam, 'opened');
    const crashing = createTotalsStore({
      ...db,
      transaction: (work) =>
        db.transaction((tx) =>
          work({ query: (text, params) => (text.startsWith('UPDATE groups SET usage_counted_to') ? Promise.reject(new TypeError('MARK-CRASH')) : tx.query(text, params)) }),
        ),
    });
    setClock(h, FINAL);
    await countWeeks({ ...h.deps, usage: { ...h.deps.usage, totals: crashing } }, h.clock.now);
    expect([await totals(), await marksLeft()]).toEqual([[], 1]);
    const failed = h.logs.find((line) => line.includes('"job.failed"'));
    expect(failed).toContain('"TypeError"');
    expect(failed).not.toContain('MARK-CRASH');
    await jobAt(h, '2027-01-18T12:01:00Z');
    expect([(await totals()).length, await marksLeft()]).toEqual([1, 0]);
  });

  it('adds groups of one cohort and band together, and keeps a group of one in a band of its own', async () => {
    const h = await harness(db, ROOMY);
    const { sam } = await three(h);
    await did(h, sam, 'opened');
    const alone = await consented(h, 'Alone');
    await startGroup(h, alone);
    await agreedToMore(h, alone);
    const cat = await consented(h, 'Cat');
    await startGroup(h, cat, { ...GROUP_BODY, name: 'Second' });
    const dan = await joinsNow(h, cat, 'Dan');
    for (const who of [cat, dan]) await agreedToMore(h, who);
    for (const who of [alone, cat, dan]) await did(h, who, 'opened');
    await jobAt(h, FINAL);
    expect(await totals()).toEqual([
      ['2027-01-11', '1', 1, 1, 1, 1, 0, 0, 0],
      ['2027-01-11', '2-4', 1, 2, 5, 3, 0, 0, 0],
    ]);
  });

  it('is in the band the group had then: a group that grew moves band, one that joined since is not in an older week', async () => {
    const h = await harness(db, ROOMY);
    const { sam } = await three(h);
    setClock(h, '2027-01-19T10:00:00Z');
    for (const name of ['Cat', 'Dan']) await agreedToMore(h, await joinsNow(h, sam, name));
    await jobAt(h, '2027-01-25T12:00:00Z');
    expect((await totals()).map((row) => row.slice(1, 5))).toEqual([['2-4', 1, 1, 3], ['5-9', 2, 1, 5]]);
  });
});

describe('who is in a share', () => {
  it('only the people counted: not one who never agreed, nor one who turned it off; the band is the whole group', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h);
    await joinsNow(h, sam, 'Cat');
    await joinsNow(h, sam, 'Dan'); // neither agreed to be counted
    for (const who of [sam, bob, ana]) await did(h, who, 'opened');
    setClock(h, '2027-01-14T10:00:00Z');
    expect((await call(h, bob, 'PUT', '/v1/me/counting', { on: false })).statusCode).toBe(204);
    await jobAt(h, FINAL);
    expect(await totals()).toEqual([['2027-01-11', '5-9', 1, 1, 2, 2, 0, 0, 0]]);
  });

  it('a person who turned it back on is counted from the week they did, and not in one that had ended', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h);
    for (const who of [sam, bob, ana]) await did(h, who, 'opened');
    for (const on of [false, true]) await call(h, bob, 'PUT', '/v1/me/counting', { on }); // within the week
    setClock(h, '2027-01-18T09:00:00Z'); // after it, before it is final
    for (const on of [false, true]) await call(h, ana, 'PUT', '/v1/me/counting', { on });
    await jobAt(h, FINAL);
    expect(await totals()).toEqual([['2027-01-11', '2-4', 1, 1, 2, 1, 0, 0, 0]]);
    await jobAt(h, '2027-01-25T12:00:00Z');
    expect((await totals()).at(-1)).toEqual(['2027-01-11', '2-4', 2, 1, 3, 0, 0, 0, 0]);
  });

  it('a person who agreed only after the week is not in it, and a group with nobody counted is in no total', async () => {
    const h = await harness(db, ROOMY);
    setClock(h, '2027-01-12T10:00:00Z');
    const { sam } = await seasonGroup(h);
    setClock(h, '2027-01-18T09:00:00Z');
    await agreedToMore(h, sam);
    await jobAt(h, FINAL);
    expect(await totals()).toEqual([]);
    await jobAt(h, '2027-01-25T12:00:00Z');
    expect(await totals()).toEqual([['2027-01-11', '1', 2, 1, 1, 0, 0, 0, 0]]);
  });

  it('one who left or deleted everything before it was final is in no figure, nor is a group deleted by then', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h);
    const alone = await consented(h, 'Alone');
    await startGroup(h, alone);
    await agreedToMore(h, alone);
    for (const who of [sam, bob, ana, alone]) await did(h, who, 'opened');
    setClock(h, '2027-01-18T09:00:00Z');
    expect((await leave(h, bob)).statusCode).toBe(204);
    expect((await deleteAll(h, ana)).statusCode).toBe(204);
    expect((await leave(h, alone)).statusCode).toBe(204); // the last one out: the group goes
    await jobAt(h, FINAL);
    expect(await totals()).toEqual([['2027-01-11', '1', 1, 1, 1, 1, 0, 0, 0]]);
  });

  it('leaving and delete all after it is final change no total: it names nobody', async () => {
    const h = await harness(db, ROOMY);
    const { bob, ana } = await three(h);
    await jobAt(h, FINAL);
    const before = await totals();
    await leave(h, bob);
    await deleteAll(h, ana);
    expect(await totals()).toEqual(before);
  });
});

describe('how long totals are kept', () => {
  it('two years from the end of the week', async () => {
    const h = await harness(db, ROOMY);
    const row = (cohort: string, week: number) =>
      db.query("INSERT INTO usage_totals VALUES ($1, '2-4', $2, 1, 3, 1, 1, 1, 1)", [cohort, week]);
    await row('2025-01-06', 1); // ended at the start of 13 January 2025
    await row('2025-01-06', 2);
    await jobAt(h, '2027-01-12T23:00:00Z');
    expect(await totals()).toHaveLength(2);
    await jobAt(h, '2027-01-13T00:00:00Z');
    expect((await totals()).map((one) => one[2])).toEqual([2]);
    expect(h.logs.some((line) => line.includes('"usage.expired"') && line.includes('"count":1'))).toBe(true);
  });
});

const usageRow = (cohort: string, week: number, groups: number, members: number, marks: readonly [number, number, number, number]): UsageRow => {
  const [opened, checkedIn, answeredDry, usedCoach] = marks;
  return { cohort, week, groups, members, opened, checkedIn, answeredDry, usedCoach };
};

describe('npm run usage', () => {
  it('prints the totals and nothing else: no id, no name', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    await did(h, sam, 'opened', 'checkedIn');
    await did(h, bob, 'opened', 'usedCoach');
    await jobAt(h, '2027-01-25T12:00:00Z');
    const [out, err]: [string[], string[]] = [[], []];
    const code = await runUsageCommand([], { totals: h.deps.usage.totals, out: (line) => out.push(line), err: (line) => err.push(line) });
    expect([code, err]).toEqual([EXIT.ok, []]);
    const table = [
      '  week  groups  people  opened  checked in  dry answer  coach',
      '     1       1       3     67%         33%          0%    33%',
      '     2       1       3      0%          0%          0%     0%',
      '',
    ];
    expect(out).toEqual(['Started in the week of 2027-01-11: 1 group, 3 people', ...table, 'Every group together, by week since it was started', ...table, OF_WHOM]);
  });

  it('adds cohorts and bands together by week, says where a cohort’s counting began, and keeps to --weeks', () => {
    const rows = [usageRow('2027-01-04', 1, 3, 10, [10, 5, 5, 0]), usageRow('2027-01-04', 2, 3, 10, [5, 0, 0, 0]), usageRow('2027-01-11', 2, 1, 1, [1, 1, 0, 0])];
    const all = reportOf(rows, 12);
    expect(all).toContain('Started in the week of 2027-01-04: 3 groups, 10 people');
    expect(all).toContain('Started in the week of 2027-01-11: 1 group, 1 person, first counted in week 2');
    expect(all.at(-3)).toBe('     2       4      11     55%          9%          0%     0%');
    const first = reportOf(rows, 1);
    expect(first.join('\n')).not.toContain('2027-01-11');
    expect(first.filter((line) => line.startsWith('     '))).toHaveLength(2);
    expect(reportOf([], 12)).toEqual([NOTHING_COUNTED]);
  });

  it('takes --weeks and a number, and says how it is used for anything else', async () => {
    expect(weeksAsked(['--weeks', '12'])).toBe(12);
    for (const argv of [['--weeks'], ['--weeks', '0'], ['--weeks', '1.5'], ['--weeks', '1000'], ['12'], ['--weeks', '2', 'x'], ['--group', '1']]) expect(weeksAsked(argv), argv.join(' ')).toBeNull();
    const err: string[] = [];
    const read = () => Promise.reject(new Error('not read'));
    expect(await runUsageCommand(['--all'], { totals: { read }, out: () => undefined, err: (line) => err.push(line) })).toBe(EXIT.usage);
    expect(err).toEqual([USAGE]);
  });
});
