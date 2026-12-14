// Block and report (docs/api.md, "Block" and "Report"). A block filters the timeline for the
// blocker only (a quote of the blocked person marked replyHidden), holds by person across a leave
// and a return, and never touches the boards. A report of a group item keeps its words here; one of
// a private reply goes to Automatos with no words kept; the hourly limit, the contact's webhook and
// the retention job.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { json } from '../automatos/__tests__/support/fake-core.js';
import type { BoardsView } from '../scoring/index.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { block, leave, memberIdOf, postMessage, report, timeline, type TimelineItem } from './support/actions.js';
import { consented, joined, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { framesIn } from './support/streams.js';
import { checkIn, getJson, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

type Three = Readonly<{ sam: Someone; bob: Someone; ana: Someone }>;

async function three(h: Harness): Promise<Three> {
  setClock(h, '2027-01-12T09:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  const ana = await joinsNow(h, sam, 'Ana');
  setClock(h, '2027-01-12T10:00:00Z');
  return { sam, bob, ana };
}

async function said(h: Harness, who: Someone, payload: object): Promise<string> {
  const answer = await postMessage(h, who, payload);
  expect(answer.statusCode).toBe(201);
  await h.idle();
  return answer.json<{ item: { id: string } }>().item.id;
}

const bySomeone = (items: readonly TimelineItem[], memberId: string): TimelineItem[] =>
  items.filter((item) => JSON.stringify(item).includes(memberId));

describe('block', () => {
  it("hides the blocked person's messages and lines from the blocker only, and marks a quote of theirs", async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const { sam, bob, ana } = await three(h);
    const bobMember = await memberIdOf(h, bob);
    await checkIn(h, bob, { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' });
    const bobSaid = await said(h, bob, { text: 'MARK-BOB' });
    const samSaid = await said(h, sam, { text: 'Fair.', replyTo: bobSaid });
    expect((await block(h, ana, bobMember)).statusCode).toBe(204);
    const anaSees = await timeline(h, ana);
    expect(bySomeone(anaSees.items, bobMember)).toEqual([]);
    expect(JSON.stringify(anaSees)).not.toContain('MARK-BOB');
    expect(anaSees.items.find((item) => item.id === samSaid)).toMatchObject({ replyTo: bobSaid, replyHidden: true });
    const samSees = await timeline(h, sam);
    expect(samSees.items.find((item) => item.id === samSaid)).toMatchObject({ replyHidden: false });
    expect(bySomeone(samSees.items, bobMember).length).toBeGreaterThan(0);
    const bobSees = await timeline(h, bob);
    expect(bobSees.items.some((item) => item.id === bobSaid)).toBe(true);
    const boards = await getJson<BoardsView>(h, ana, '/v1/boards');
    expect(boards.people.map((person) => person.memberId)).toContain(bobMember);
  });

  it('lists, refuses oneself and a stranger, holds across a leave and a return, and lifts with DELETE', async () => {
    const h = await harness(db, { tuning: { personBurst: 100, writeBurst: 50 } });
    const { sam, bob, ana } = await three(h);
    const bobMember = await memberIdOf(h, bob);
    expect(errorOf(await block(h, ana, await memberIdOf(h, ana))).code).toBe('invalid_request');
    expect(errorOf(await block(h, ana, '00000000-0000-4000-8000-000000000000')).code).toBe('member_not_found');
    expect(errorOf(await block(h, ana, 'nope')).code).toBe('member_not_found');
    expect((await block(h, ana, bobMember)).statusCode).toBe(204);
    expect((await block(h, ana, bobMember)).statusCode).toBe(204);
    const list = () => h.request({ method: 'GET', url: '/v1/blocks', headers: ana.headers }).then((answer) => answer.json<unknown>());
    expect(await list()).toEqual({ blocks: [{ memberId: bobMember, displayName: 'Bob' }] });
    const invite = (await h.request({ method: 'POST', url: '/v1/groups/current/invite', headers: sam.headers })).json<{ code: string }>().code;
    expect((await leave(h, bob)).statusCode).toBe(204);
    expect(await list()).toEqual({ blocks: [] });
    await joined(h, bob, invite);
    const back = await memberIdOf(h, bob);
    expect(await list()).toEqual({ blocks: [{ memberId: back, displayName: 'Bob' }] });
    await said(h, bob, { text: 'MARK-BACK' });
    expect(JSON.stringify(await timeline(h, ana))).not.toContain('MARK-BACK');
    expect((await block(h, ana, back, 'DELETE')).statusCode).toBe(204);
    expect((await block(h, ana, back, 'DELETE')).statusCode).toBe(204);
    expect(await list()).toEqual({ blocks: [] });
    expect(JSON.stringify(await timeline(h, ana))).toContain('MARK-BACK');
  });
});

const reportRows = async () =>
  (await db.query('SELECT target, target_id, words, reason, note, author_person_id, author_coach, reporter_id FROM reports ORDER BY reported_at'))
    .rows;

describe('POST /v1/reports', () => {
  it('keeps a group message with its words, once a person, tells the contact, and logs no words', async () => {
    const h = await harness(db, { tuning: { writeBurst: 50 } });
    const { sam, bob } = await three(h);
    const bobSaid = await said(h, bob, { text: 'MARK-WORDS not nice' });
    const first = await report(h, sam, { itemId: bobSaid, reason: 'offensive', note: 'MARK-NOTE' });
    expect(first.statusCode).toBe(201);
    const { reportId } = first.json<{ reportId: string }>();
    const again = await report(h, sam, { itemId: bobSaid, reason: 'harmful' });
    expect([again.statusCode, again.json()]).toEqual([200, { reportId }]);
    expect(await reportRows()).toEqual([
      {
        target: 'message',
        target_id: bobSaid,
        words: 'MARK-WORDS not nice',
        reason: 'offensive',
        note: 'MARK-NOTE',
        author_person_id: bob.id,
        author_coach: null,
        reporter_id: sam.id,
      },
    ]);
    await h.idle();
    expect(h.webhook.posted).toEqual([{ reportId, kind: 'message', reason: 'offensive', time: '2027-01-12T10:00:00.000Z' }]);
    expect(h.logs.join('\n')).not.toMatch(/MARK-WORDS|MARK-NOTE/);
  });

  it('keeps an event line with no words, and refuses an item the caller cannot read, a bad reason and no group', async () => {
    const h = await harness(db, { tuning: { writeBurst: 50 } });
    const { sam, bob, ana } = await three(h);
    await checkIn(h, bob, { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' });
    const line = (await timeline(h, sam)).items.find((item) => item.type === 'check_in');
    expect((await report(h, sam, { itemId: line?.id, reason: 'privacy' })).statusCode).toBe(201);
    expect((await reportRows())[0]).toMatchObject({ target: 'event', words: null, author_person_id: bob.id });
    expect((await block(h, ana, await memberIdOf(h, bob))).statusCode).toBe(204);
    expect(errorOf(await report(h, ana, { itemId: line?.id, reason: 'privacy' })).code).toBe('item_not_found');
    expect(errorOf(await report(h, sam, { itemId: 'no-such-item', reason: 'other' })).code).toBe('item_not_found');
    expect(errorOf(await report(h, sam, { itemId: line?.id, reason: 'boring' })).code).toBe('invalid_request');
    expect(errorOf(await report(h, sam, { itemId: line?.id, reason: 'other', note: 'x'.repeat(501) })).code).toBe('invalid_request');
    const loner = await consented(h, 'Lo');
    expect(errorOf(await report(h, loner, { itemId: line?.id, reason: 'other' })).code).toBe('no_group');
  });

  it("passes a private reply's report to Automatos for that person and keeps it with no words", async () => {
    const h = await harness(db, { tuning: { writeBurst: 50 } });
    const ana = await consented(h, 'Ana');
    const turn = await h.request({ method: 'POST', url: '/v1/coaches/trainer/turns', headers: ana.headers, payload: { text: 'Knees?' } });
    const end = framesIn(turn.payload).at(-1);
    const replyId = (end?.kind === 'data' ? end.data.replyId : null) as string;
    const made = await report(h, ana, { coach: 'trainer', replyId, reason: 'inaccurate', note: 'Wrong.' });
    expect(made.statusCode).toBe(201);
    expect(h.core.world.reports.map((one) => one.body)).toEqual([
      { target_type: 'message', target_id: replyId, reason: 'inaccurate', note: 'Wrong.', end_user_id: ana.id },
    ]);
    expect(await reportRows()).toMatchObject([{ target: 'private_reply', words: null, author_coach: 'trainer', reporter_id: ana.id }]);
    expect((await report(h, ana, { coach: 'trainer', replyId, reason: 'inaccurate' })).statusCode).toBe(200);
    const unknown = '00000000-0000-4000-8000-999999999999';
    expect(errorOf(await report(h, ana, { coach: 'trainer', replyId: unknown, reason: 'other' })).code).toBe('item_not_found');
    h.core.answerWith(() => Promise.resolve(json(500, {})));
    const other = '00000000-0000-4000-8000-999999999998';
    expect(errorOf(await report(h, ana, { coach: 'chef', replyId: other, reason: 'other' })).code).toBe('automatos_unavailable');
  });

  it('holds a person to REPORTS_PER_HOUR, logs a webhook failure by kind, and deletes reports past their time', async () => {
    const h = await harness(db, { reportsPerHour: 2, tuning: { writeBurst: 50 } });
    const { sam, bob } = await three(h);
    h.webhook.failing = true;
    const ids = [await said(h, bob, { text: 'a' }), await said(h, bob, { text: 'b' }), await said(h, bob, { text: 'c' })];
    expect((await report(h, sam, { itemId: ids[0], reason: 'other' })).statusCode).toBe(201);
    expect((await report(h, sam, { itemId: ids[1], reason: 'other' })).statusCode).toBe(201);
    const over = await report(h, sam, { itemId: ids[2], reason: 'other' });
    expect(errorOf(over).code).toBe('limit_reached');
    expect(Number(over.headers['retry-after'])).toBeGreaterThan(0);
    await h.idle();
    expect(h.logs.filter((line) => line.includes('"report.webhook_failed"'))).toHaveLength(2);
    setClock(h, '2027-04-12T10:00:00Z');
    await h.jobs();
    expect(await reportRows()).toHaveLength(2);
    setClock(h, '2027-04-12T10:00:01Z');
    await h.jobs();
    expect(await reportRows()).toEqual([]);
  });
});
