// A report of a group's dinners and when the jobs delete them (PRD-009 US-904; docs/api.md, "A
// group's dinners" and "Report").

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { NIGHTS, type Dinners } from '../dinners/content.js';
import { reportTextsOf } from '../dinners/group-lines.js';
import type { SharedDinners } from '../dinners/group-store.js';
import { answers, dinnersFor } from '../drafts/__tests__/support/ahead.js';
import { REPORT_WORDS_MAX } from '../safety/reports-store.js';
import { report, timeline } from './support/actions.js';
import { errorOf } from './support/harness.js';
import { added, kept, MISSING_ID, share, sharedTrio, trio, viewed, WEEK, type Trio } from './support/group-dinners.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const reported = (t: Trio, who: 'bob' | 'ann', id: string) =>
  report(t.h, t[who], { target: { type: 'dinners', id }, reason: 'offensive' });

describe('a report', () => {
  it("keeps every text the reporter can see, with the writer's person and no name of who added", async () => {
    const t = await sharedTrio(db);
    await added(t.h, t.ann, 'Rude words');
    const { id } = await viewed(t.h, t.bob);
    const first = await reported(t, 'bob', id);
    expect(first.statusCode).toBe(201);
    const again = await reported(t, 'bob', id);
    expect([again.statusCode, again.json()]).toEqual([200, first.json()]);
    const rows = (await db.query('SELECT target, target_id, group_id, author_person_id, author_coach, words FROM reports')).rows;
    expect(rows).toEqual([expect.objectContaining({ target: 'dinners', target_id: expect.stringMatching(`^${id}:`) as string, group_id: t.groupId, author_person_id: t.sam.id, author_coach: null })]);
    const words = String((rows[0] as { words: string }).words);
    for (const text of ['Rude words', 'red onions', 'chickpeas', dinnersFor('mon').nights[0]?.recipe.title ?? '']) expect(words).toContain(text);
    expect(words).not.toContain('Ann');
    expect(errorOf(await reported(t, 'ann', MISSING_ID)).code).toBe('item_not_found');
    expect(errorOf(await reported(t, 'ann', 'x')).code).toBe('invalid_request');
  });

  it('is a new one once the words have changed, by a thing added or a week replaced, with the earlier one kept', async () => {
    const t = await sharedTrio(db);
    const { id } = await viewed(t.h, t.bob);
    const made = [await reported(t, 'bob', id)];
    await added(t.h, t.ann, 'Rude words');
    made.push(await reported(t, 'bob', id), await reported(t, 'bob', id));
    await kept(t.h, t.sam, dinnersFor('wed'));
    expect((await share(t.h, t.sam, true)).statusCode).toBe(200);
    expect((await viewed(t.h, t.bob)).id).toBe(id);
    made.push(await reported(t, 'bob', id));
    expect(made.map((answer) => answer.statusCode)).toEqual([201, 201, 200, 201]);
    const words = ((await db.query('SELECT words FROM reports ORDER BY reported_at, id')).rows as { words: string }[]).map((row) => row.words);
    expect(words).toHaveLength(3);
    expect(words.filter((one) => one.startsWith('Rude words'))).toHaveLength(2);
  });

  it('keeps what people can type of a full week, whatever its length leaves out', () => {
    const [night] = dinnersFor('mon').nights;
    if (night === undefined) throw new Error('No night.');
    const long = Array.from({ length: 12 }, () => 'x'.repeat(200));
    const nights = NIGHTS.map((day) => ({ ...night, day, recipe: { ...night.recipe, title: `Title ${day}`, note: `Note ${day}`, steps: long } }));
    const line = { place: 0, aisle: 'other', amount: null, ticked: false, tickedBy: null, tickAt: null } as const;
    const shared: SharedDinners = {
      id: 'd', week: WEEK, sharerId: 'sam', by: null,
      content: { ...(dinnersFor('mon') as Dinners), nights },
      lines: [{ ...line, id: '1', item: 'red onions', addedBy: null }, { ...line, id: '2', item: 'Rude words', addedBy: 'ann' }],
    };
    const words = reportTextsOf(shared, new Set());
    expect(words.length).toBeGreaterThan(REPORT_WORDS_MAX);
    const cut = words.slice(0, REPORT_WORDS_MAX);
    for (const text of ['Rude words', 'red onions', 'Title sun', 'Note sun']) expect(cut).toContain(text);
  });

  it('names Chef as the writer of dinners he wrote, which stay marked as his in the group', async () => {
    const t = await trio(db);
    answers(t.h, [JSON.stringify(dinnersFor('tue', 'wed', 'thu'))]);
    const draft = await t.h.request({
      method: 'POST',
      url: '/v1/dinners/drafts',
      headers: t.sam.headers,
      payload: { week: WEEK, nights: 3, serves: 4, minutes: 45, have: null, avoid: null, leftovers: true },
    });
    const content = draft.json<{ draft: object }>().draft;
    const put = await t.h.request({ method: 'PUT', url: `/v1/dinners/${WEEK}`, headers: t.sam.headers, payload: { content, by: 'chef' } });
    expect(put.json()).toMatchObject({ by: 'chef' });
    expect((await share(t.h, t.sam)).statusCode).toBe(200);
    const view = await viewed(t.h, t.bob);
    expect(view.writer).toBe('chef');
    expect((await reported(t, 'bob', view.id)).statusCode).toBe(201);
    expect((await db.query('SELECT author_coach FROM reports')).rows).toEqual([{ author_coach: 'chef' }]);
  });
});

describe('the jobs', () => {
  const lines = async (t: Trio) => (await timeline(t.h, t.bob)).items.filter((item) => item.type === 'dinners_shared');
  const left = async () => (await db.query('SELECT week_monday::text AS week FROM group_dinners')).rows;

  it("deletes a group's dinners 14 days after the week's Sunday, on the group's clock", async () => {
    const t = await sharedTrio(db);
    await added(t.h, t.bob, 'Soap');
    setClock(t.h, '2027-01-31T23:59:00Z'); // the 14th day after Sunday 17 January
    await t.h.jobs();
    expect(await left()).toEqual([{ week: WEEK }]);
    expect(await lines(t)).toHaveLength(1);
    setClock(t.h, '2027-02-01T00:01:00Z');
    await t.h.jobs();
    expect(await left()).toEqual([]);
    expect((await db.query('SELECT 1 FROM group_dinner_items')).rows).toEqual([]);
    expect(await lines(t)).toEqual([]); // its line is taken back with them
  });

  it("waits for the group's midnight", async () => {
    const t = await sharedTrio(db);
    await db.query("UPDATE groups SET time_zone = 'America/New_York'");
    setClock(t.h, '2027-02-01T04:59:00Z');
    await t.h.jobs();
    expect(await left()).toEqual([{ week: WEEK }]);
    setClock(t.h, '2027-02-01T05:01:00Z');
    await t.h.jobs();
    expect(await left()).toEqual([]);
  });
});
