// Big nights told to a group (docs/api.md, "Big nights"), on the real schema: told, changed, taken
// back; the one push at 16:00 on the day and who it passes over; the person's own in Today; gone two
// days after. The night of these tests is Saturday 16 January 2027.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ROOMY, takeNightBack, tellNight, three, ANA, BOB, SAM } from './support/ahead.js';
import { block, memberIdOf, pushedTo, putNotifications, putSharing, timeline } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { agreedToMore, consented, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { getJson, joinsNow, setClock } from './support/season.js';
import { call, inGroup, twoGroups } from './support/several.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const SATURDAY = '2027-01-16';
const PUSH = "Sam's big night is tonight. Back them.";
const told = (h: Harness, token: string): string[] => pushedTo(h, token).filter((body) => body.includes('big night'));
const rows = async (sql: string): Promise<readonly unknown[]> => (await db.query(sql)).rows;
const nightsIn = async (h: Harness, who: Someone) => (await timeline(h, who)).items.filter((item) => item.type === 'big_night');

async function jobsAt(h: Harness, iso: string): Promise<void> {
  setClock(h, iso);
  await h.jobs();
  await h.idle();
}

describe('a night told to the group', () => {
  it('is a line with its date and kind, changed in place, cheered, and taken back with its line', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    expect((await tellNight(h, sam, SATURDAY, 'wedding')).statusCode).toBe(204);
    const [line] = await nightsIn(h, bob);
    expect(line?.data).toEqual({
      member: { memberId: await memberIdOf(h, sam), displayName: 'Sam', you: false },
      date: SATURDAY,
      kind: 'wedding',
      cheers: { count: 0, you: false, by: [] },
    });
    const cheer = { method: 'PUT' as const, url: `/v1/groups/current/chat/events/${line?.id ?? ''}/cheer` };
    expect((await h.request({ ...cheer, headers: bob.headers })).statusCode).toBe(204);
    expect((await tellNight(h, sam, SATURDAY, 'match')).statusCode).toBe(204);
    expect(await nightsIn(h, bob)).toMatchObject([{ id: line?.id, data: { kind: 'match', cheers: { count: 1 } } }]);
    await h.idle();
    expect(told(h, BOB)).toEqual([]);
    const page = await timeline(h, bob);
    for (let times = 0; times < 2; times += 1) expect((await takeNightBack(h, sam, SATURDAY)).statusCode).toBe(204);
    expect((await timeline(h, bob, `?after=${page.after ?? ''}`)).gone).toEqual([line?.id]);
    expect(await rows('SELECT 1 FROM big_nights')).toEqual([]);
    expect(await rows('SELECT 1 FROM cheers')).toEqual([]);
    expect(h.logs.join('\n')).not.toMatch(/wedding|match|2027-01-16/);
  });

  it('is today to 13 days ahead, of a kind on the list, by one who agreed to the wording that names it', async () => {
    const h = await harness(db, ROOMY);
    const { sam } = await three(h);
    for (const date of ['2027-01-11', '2027-01-26']) expect(errorOf(await tellNight(h, sam, date)).code).toBe('day_closed');
    for (const date of ['2027-01-12', '2027-01-25']) expect((await tellNight(h, sam, date)).statusCode).toBe(204);
    expect(errorOf(await tellNight(h, sam, '2027-02-30')).code).toBe('invalid_request');
    expect(errorOf(await tellNight(h, sam, SATURDAY, 'leaving do')).code).toBe('invalid_request');
    const typed = await h.request({ method: 'PUT', url: `/v1/big-nights/${SATURDAY}`, headers: sam.headers, payload: { kind: 'other', note: 'Typed' } });
    expect(errorOf(typed).code).toBe('invalid_request');
    const cal = await joinsNow(h, sam, 'Cal');
    const refused = await tellNight(h, cal, SATURDAY);
    expect([refused.statusCode, errorOf(refused).code]).toEqual([403, 'more_consent_required']);
    const dee = await consented(h, 'Dee');
    await agreedToMore(h, dee);
    expect(errorOf(await tellNight(h, dee, SATURDAY)).code).toBe('no_group');
    expect(errorOf(await takeNightBack(h, dee, SATURDAY)).code).toBe('no_group');
    expect(await rows('SELECT 1 FROM big_nights')).toHaveLength(2);
  });

  it('is in Today for the person themselves, on the day only', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    await tellNight(h, sam, SATURDAY, 'birthday');
    const bigNight = async (who: Someone) => (await getJson<{ bigNight: unknown }>(h, who, '/v1/today')).bigNight;
    expect(await bigNight(sam)).toBeNull();
    setClock(h, '2027-01-16T09:00:00Z');
    expect([await bigNight(sam), await bigNight(bob)]).toEqual([{ kind: 'birthday' }, null]);
  });

  it('is in the list of the person who told it, from today on, whichever group knows', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    const nights = (who: Someone) => getJson<{ nights: readonly { groupId: string }[] }>(h, who, '/v1/big-nights');
    expect(await nights(sam)).toEqual({ nights: [] });
    await tellNight(h, sam, SATURDAY, 'wedding');
    await tellNight(h, sam, '2027-01-14', 'match');
    const groupId = (await nights(sam)).nights[0]?.groupId;
    expect(groupId).toEqual(expect.any(String));
    expect(await nights(sam)).toEqual({
      nights: [
        { date: '2027-01-14', kind: 'match', groupId },
        { date: SATURDAY, kind: 'wedding', groupId },
      ],
    });
    expect(await nights(bob)).toEqual({ nights: [] });
    setClock(h, '2027-01-15T09:00:00Z');
    expect(await nights(sam)).toEqual({ nights: [{ date: SATURDAY, kind: 'wedding', groupId }] });
    await takeNightBack(h, sam, SATURDAY);
    expect(await nights(sam)).toEqual({ nights: [] });
    const dee = await consented(h, 'Dee');
    expect(await nights(dee)).toEqual({ nights: [] });
  });

  it('goes two days after its date, its line and cheers with it', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    await tellNight(h, sam, SATURDAY);
    const [line] = await nightsIn(h, bob);
    await h.request({ method: 'PUT', url: `/v1/groups/current/chat/events/${line?.id ?? ''}/cheer`, headers: bob.headers });
    await jobsAt(h, '2027-01-17T23:59:00Z');
    expect(await nightsIn(h, bob)).toHaveLength(1);
    const page = await timeline(h, bob);
    await jobsAt(h, '2027-01-18T00:00:00Z');
    expect((await timeline(h, bob, `?after=${page.after ?? ''}`)).gone).toEqual([line?.id]);
    expect(await rows('SELECT 1 FROM big_nights')).toEqual([]);
    expect(await rows('SELECT 1 FROM cheers')).toEqual([]);
    expect(await rows("SELECT member_id, data FROM chat_events WHERE type = 'left'")).toEqual([{ member_id: null, data: {} }]);
  });
});

describe('the push at 16:00 on the day', () => {
  it('goes to the others once, however many servers run the job, and never after 17:00', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    await tellNight(h, sam, SATURDAY);
    await jobsAt(h, '2027-01-16T15:59:00Z');
    expect(h.expo.sent.filter((message) => message.body === PUSH)).toEqual([]);
    setClock(h, '2027-01-16T16:00:00Z');
    await Promise.all([h.jobs(), h.jobs()]);
    await jobsAt(h, '2027-01-16T16:30:00Z');
    expect([SAM, BOB, ANA].map((token) => told(h, token))).toEqual([[], [PUSH], [PUSH]]);
    const [line] = await nightsIn(h, bob);
    expect(h.expo.sent.find((message) => message.body === PUSH)?.data).toMatchObject({ kind: 'big_night', id: line?.id });
    expect(await rows("SELECT 1 FROM pushes WHERE kind = 'big_night'")).toHaveLength(2);

    await tellNight(h, bob, '2027-01-17');
    await jobsAt(h, '2027-01-17T17:00:00Z'); // the server was down for the hour
    expect(told(h, ANA)).toEqual([PUSH]);
  });

  it('is not kept for one in their quiet hours, nor sent to one who muted the group', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h);
    const settings = { muted: false, friendsCheckIns: true, quietHours: null };
    expect((await putNotifications(h, bob, { ...settings, quietHours: { from: '15:30', to: '16:15' } })).statusCode).toBe(200);
    expect((await putNotifications(h, ana, { ...settings, muted: true })).statusCode).toBe(200);
    await tellNight(h, sam, SATURDAY);
    for (const minute of ['00', '20', '59']) await jobsAt(h, `2027-01-16T16:${minute}:00Z`);
    expect([told(h, BOB), told(h, ANA)]).toEqual([[], []]);
  });

  it('reaches one who stepped back, about one who keeps check-ins private, and neither side of a block', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h);
    await putSharing(h, sam, { checkIns: false, dryDays: false, tellOnCheckIn: false });
    await putSharing(h, bob, { checkIns: true, dryDays: true, tellOnCheckIn: true, steppedBack: true });
    await tellNight(h, sam, SATURDAY);
    await tellNight(h, ana, SATURDAY);
    await block(h, sam, await memberIdOf(h, ana));
    await jobsAt(h, '2027-01-16T16:00:00Z');
    expect(told(h, BOB).sort()).toEqual(["Ana's big night is tonight. Back them.", PUSH]);
    expect([told(h, ANA), told(h, SAM)]).toEqual([[], []]);
    expect((await nightsIn(h, ana)).map((item) => (item.data?.member as { displayName: string }).displayName)).toEqual(['Ana']);
  });

  it('says nothing of a night told from 16:00 on, or taken back and told again', async () => {
    const h = await harness(db, ROOMY);
    const { sam, ana } = await three(h);
    await tellNight(h, sam, SATURDAY);
    await jobsAt(h, '2027-01-16T16:00:00Z');
    await tellNight(h, ana, SATURDAY);
    await takeNightBack(h, sam, SATURDAY);
    await tellNight(h, sam, SATURDAY);
    await jobsAt(h, '2027-01-16T16:05:00Z');
    expect(told(h, BOB)).toEqual([PUSH]);
  });
});

describe('a person in several groups', () => {
  it('tells one, chosen each time; telling another moves it; taking it back needs no group', async () => {
    const h = await harness(db, ROOMY);
    setClock(h, '2027-01-12T10:00:00Z');
    const { sam, cat, ana, lisbon, madrid } = await twoGroups(h);
    await agreedToMore(h, ana);
    const url = `/v1/big-nights/${SATURDAY}`;
    expect(errorOf(await call(h, ana, 'PUT', url, { kind: 'wedding' })).code).toBe('group_needed');
    expect((await call(h, ana, 'PUT', inGroup(url, lisbon), { kind: 'wedding' })).statusCode).toBe(204);
    expect([(await nightsIn(h, sam)).length, (await nightsIn(h, cat)).length]).toEqual([1, 0]);
    expect((await call(h, ana, 'PUT', inGroup(url, madrid), { kind: 'match' })).statusCode).toBe(204);
    expect([(await nightsIn(h, sam)).length, (await nightsIn(h, cat)).length]).toEqual([0, 1]);
    await Promise.all([lisbon, madrid].map((group) => call(h, ana, 'PUT', inGroup(url, group), { kind: 'match' })));
    expect(await rows('SELECT 1 FROM big_nights')).toHaveLength(1);
    expect((await nightsIn(h, sam)).length + (await nightsIn(h, cat)).length).toBe(1);
    setClock(h, '2027-01-16T09:00:00Z');
    for (const group of [lisbon, madrid]) {
      expect((await call(h, ana, 'GET', inGroup('/v1/today', group))).json()).toMatchObject({ bigNight: { kind: 'match' } });
    }
    expect((await takeNightBack(h, ana, SATURDAY)).statusCode).toBe(204);
    expect((await nightsIn(h, sam)).length + (await nightsIn(h, cat)).length).toBe(0);
  });
});
