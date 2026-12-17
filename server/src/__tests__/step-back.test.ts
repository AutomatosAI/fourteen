// Step back (docs/api.md, "Step back"). The one test of the hard rule: every answer another member
// can read, every line and every word given to a coach or the round-up is byte for byte the same for
// a person who stepped back as for one with both switches off. One world, Ana in every part of it;
// the other members read everything once with Ana stepped back (her switches on), and again after one
// PUT turns her switches off and her step back off, which changes nothing anyone else sees.
// Then the race's pushes, her own answers and the crown.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Response as Injected } from 'light-my-request';

import { WORKOUT } from '../book/__tests__/support/fixtures.js';
import { putCheckInPhoto, uploaded } from '../photos/__tests__/support/photo-calls.js';
import { harness, type Harness } from './support/harness.js';
import { memberIdOf, postMessage, pushedTo, putSharing, putToken, timeline, tokenFor } from './support/actions.js';
import { consented, GROUP_BODY, inviteCodeIn, joined, startGroup, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { answerDry, checkIn, joinsNow, seasonGroup, setClock, setTargets } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const ALL_ON = Object.freeze({ checkIns: true, dryDays: true, tellOnCheckIn: true, steppedBack: false });
const STEPPED_BACK = Object.freeze({ ...ALL_ON, steppedBack: true });
const BOTH_OFF = Object.freeze({ checkIns: false, dryDays: false, tellOnCheckIn: true, steppedBack: false });

type World = Readonly<{
  sam: Someone;
  bob: Someone;
  ana: Someone;
  invite: string;
  photoId: string;
  anaCheckIn: string;
  anaBook: string;
  cursor: string;
}>;

const turn = (when: string, type = 'run') => ({ startedAt: when, minutes: 40, type, source: 'manual' });

async function expectOk(answer: Promise<Injected>): Promise<void> {
  expect((await answer).statusCode).toBeLessThan(300);
}

/** Two weeks of a group of three: Ana with targets, dry days, check-ins, a check-in photo, a plan, a
 * pint told to the group, a workout shared and a message; a round-up and a crown written while she
 * shared. The cursor is a poll's from before her second week. */
async function aGroupWithAna(h: Harness): Promise<World> {
  setClock(h, '2027-01-04T06:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  const ana = await joinsNow(h, sam, 'Ana');
  for (const [who, name] of [[sam, 'sam'], [bob, 'bob'], [ana, 'ana']] as const) await expectOk(putToken(h, who, tokenFor(name)));
  for (const who of [ana, bob]) await expectOk(setTargets(h, who, { sessionsAWeek: 3, dry: true }));
  for (const day of ['04', '05', '06']) {
    setClock(h, `2027-01-${day}T20:00:00Z`);
    await expectOk(answerDry(h, ana, `2027-01-${day}`));
    await expectOk(checkIn(h, ana, turn(`2027-01-${day}T07:00:00Z`)));
  }
  await expectOk(checkIn(h, bob, turn('2027-01-06T07:00:00Z', 'swim')));
  setClock(h, '2027-01-10T19:00:00Z');
  await h.roundUps();
  setClock(h, '2027-01-11T12:00:00Z');
  await h.roundUps();
  const cursor = String((await timeline(h, sam)).after);
  await expectOk(answerDry(h, ana, '2027-01-11'));
  await expectOk(checkIn(h, ana, turn('2027-01-11T07:00:00Z')));
  const photo = await uploaded(h, ana);
  await expectOk(putCheckInPhoto(h, ana, '2027-01-11', { photoId: photo.id }));
  await expectOk(h.request({ method: 'PUT', url: '/v1/plans/2027-01-12', headers: ana.headers, payload: { part: 'morning', type: 'run' } }));
  await expectOk(h.request({ method: 'POST', url: '/v1/pint', headers: ana.headers, payload: { tell: 'group' } }));
  await expectOk(postMessage(h, ana, { text: 'Legs are gone.' }));
  const kept = await h.request({ method: 'POST', url: '/v1/book', headers: ana.headers, payload: { content: WORKOUT, by: 'trainer' } });
  await expectOk(h.request({ method: 'PUT', url: `/v1/book/${kept.json<{ item: { id: string } }>().item.id}/share`, headers: ana.headers }));
  await h.jobs();
  await h.idle();
  const invite = (await h.request({ method: 'POST', url: '/v1/groups/current/invite', headers: sam.headers })).json<{ code: string }>().code;
  const page = await timeline(h, sam);
  const anaMember = await memberIdOf(h, ana);
  const line = page.items.find((item) => item.type === 'check_in' && JSON.stringify(item.data).includes(anaMember));
  const book = page.items.find((item) => item.type === 'book');
  if (line === undefined || book === undefined) throw new Error('No check-in or book line of Ana.');
  return { sam, bob, ana, invite, photoId: photo.id, anaCheckIn: line.id, anaBook: book.id, cursor };
}

/** Everything a reader can read about the group, as status and body; an error by its code only (a
 * request id differs by call). */
async function readAs(h: Harness, world: World, who: Someone): Promise<string> {
  const urls = ['/v1/today', '/v1/boards', '/v1/groups/current', '/v1/groups/current/chat', `/v1/groups/current/chat?after=${world.cursor}`, '/v1/book', `/v1/invites/${world.invite}`, '/v1/blocks', `/v1/photos/${world.photoId}`];
  const reads: Injected[] = [];
  for (const url of urls) reads.push(await h.request({ method: 'GET', url, headers: who.headers }));
  const cheer = await h.request({ method: 'PUT', url: `/v1/groups/current/chat/events/${world.anaCheckIn}/cheer`, headers: who.headers });
  return JSON.stringify([...reads, cheer].map((answer) => [answer.statusCode, answer.statusCode < 300 ? answer.payload : answer.json<{ error: { code: string } }>().error.code]));
}

/** The kinds of the pushes sent to a person's token, in order. */
const kindsTo = (h: Harness, name: string): string[] =>
  h.expo.sent.filter((message) => message.to === tokenFor(name)).map((message) => String((message.data as { kind?: string } | undefined)?.kind));

const roomContexts = (h: Harness): string[] =>
  h.core
    .calls()
    .filter((call) => call.method === 'POST' && /\/api\/product-rooms\/[^/]+\/(messages|agent-posts)$/.test(call.url))
    .map((call) => (call.body as { appContext: string }).appContext);

/** Asks Auto for the first week's round-up again, on the Sunday evening it was first asked. */
async function roundUpAgain(h: Harness): Promise<void> {
  const now = h.clock.now;
  setClock(h, '2027-01-10T20:00:00Z');
  await db.query('UPDATE round_up_asks SET attempts = 0, done_at = NULL, message_id = NULL, next_try_at = $1', [h.clock.now]);
  await h.roundUps();
  await h.idle();
  h.clock.now = now;
}

/** The context a coach is given for a mention, and the round-up's for the same week. */
async function coachWords(h: Harness, world: World): Promise<string[]> {
  const before = roomContexts(h).length;
  await expectOk(postMessage(h, world.sam, { text: 'Auto, how are we doing?', mentions: [{ type: 'coach', coach: 'auto' }] }));
  await roundUpAgain(h);
  return roomContexts(h).slice(before);
}

describe('a person who stepped back', () => {
  it('is to everyone else exactly a person with both switches off, in every answer, line and word given to a coach', async () => {
    const h = await harness(db, { tuning: { personBurst: 1000, writeBurst: 100 } });
    const world = await aGroupWithAna(h);
    const sharing = await readAs(h, world, world.sam);
    await expectOk(putSharing(h, world.ana, STEPPED_BACK));
    const stepped = [await readAs(h, world, world.sam), await readAs(h, world, world.bob)];
    await expectOk(putSharing(h, world.ana, BOTH_OFF));
    const off = [await readAs(h, world, world.sam), await readAs(h, world, world.bob)];
    expect(stepped).toEqual(off);
    expect(stepped[0]).not.toEqual(sharing);
    for (const read of stepped) expect(read.toLowerCase()).not.toMatch(/stepped|step back/);
    await expectOk(putSharing(h, world.ana, STEPPED_BACK));
    const steppedWords = await coachWords(h, world);
    await expectOk(putSharing(h, world.ana, BOTH_OFF));
    const offWords = await coachWords(h, world);
    expect(steppedWords).toHaveLength(2);
    expect(steppedWords).toEqual(offWords);
    const [mention, roundUp] = steppedWords;
    expect(mention).not.toContain('"Ana" checked in');
    expect(roundUp).not.toContain('Ana');
  });

  it('is the same in a group she stepped back from while she still shares in a second group', async () => {
    const h = await harness(db, { tuning: { personBurst: 1000, writeBurst: 100 } });
    const world = await aGroupWithAna(h);
    const first = (await h.request({ method: 'GET', url: '/v1/groups/current', headers: world.sam.headers })).json<{ group: { id: string } }>().group.id;
    const cat = await consented(h, 'Cat');
    const second = await startGroup(h, cat, { ...GROUP_BODY, name: 'Second Wind' });
    await joined(h, world.ana, inviteCodeIn(second));
    await expectOk(checkIn(h, world.ana, turn('2027-01-11T07:00:00Z')));
    const sharingIn = (group: string, payload: object) =>
      h.request({ method: 'PUT', url: `/v1/me/sharing?group=${group}`, headers: world.ana.headers, payload });
    expect((await putSharing(h, world.ana, STEPPED_BACK)).statusCode).toBe(400);
    await expectOk(sharingIn(first, STEPPED_BACK));
    const stepped = [await readAs(h, world, world.sam), await readAs(h, world, world.bob)];
    await expectOk(sharingIn(first, BOTH_OFF));
    const off = [await readAs(h, world, world.sam), await readAs(h, world, world.bob)];
    expect(stepped).toEqual(off);
    await expectOk(sharingIn(first, STEPPED_BACK));
    const steppedWords = await coachWords(h, world);
    await expectOk(sharingIn(first, BOTH_OFF));
    const offWords = await coachWords(h, world);
    expect(steppedWords).toEqual(offWords);
    const inSecond = (await h.request({ method: 'GET', url: `/v1/me/sharing?group=${second.id}`, headers: world.ana.headers })).json<object>();
    expect(inSecond).toMatchObject({ ...ALL_ON });
    type Today = { group: { trainedToday: { displayName: string; trained: boolean | null }[] } };
    const catToday = (await h.request({ method: 'GET', url: '/v1/today', headers: cat.headers })).json<Today>();
    expect(catToday.group.trainedToday.find((row) => row.displayName === 'Ana')?.trained).toBe(true);
  });

  it("keeps her own Today and month as they were, and her switches for when she comes back", async () => {
    const h = await harness(db, { tuning: { personBurst: 1000, writeBurst: 100 } });
    const world = await aGroupWithAna(h);
    const own = async (): Promise<unknown[]> => {
      const today = (await h.request({ method: 'GET', url: '/v1/today', headers: world.ana.headers })).json<{ dry: unknown; week: unknown; pint: unknown }>();
      const days = (await h.request({ method: 'GET', url: '/v1/me/days?from=2027-01-01&to=2027-01-31', headers: world.ana.headers })).payload;
      return [today.dry, today.week, today.pint, days];
    };
    const before = await own();
    const answer = await putSharing(h, world.ana, { checkIns: false, dryDays: true, tellOnCheckIn: false, steppedBack: true });
    expect(answer.json()).toEqual({ checkIns: false, dryDays: true, tellOnCheckIn: false, tellOnStart: false, steppedBack: true, weight: null, steps: false, distance: false, league: false, goal: false });
    expect(await own()).toEqual(before);
    const back = await putSharing(h, world.ana, { checkIns: false, dryDays: true, tellOnCheckIn: false });
    expect(back.json()).toMatchObject({ steppedBack: true });
    const returned = await putSharing(h, world.ana, { ...ALL_ON });
    expect(returned.json()).toEqual({ ...ALL_ON, tellOnStart: false, weight: null, steps: false, distance: false, league: false, goal: false });
  });

  it('gives the crown to the next person at once, and takes it back when she comes back', async () => {
    const h = await harness(db, { tuning: { personBurst: 1000, writeBurst: 100 } });
    const world = await aGroupWithAna(h);
    const anaMember = await memberIdOf(h, world.ana);
    type Boards = { people: Array<{ memberId: string; holdsCrown: boolean; onScoreBoard: boolean }> };
    const holders = async (): Promise<string[]> =>
      (await h.request({ method: 'GET', url: '/v1/boards', headers: world.sam.headers })).json<Boards>().people.filter((row) => row.holdsCrown).map((row) => row.memberId);
    expect(await holders()).toContain(anaMember);
    await putSharing(h, world.ana, STEPPED_BACK);
    expect(await holders()).not.toContain(anaMember);
    await putSharing(h, world.ana, ALL_ON);
    expect(await holders()).toContain(anaMember);
  });
});

describe("the race's pushes", () => {
  it('do not reach a person who stepped back; mentions, messages, pints, round-ups and cheers still do', async () => {
    const h = await harness(db, { tuning: { personBurst: 1000, writeBurst: 100 } });
    const world = await aGroupWithAna(h);
    const { sam, bob, ana } = world;
    await putSharing(h, ana, STEPPED_BACK);
    const already = kindsTo(h, 'ana').length;
    setClock(h, '2027-01-12T10:00:00Z');
    await expectOk(checkIn(h, bob, turn('2027-01-12T07:00:00Z', 'swim')));
    await expectOk(h.request({ method: 'PUT', url: '/v1/plans/2027-01-13', headers: bob.headers, payload: { part: 'evening', type: null } }));
    setClock(h, '2027-01-12T18:00:00Z');
    await h.jobs();
    await h.idle();
    expect(kindsTo(h, 'sam')).toEqual(expect.arrayContaining(['check_in', 'plan', 'trained_today']));
    expect(kindsTo(h, 'ana').slice(already)).toEqual([]);
    setClock(h, '2027-01-12T19:00:00Z');
    await expectOk(postMessage(h, sam, { text: 'Hey Ana', mentions: [{ type: 'member', memberId: await memberIdOf(h, ana) }] }));
    setClock(h, '2027-01-12T19:30:00Z');
    await expectOk(postMessage(h, bob, { text: 'Evening all' }));
    await expectOk(h.request({ method: 'POST', url: '/v1/pint', headers: bob.headers, payload: { tell: 'group' } }));
    await expectOk(h.request({ method: 'PUT', url: `/v1/groups/current/chat/events/${world.anaBook}/cheer`, headers: bob.headers }));
    await roundUpAgain(h);
    expect([...kindsTo(h, 'ana').slice(already)].sort()).toEqual(['cheer', 'mention', 'message', 'pint', 'round_up']);
  });

  it("gives everyone else the same trained_today words as when she has both switches off", async () => {
    const h = await harness(db, { tuning: { personBurst: 1000, writeBurst: 100 } });
    const world = await aGroupWithAna(h);
    const sent = async (day: string, sharing: object): Promise<string[]> => {
      await putSharing(h, world.ana, sharing);
      setClock(h, `2027-01-${day}T10:00:00Z`);
      await expectOk(checkIn(h, world.bob, turn(`2027-01-${day}T07:00:00Z`, 'swim')));
      const before = pushedTo(h, tokenFor('sam')).length;
      setClock(h, `2027-01-${day}T18:00:00Z`);
      await h.jobs();
      await h.idle();
      return pushedTo(h, tokenFor('sam')).slice(before);
    };
    const stepped = await sent('13', STEPPED_BACK);
    expect(stepped.some((body) => body.includes('have trained today'))).toBe(true);
    expect(await sent('14', BOTH_OFF)).toEqual(stepped);
  });
});
