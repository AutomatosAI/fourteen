// A group's dinners (PRD-009 US-904; docs/api.md, "A group's dinners"): sharing the kept week,
// taking its place, taking it back, the one line a week, what Today shows, the report and when the
// jobs delete them.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { dinnersFor, answers, REPLY_ID } from '../drafts/__tests__/support/ahead.js';
import { leave, report, timeline } from './support/actions.js';
import { errorOf } from './support/harness.js';
import {
  add, added, agreedToShared, kept, lineCalled, MISSING_ID, NEXT_WEEK, read, share, sharedTrio, takeBack, takeOff, tick, trio, viewed, WEEK,
  type Trio,
} from './support/group-dinners.js';
import { agreedToMore, consented, startGroup, GROUP_BODY } from './support/people.js';
import { listenOn } from './support/pglite-listener.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const sharedLines = async (t: Trio) => (await timeline(t.h, t.bob)).items.filter((item) => item.type === 'dinners_shared');
const names = (list: readonly Readonly<{ item: string }>[]) => list.map((line) => line.item);

/** New dinners with these things to buy, in one aisle. */
const shopping = (...items: readonly (readonly [string, string | null])[]) => ({
  ...dinnersFor('mon', 'tue'),
  shopping: [{ aisle: 'other', items: items.map(([item, amount]) => ({ item, amount })) }],
});

describe('sharing', () => {
  it('copies the kept week as it is, with one list in the order of the aisles', async () => {
    const t = await trio(db);
    await kept(t.h, t.sam);
    const answer = await share(t.h, t.sam);
    expect(answer.statusCode).toBe(200);
    const view = await viewed(t.h, t.bob);
    expect(view).toMatchObject({
      week: WEEK,
      by: { memberId: t.samId, displayName: 'Sam', you: false },
      writer: null,
      content: dinnersFor('mon', 'tue'),
    });
    expect(view.list.map((line) => [line.aisle, line.item, line.amount, line.ticked, line.addedBy])).toEqual([
      ['veg_and_fruit', 'red onions', '2', null, null],
      ['tins_and_jars', 'chickpeas', null, null, null],
    ]);
    expect(answer.json()).toEqual({ ...view, by: { ...view.by, you: true } });
    // a change to the person's own week changes nothing here, nor does its deletion
    await kept(t.h, t.sam, shopping(['rice', null]));
    await t.h.request({ method: 'DELETE', url: `/v1/dinners/${WEEK}`, headers: t.sam.headers });
    expect(await viewed(t.h, t.bob)).toEqual(view);
  });

  it('holds nothing of what the person told Chef they had or avoid', async () => {
    const t = await trio(db);
    answers(t.h, [JSON.stringify(dinnersFor('tue', 'wed', 'thu'))]); // the three nights the server picks on a Tuesday
    const draft = await t.h.request({
      method: 'POST',
      url: '/v1/dinners/drafts',
      headers: t.sam.headers,
      payload: { week: WEEK, nights: 3, serves: 4, minutes: 45, have: 'MARK-HAVE cabbage', avoid: 'MARK-AVOID nuts', leftovers: true },
    });
    expect(draft.json()).toMatchObject({ replyId: REPLY_ID });
    await kept(t.h, t.sam, draft.json<{ draft: object }>().draft);
    const answer = await share(t.h, t.sam);
    expect(answer.statusCode).toBe(200);
    const stored = await db.query('SELECT content::text AS content FROM group_dinners');
    const items = await db.query('SELECT item, amount FROM group_dinner_items');
    expect(JSON.stringify([stored.rows, items.rows, answer.json()])).not.toContain('MARK-');
  });

  it('takes no dinners in the body, needs the wording, a kept week, and this week or the next', async () => {
    const t = await trio(db);
    await kept(t.h, t.sam);
    const bad = await t.h.request({
      method: 'PUT', url: `/v1/groups/current/dinners/${WEEK}`, headers: t.sam.headers, payload: { replace: false, content: dinnersFor('mon') },
    });
    expect(errorOf(bad).code).toBe('invalid_request');
    for (const week of ['2027-01-04', '2027-01-25', '2027-01-12', 'monday']) {
      expect(errorOf(await share(t.h, t.sam, false, week)).code, week).toBe('invalid_request');
    }
    expect(errorOf(await share(t.h, t.sam, false, NEXT_WEEK)).code).toBe('not_found');
    const cat = await consented(t.h, 'Cat');
    await agreedToMore(t.h, cat);
    await startGroup(t.h, cat, { ...GROUP_BODY, name: 'Other' });
    await kept(t.h, cat);
    const refused = await share(t.h, cat);
    expect([refused.statusCode, errorOf(refused).code]).toEqual([403, 'shared_consent_required']);
    expect((await read(t.h, cat)).statusCode).toBe(404);
  });

  it("reads the week's edges on the group's own clock", async () => {
    const t = await trio(db);
    await db.query("UPDATE groups SET time_zone = 'Pacific/Auckland'");
    setClock(t.h, '2027-01-17T11:30:00Z'); // Monday 18 January in Auckland, Sunday in UTC
    await kept(t.h, t.sam, dinnersFor('mon'), NEXT_WEEK);
    await db.query(
      `INSERT INTO dinner_weeks (person_id, week_monday, content, kept_at)
       SELECT person_id, $1, content, kept_at FROM dinner_weeks`,
      [WEEK],
    );
    expect(errorOf(await share(t.h, t.sam, false, WEEK)).code).toBe('invalid_request');
    expect((await share(t.h, t.sam, false, NEXT_WEEK)).statusCode).toBe(200);
  });

  it('writes one line a week a group, and tells the chat', async () => {
    const t = await trio(db);
    await kept(t.h, t.sam);
    const heard = await listenOn(db);
    expect((await share(t.h, t.sam)).statusCode).toBe(200);
    expect(errorOf(await share(t.h, t.sam)).code).toBe('already_shared');
    expect((await share(t.h, t.sam, true)).statusCode).toBe(200);
    await heard.stop();
    expect((await sharedLines(t)).map((line) => line.data)).toEqual([
      { member: { memberId: t.samId, displayName: 'Sam', you: false }, week: WEEK },
    ]);
    expect(heard.raw).toContain(`fourteen_chat ${t.groupId}`);
  });

  it('is shared once when two share at the same moment', async () => {
    const t = await trio(db);
    await kept(t.h, t.sam);
    await kept(t.h, t.bob);
    const both = await Promise.all([share(t.h, t.sam), share(t.h, t.bob)]);
    expect(both.map((answer) => answer.statusCode).sort()).toEqual([200, 409]);
    expect(await sharedLines(t)).toHaveLength(1);
  });

  it('tells the chat of every change, and of none when nothing changed', async () => {
    const t = await sharedTrio(db);
    const heard = await listenOn(db);
    const told = async (work: () => Promise<unknown>): Promise<number> => {
      await work();
      await new Promise((resolve) => setTimeout(resolve, 5));
      return heard.raw.splice(0).filter((one) => one === `fourteen_chat ${t.groupId}`).length;
    };
    let id = '';
    expect(await told(async () => (id = await added(t.h, t.bob, 'Soap')))).toBe(1);
    expect(await told(() => tick(t.h, t.ann, id))).toBe(1);
    expect(await told(() => tick(t.h, t.ann, id, false, '2027-01-11T09:00:00Z'))).toBe(0);
    expect(await told(() => takeOff(t.h, t.bob, id))).toBe(1);
    expect(await told(() => takeOff(t.h, t.bob, id))).toBe(0);
    expect(await told(() => takeBack(t.h, t.sam))).toBeGreaterThan(0);
    expect(await told(() => takeBack(t.h, t.sam))).toBe(0);
    await heard.stop();
  });
});

describe('a replace', () => {
  async function replaced(t: Trio, who: 'sam' | 'bob') {
    await kept(t.h, t[who], shopping(['chickpeas', null], ['red onions', '3'], ['limes', '2']));
    return share(t.h, t[who], true);
  }

  it('by the sharer keeps the ids and ticks of the same lines, and what people added', async () => {
    const t = await trio(db);
    await kept(t.h, t.sam, shopping(['chickpeas', null], ['red onions', '2']));
    await share(t.h, t.sam);
    const before = await viewed(t.h, t.sam);
    const chickpeas = await lineCalled(t.h, t.sam, 'chickpeas');
    const onions = await lineCalled(t.h, t.sam, 'red onions');
    const soap = await added(t.h, t.bob, 'Soap');
    for (const id of [chickpeas.id, onions.id, soap]) expect((await tick(t.h, t.ann, id)).statusCode).toBe(200);
    expect((await replaced(t, 'sam')).statusCode).toBe(200);
    const after = await viewed(t.h, t.sam);
    expect(after.id).toBe(before.id);
    expect(names(after.list)).toEqual(['chickpeas', 'red onions', 'limes', 'Soap']);
    expect(after.list[0]).toMatchObject({ id: chickpeas.id, ticked: { member: { displayName: 'Ann' } } });
    expect(after.list[1]?.id).not.toBe(onions.id); // the amount changed
    expect(after.list[1]?.ticked).toBeNull();
    expect(after.list[3]).toMatchObject({ id: soap, ticked: { member: { displayName: 'Ann' } }, addedBy: { displayName: 'Bob' } });
  });

  it('by the owner is taken, and `by` is then the owner; by anyone else it is 403 not_yours', async () => {
    const t = await trio(db);
    await kept(t.h, t.bob);
    await share(t.h, t.bob);
    await kept(t.h, t.ann);
    expect(errorOf(await share(t.h, t.ann, true)).code).toBe('not_yours');
    expect(errorOf(await share(t.h, t.ann)).code).toBe('already_shared');
    expect((await replaced(t, 'sam')).statusCode).toBe(200);
    expect((await viewed(t.h, t.bob)).by).toMatchObject({ memberId: t.samId });
    expect(errorOf(await share(t.h, t.bob, true)).code).toBe('not_yours');
    expect(await sharedLines(t)).toHaveLength(1);
  });

  it('of dinners the server can no longer read leaves no line of theirs behind', async () => {
    const t = await sharedTrio(db);
    await db.query("UPDATE group_dinners SET content = '{}'");
    expect((await read(t.h, t.bob)).statusCode).toBe(404); // as none
    expect((await share(t.h, t.sam, true)).statusCode).toBe(200);
    expect(names((await viewed(t.h, t.bob)).list)).toEqual(['red onions', 'chickpeas']);
  });

  it('with none there only shares', async () => {
    const t = await trio(db);
    await kept(t.h, t.bob);
    expect((await share(t.h, t.bob, true)).statusCode).toBe(200);
    expect(await sharedLines(t)).toHaveLength(1);
  });
});

describe('taking back', () => {
  it('is for the sharer or the owner, takes the list and the line, and is 204 with none', async () => {
    const t = await trio(db);
    await kept(t.h, t.bob);
    await share(t.h, t.bob);
    await added(t.h, t.ann, 'Soap');
    expect(errorOf(await takeBack(t.h, t.ann)).code).toBe('not_yours');
    expect((await takeBack(t.h, t.sam)).statusCode).toBe(204);
    expect((await takeBack(t.h, t.ann)).statusCode).toBe(204);
    expect((await read(t.h, t.bob)).statusCode).toBe(404);
    expect((await db.query('SELECT 1 FROM group_dinner_items')).rows).toEqual([]);
    expect(await sharedLines(t)).toEqual([]);
    expect((await share(t.h, t.bob)).statusCode).toBe(200);
    expect(await sharedLines(t)).toHaveLength(1);
    expect((await takeBack(t.h, t.bob)).statusCode).toBe(204);
  });
});

describe('the list', () => {
  it('takes what a member adds, by the word rules, and takes it off for its adder, the sharer or the owner', async () => {
    const t = await trio(db);
    await kept(t.h, t.bob);
    await share(t.h, t.bob);
    for (const item of ['100 kcal bars', '', 'x'.repeat(61)]) expect(errorOf(await add(t.h, t.ann, item)).code, item).toBe('invalid_request');
    const cat = await consented(t.h, 'Cat');
    expect((await add(t.h, cat, 'Soap')).statusCode).toBe(404); // in no group
    const mine = await added(t.h, t.ann, 'Soap');
    expect((await takeOff(t.h, t.ann, mine)).statusCode).toBe(204);
    const byBob = await added(t.h, t.ann, 'Soap');
    expect((await takeOff(t.h, t.bob, byBob)).statusCode).toBe(204);
    const bySam = await added(t.h, t.ann, 'Soap');
    expect((await takeOff(t.h, t.sam, bySam)).statusCode).toBe(204);
    const twice = [await added(t.h, t.sam, 'Soap'), await added(t.h, t.sam, 'Soap')];
    expect(twice[0]).not.toBe(twice[1]);
    expect(errorOf(await takeOff(t.h, t.ann, twice[0] ?? '')).code).toBe('not_yours');
    const own = await lineCalled(t.h, t.bob, 'red onions');
    for (const who of [t.sam, t.bob, t.ann]) expect(errorOf(await takeOff(t.h, who, own.id)).code).toBe('not_yours');
    expect((await takeOff(t.h, t.ann, MISSING_ID)).statusCode).toBe(204);
  });

  it('answers for a week with no dinners, and for an id that is no line', async () => {
    const t = await sharedTrio(db);
    expect(errorOf(await add(t.h, t.bob, 'Soap', NEXT_WEEK)).code).toBe('not_found');
    expect(errorOf(await tick(t.h, t.bob, MISSING_ID)).code).toBe('item_not_found');
    expect(errorOf(await tick(t.h, t.bob, 'x')).code).toBe('invalid_request');
    expect(errorOf(await takeOff(t.h, t.bob, 'x')).code).toBe('invalid_request');
    await takeBack(t.h, t.sam);
    expect(errorOf(await tick(t.h, t.bob, MISSING_ID)).code).toBe('not_found');
    expect((await takeOff(t.h, t.bob, MISSING_ID)).statusCode).toBe(204);
  });

  it('holds 40 added at once: of the 40th and 41st sent together, one is list_full', async () => {
    const t = await sharedTrio(db);
    for (let at = 1; at <= 39; at += 1) await added(t.h, t.bob, `Thing ${at}`);
    const both = await Promise.all([add(t.h, t.bob, 'Fortieth'), add(t.h, t.ann, 'Forty first')]);
    expect(both.map((answer) => answer.statusCode).sort()).toEqual([201, 409]);
    expect(errorOf(both.find((answer) => answer.statusCode === 409)!).code).toBe('list_full');
    expect((await viewed(t.h, t.sam)).list).toHaveLength(42);
  });
});

describe('the wording 2027-06', () => {
  it('is needed to add and to tick, and never to read, take off or take back', async () => {
    const t = await sharedTrio(db);
    const cat = await joinsNow(t.h, t.sam, 'Cat');
    const { id } = await lineCalled(t.h, cat, 'red onions');
    for (const answer of [await add(t.h, cat, 'Soap'), await tick(t.h, cat, id)]) {
      expect([answer.statusCode, errorOf(answer).code]).toEqual([403, 'shared_consent_required']);
    }
    expect((await takeOff(t.h, cat, MISSING_ID)).statusCode).toBe(204);
    expect(errorOf(await takeBack(t.h, cat)).code).toBe('not_yours');
    expect((await lineCalled(t.h, t.sam, 'red onions')).ticked).toBeNull();
  });
});

describe('another group', () => {
  it('sees and touches nothing of these, by week, by line or by report', async () => {
    const t = await sharedTrio(db);
    const { id: dinnersId } = await viewed(t.h, t.sam);
    const { id: lineId } = await lineCalled(t.h, t.sam, 'red onions');
    const cat = await consented(t.h, 'Cat');
    await agreedToShared(t.h, cat);
    await agreedToMore(t.h, cat);
    await startGroup(t.h, cat, { ...GROUP_BODY, name: 'Other' });
    expect(errorOf(await read(t.h, cat)).code).toBe('not_found');
    const named = await t.h.request({ method: 'GET', url: `/v1/groups/current/dinners/${WEEK}?group=${t.groupId}`, headers: cat.headers });
    expect(errorOf(named).code).toBe('no_group');
    await kept(t.h, cat);
    expect((await share(t.h, cat)).statusCode).toBe(200);
    expect(errorOf(await tick(t.h, cat, lineId)).code).toBe('item_not_found');
    expect((await takeOff(t.h, cat, lineId)).statusCode).toBe(204);
    const reported = await report(t.h, cat, { target: { type: 'dinners', id: dinnersId }, reason: 'offensive' });
    expect(errorOf(reported).code).toBe('item_not_found');
    expect((await lineCalled(t.h, t.sam, 'red onions')).ticked).toBeNull();
  });

  it('is named by a write when the person is in two, and a person who left is in none', async () => {
    const t = await sharedTrio(db);
    await startGroup(t.h, t.bob, { ...GROUP_BODY, name: 'Other' });
    expect(errorOf(await add(t.h, t.bob, 'Soap')).code).toBe('group_needed');
    const added = await t.h.request({
      method: 'POST', url: `/v1/groups/current/dinners/${WEEK}/list?group=${t.groupId}`, headers: t.bob.headers,
      payload: { aisle: 'other', item: 'Soap', amount: null },
    });
    expect(added.statusCode).toBe(201);
    expect((await leave(t.h, t.ann)).statusCode).toBe(204);
    for (const answer of [await read(t.h, t.ann), await add(t.h, t.ann, 'Tea'), await takeBack(t.h, t.ann)]) {
      expect(errorOf(answer).code).toBe('no_group');
    }
  });
});

describe('Today', () => {
  const tonight = async (t: Trio) =>
    (await t.h.request({ method: 'GET', url: '/v1/today', headers: t.bob.headers })).json<{ dinnerTonight: unknown }>().dinnerTonight;

  it("has tonight's dinner on the group's clock, and null on a night with none", async () => {
    const t = await sharedTrio(db);
    const title = dinnersFor('tue').nights[0]?.recipe.title;
    expect(await tonight(t)).toEqual({ title, by: { memberId: t.samId, displayName: 'Sam', you: false } });
    setClock(t.h, '2027-01-13T10:00:00Z'); // Wednesday: no night
    expect(await tonight(t)).toBeNull();
    await kept(t.h, t.sam, dinnersFor('mon'), NEXT_WEEK);
    expect((await share(t.h, t.sam, false, NEXT_WEEK)).statusCode).toBe(200);
    await db.query("UPDATE groups SET time_zone = 'Pacific/Auckland'");
    setClock(t.h, '2027-01-17T11:30:00Z'); // Sunday in UTC, Monday the 18th in Auckland
    expect(await tonight(t)).toMatchObject({ title });
  });
});

describe('a report', () => {
  const reported = (t: Trio, who: 'bob' | 'ann', id: string) =>
    report(t.h, t[who], { target: { type: 'dinners', id }, reason: 'offensive' });

  it("keeps every text the reporter can see, with the writer's person and no name of who added", async () => {
    const t = await sharedTrio(db);
    await added(t.h, t.ann, 'Rude words');
    const { id } = await viewed(t.h, t.bob);
    const first = await reported(t, 'bob', id);
    expect(first.statusCode).toBe(201);
    const again = await reported(t, 'bob', id);
    expect([again.statusCode, again.json()]).toEqual([200, first.json()]);
    const rows = (await db.query('SELECT target, target_id, group_id, author_person_id, author_coach, words FROM reports')).rows;
    expect(rows).toEqual([expect.objectContaining({ target: 'dinners', target_id: id, group_id: t.groupId, author_person_id: t.sam.id, author_coach: null })]);
    const words = String((rows[0] as { words: string }).words);
    for (const text of ['Rude words', 'red onions', 'chickpeas', dinnersFor('mon').nights[0]?.recipe.title ?? '']) expect(words).toContain(text);
    expect(words).not.toContain('Ann');
    expect(errorOf(await reported(t, 'ann', MISSING_ID)).code).toBe('item_not_found');
  });
});

describe('the jobs', () => {
  const left = async () => (await db.query('SELECT week_monday::text AS week FROM group_dinners')).rows;

  it("deletes a group's dinners 14 days after the week's Sunday, on the group's clock", async () => {
    const t = await sharedTrio(db);
    await added(t.h, t.bob, 'Soap');
    setClock(t.h, '2027-01-31T23:59:00Z'); // the 14th day after Sunday 17 January
    await t.h.jobs();
    expect(await left()).toEqual([{ week: WEEK }]);
    setClock(t.h, '2027-02-01T00:01:00Z');
    await t.h.jobs();
    expect(await left()).toEqual([]);
    expect((await db.query('SELECT 1 FROM group_dinner_items')).rows).toEqual([]);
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
