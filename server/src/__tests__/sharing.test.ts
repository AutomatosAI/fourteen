// What the group sees (docs/api.md, "What the group sees"), the person's push settings, and the one
// consent rule for what Automatos is given: an event line of a member who has not agreed to the
// current wording, or of one who left, never reaches a coach's context, as the week table already
// left them out.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { BoardsView, TodayView } from '../scoring/index.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { leave, memberIdOf, postMessage, putNotifications, putSharing, timeline, type TimelineItem, type TimelinePage } from './support/actions.js';
import { consented } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { answerDry, checkIn, getJson, joinsNow, seasonGroup, setClock, setTargets } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const roomPosts = (h: Harness) =>
  h.core.calls().filter((call) => call.method === 'POST' && /\/api\/product-rooms\/[^/]+\/messages$/.test(call.url));

describe('what Automatos is given', () => {
  it('gives a coach no line of a member who has not agreed to the current wording, nor of one who left', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    setClock(h, '2027-01-12T08:00:00Z');
    const { sam } = await seasonGroup(h);
    const dana = await joinsNow(h, sam, 'Dana');
    const cal = await joinsNow(h, sam, 'Cal');
    const bob = await joinsNow(h, sam, 'Bob');
    setClock(h, '2027-01-12T10:00:00Z');
    for (const who of [dana, cal, bob]) await checkIn(h, who, { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'swim', source: 'manual' });
    await h.request({ method: 'POST', url: '/v1/pint', headers: dana.headers, payload: { tell: 'group' } });
    expect((await leave(h, cal)).statusCode).toBe(204);
    await db.query("UPDATE consents SET version = '2026-01' WHERE person_id = $1", [dana.id]);
    expect((await postMessage(h, sam, { text: 'Auto, how are we doing?', mentions: [{ type: 'coach', coach: 'auto' }] })).statusCode).toBe(200);
    const context = (roomPosts(h).at(-1)?.body as { appContext: string }).appContext;
    expect(context).toContain('"Bob" checked in: a swim (self-reported).');
    expect(context).toContain('"Bob" joined');
    for (const name of ['Dana', 'Cal']) expect(context).not.toContain(name);
  });
});

describe('GET and PUT /v1/me/sharing', () => {
  it('takes the three switches, all on at first, and refuses anything else', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    setClock(h, '2027-01-12T08:00:00Z');
    const { sam } = await seasonGroup(h);
    expect((await h.request({ method: 'GET', url: '/v1/me/sharing', headers: sam.headers })).json()).toEqual({
      checkIns: true,
      dryDays: true,
      tellOnCheckIn: true,
      tellOnStart: false,
      steppedBack: false,
      weight: null,
      steps: false,
      distance: false,
      league: false,
      goal: false,
    });
    const off = { checkIns: false, dryDays: true, tellOnCheckIn: false };
    const answered = { ...off, tellOnStart: false, steppedBack: false, weight: null, steps: false, distance: false, league: false, goal: false };
    expect((await putSharing(h, sam, off)).json()).toEqual(answered);
    expect((await h.request({ method: 'GET', url: '/v1/me/sharing', headers: sam.headers })).json()).toEqual(answered);
    const payloads = [{ checkIns: false }, { ...off, weight: 80 }, { ...off, weight: { counts: -1 } }, { ...off, dryDays: 'no' }, { ...off, steppedBack: 'yes' }, { ...off, steps: true }, { ...off, tellOnStart: null }];
    for (const payload of payloads) {
      expect(errorOf(await putSharing(h, sam, payload)).code).toBe('invalid_request');
    }
    const ana = await consented(h, 'Ana');
    expect(errorOf(await putSharing(h, ana, off)).code).toBe('no_group');
    expect(errorOf(await h.request({ method: 'GET', url: '/v1/me/sharing', headers: ana.headers })).code).toBe('no_group');
  });

  it("takes a person who shares neither off the boards and the other members' Today, and keeps their own figures", async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    setClock(h, '2027-01-11T08:00:00Z');
    const { sam } = await seasonGroup(h);
    const ana = await joinsNow(h, sam, 'Ana');
    await setTargets(h, ana, { sessionsAWeek: 3, dry: true });
    setClock(h, '2027-01-12T10:00:00Z');
    await answerDry(h, ana, '2027-01-12');
    await checkIn(h, ana, { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' });
    const anaMember = await memberIdOf(h, ana);
    expect((await putSharing(h, ana, { checkIns: false, dryDays: false, tellOnCheckIn: true })).statusCode).toBe(200);
    const boards = await getJson<BoardsView>(h, sam, '/v1/boards');
    const row = boards.people.find((person) => person.memberId === anaMember);
    expect(row).toMatchObject({ onScoreBoard: false, week: { score: null, outOf: null, sessions: null, dryDays: null } });
    expect(row?.season).toEqual({ score: null, sessions: null, dryDays: null });
    for (const board of [boards.boards.week, boards.boards.season]) {
      expect(JSON.stringify(board)).not.toContain(anaMember);
    }
    const samToday = await getJson<TodayView>(h, sam, '/v1/today');
    expect(samToday.group.trainedToday.find((entry) => entry.memberId === anaMember)?.trained).toBeNull();
    const own = await getJson<TodayView>(h, ana, '/v1/today');
    expect(own.week?.sessions.done).toBe(1);
    expect(own.group.trainedToday.find((entry) => entry.you)?.trained).toBe(true);
    expect((await timeline(h, sam)).items.some((item) => item.type === 'check_in')).toBe(false);
    expect((await timeline(h, ana)).items.some((item) => item.type === 'check_in')).toBe(true);
    await putSharing(h, ana, { checkIns: true, dryDays: true, tellOnCheckIn: true });
    const back = await getJson<BoardsView>(h, sam, '/v1/boards');
    expect(back.people.find((person) => person.memberId === anaMember)?.onScoreBoard).toBe(true);
  });
});

/** The one item of a type on a page. */
function lineOf(page: TimelinePage, type: string): TimelineItem {
  const found = page.items.find((item) => item.type === type);
  if (found === undefined) throw new Error(`No ${type} line.`);
  return found;
}

const holdersOf = (item: TimelineItem): string[] => ((item.data ?? {}).holders as { memberId: string }[]).map((holder) => holder.memberId);

describe('the crown and round-up lines', () => {

  it('name only the members on the score board now, come again in a poll when that changes, and hide a crown left with no holder', async () => {
    const h = await harness(db, { tuning: { personBurst: 100, writeBurst: 20 } });
    setClock(h, '2027-01-04T06:00:00Z');
    const { sam } = await seasonGroup(h);
    const ana = await joinsNow(h, sam, 'Ana');
    const anaMember = await memberIdOf(h, ana);
    for (const day of ['04', '05']) {
      setClock(h, `2027-01-${day}T20:00:00Z`);
      await checkIn(h, ana, { startedAt: `2027-01-${day}T07:00:00Z`, minutes: 45, type: 'run', source: 'health' });
    }
    setClock(h, '2027-01-10T19:00:00Z');
    await h.roundUps();
    setClock(h, '2027-01-11T12:00:00Z');
    await h.roundUps();
    const before = await timeline(h, sam);
    const crown = lineOf(before, 'crown');
    const roundUp = lineOf(before, 'round_up');
    expect(holdersOf(crown)).toEqual([anaMember]);
    expect(JSON.stringify(roundUp.data)).toContain(anaMember);
    expect((await putSharing(h, ana, { checkIns: true, dryDays: false, tellOnCheckIn: true })).statusCode).toBe(200);
    const poll = await timeline(h, sam, `?after=${String(before.after)}`);
    expect(poll.gone).toEqual([crown.id]);
    const cut = lineOf(poll, 'round_up');
    expect(cut.id).toBe(roundUp.id);
    expect(JSON.stringify(cut.data)).not.toContain(anaMember);
    expect(JSON.stringify(await timeline(h, ana))).not.toContain('"crown"');
    await putSharing(h, ana, { checkIns: true, dryDays: true, tellOnCheckIn: true });
    const back = await timeline(h, sam, `?after=${String(poll.after)}`);
    expect(back.items.map((item) => item.id).sort()).toEqual([crown.id, roundUp.id].sort());
  });
});

describe('GET and PUT /v1/me/notifications', () => {
  it('answers the defaults, takes all four, and keeps quiet hours as HH:MM on the group’s clock', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    setClock(h, '2027-01-12T08:00:00Z');
    const { sam } = await seasonGroup(h);
    const get = () => h.request({ method: 'GET', url: '/v1/me/notifications', headers: sam.headers }).then((answer) => answer.json<unknown>());
    expect(await get()).toEqual({ friendsCheckIns: true, friendsTrainingNow: true, quietHours: { from: '22:00', to: '07:00' }, muted: false });
    const set = { friendsCheckIns: false, friendsTrainingNow: true, quietHours: { from: '13:05', to: '14:00' }, muted: true };
    expect((await putNotifications(h, sam, set)).json()).toEqual(set);
    expect(await get()).toEqual(set);
    for (const quietHours of [{ from: '24:00', to: '07:00' }, { from: '7:00', to: '08:00' }, { from: '08:00', to: '08:00' }]) {
      expect(errorOf(await putNotifications(h, sam, { ...set, quietHours })).code).toBe('invalid_request');
    }
    expect(errorOf(await putNotifications(h, sam, { friendsCheckIns: true, muted: false })).code).toBe('invalid_request');
  });

  it('answers muted false with no group, and refuses a mute with no group 404 no_group', async () => {
    const h = await harness(db);
    const ana = await consented(h, 'Ana');
    const answer = await h.request({ method: 'GET', url: '/v1/me/notifications', headers: ana.headers });
    expect(answer.json<{ muted: boolean }>().muted).toBe(false);
    expect(errorOf(await putNotifications(h, ana, { friendsCheckIns: true, quietHours: null, muted: true })).code).toBe('no_group');
    expect((await putNotifications(h, ana, { friendsCheckIns: true, quietHours: null, muted: false })).statusCode).toBe(200);
  });
});
