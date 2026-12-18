// "Training now" (docs/api.md; PRD-004 US-413): the two switches and who may turn theirs on, the one
// push, who it reaches and who it does not, and the members' Today for 90 minutes. The row behind it
// goes after 2 hours, with the switch, with the membership and with delete all.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PUSHES_A_DAY } from '../push/send.js';
import { block, deleteAll, leave, memberIdOf, postMessage, pushedTo, putNotifications, putSharing, putToken, tokenFor } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { agreedToMore, consented, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './support/season.js';
import { call, inGroup, twoGroups } from './support/several.js';
import { starts, TELLS, tellsOnStart, trainingSeenBy } from './support/training.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const [SAM, BOB, ANA, CAT] = [tokenFor('sam'), tokenFor('bob'), tokenFor('ana'), tokenFor('cat')];
const SAM_STARTS = 'Sam is training now. Join in?';
const ALL = Object.freeze({ friendsCheckIns: true, quietHours: null, muted: false });
const ROOMY = Object.freeze({ tuning: { personBurst: 200, writeBurst: 50 } });

type Three = Readonly<{ sam: Someone; bob: Someone; ana: Someone }>;

/** Sam, Bob and Ana in one group with a token each, at 10:00 on 12 January 2027, Sam telling the group. */
async function three(h: Harness): Promise<Three> {
  setClock(h, '2027-01-12T10:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  const ana = await joinsNow(h, sam, 'Ana');
  for (const [who, token] of [[sam, SAM], [bob, BOB], [ana, ANA]] as const) expect((await putToken(h, who, token)).statusCode).toBe(204);
  await tellsOnStart(h, sam);
  return { sam, bob, ana };
}

const later = (h: Harness, minutes: number): void => setClock(h, new Date(h.clock.now.getTime() + minutes * 60_000).toISOString());
const rowsIn = async (): Promise<number> => (await db.query('SELECT 1 FROM training_now')).rows.length;

describe('the switches', () => {
  it('"tell the group when I start" is off until turned on, and turning it on needs the wording that names it', async () => {
    const h = await harness(db, ROOMY);
    setClock(h, '2027-01-12T10:00:00Z');
    const { sam } = await seasonGroup(h);
    const bob = await joinsNow(h, sam, 'Bob');
    expect((await call(h, sam, 'GET', '/v1/me/sharing')).json()).toMatchObject({ tellOnStart: false });
    await starts(h, sam);
    expect(await trainingSeenBy(h, bob)).toEqual([]);
    const refused = await putSharing(h, sam, { ...TELLS, checkIns: false });
    expect([refused.statusCode, errorOf(refused).code]).toEqual([403, 'more_consent_required']);
    expect((await call(h, sam, 'GET', '/v1/me/sharing')).json()).toMatchObject({ checkIns: true, tellOnStart: false });
    expect((await putSharing(h, sam, { ...TELLS, tellOnStart: false })).statusCode).toBe(200);
    await agreedToMore(h, sam);
    expect((await putSharing(h, sam, TELLS)).json()).toMatchObject({ tellOnStart: true });
  });

  it("an older app's PUT, which names neither, leaves both as they were", async () => {
    const h = await harness(db, ROOMY);
    const { sam } = await three(h);
    expect((await putSharing(h, sam, { checkIns: true, dryDays: false, tellOnCheckIn: false })).json()).toMatchObject({ dryDays: false, tellOnStart: true });
    expect((await putNotifications(h, sam, { ...ALL, friendsTrainingNow: false })).json()).toEqual({ ...ALL, friendsTrainingNow: false });
    expect((await putNotifications(h, sam, { ...ALL, friendsCheckIns: false })).json()).toMatchObject({ friendsCheckIns: false, friendsTrainingNow: false });
    expect((await call(h, sam, 'GET', '/v1/me/notifications')).json()).toMatchObject({ friendsTrainingNow: false });
    expect(errorOf(await putNotifications(h, sam, { ...ALL, friendsTrainingNow: 'no' })).code).toBe('invalid_request');
  });
});

describe('POST /v1/training-now', () => {
  it('pushes the others in the group once, with the group and the kind only, and writes no line', async () => {
    const h = await harness(db, ROOMY);
    const { sam } = await three(h);
    const { group } = (await call(h, sam, 'GET', '/v1/groups/current')).json<{ group: { id: string; name: string } }>();
    const lines = async (): Promise<number> => (await db.query('SELECT 1 FROM chat_events')).rows.length;
    const before = await lines();
    await starts(h, sam);
    expect([pushedTo(h, SAM), pushedTo(h, BOB), pushedTo(h, ANA)]).toEqual([[], [SAM_STARTS], [SAM_STARTS]]);
    expect(h.expo.sent.at(-1)).toMatchObject({ title: group.name, data: { groupId: group.id, kind: 'training_now' } });
    expect(Object.keys(h.expo.sent.at(-1)?.data ?? {}).sort()).toEqual(['groupId', 'kind']);
    expect(await lines()).toBe(before);
    expect(h.logs.find((line) => line.includes('"training_now.told"'))).not.toContain('Sam');
  });

  it('answers 204 with no group, and takes no body but an empty one', async () => {
    const h = await harness(db, ROOMY);
    const alone = await consented(h, 'Alone');
    await starts(h, alone);
    expect((await call(h, alone, 'POST', '/v1/training-now', {})).statusCode).toBe(204);
    expect(errorOf(await call(h, alone, 'POST', '/v1/training-now', { type: 'run' })).code).toBe('invalid_request');
    expect(await rowsIn()).toBe(0);
  });

  it('pushes at most once in 3 hours, a second start inside them moving only Today', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    await starts(h, sam);
    later(h, 85);
    await starts(h, sam);
    later(h, 80);
    expect(await trainingSeenBy(h, bob)).toEqual(['Sam']);
    await h.jobs();
    later(h, 14); // 2 hours 59 after the first, which the job above must not have forgotten
    await starts(h, sam);
    expect(pushedTo(h, BOB).filter((body) => body === SAM_STARTS)).toHaveLength(1);
    later(h, 1);
    await starts(h, sam);
    expect(pushedTo(h, BOB).filter((body) => body === SAM_STARTS)).toHaveLength(2);
  });

  it('two starts at the same moment push once', async () => {
    const h = await harness(db, ROOMY);
    const { sam } = await three(h);
    await Promise.all([starts(h, sam), starts(h, sam)]);
    await h.idle();
    expect(pushedTo(h, BOB)).toEqual([SAM_STARTS]);
    expect(await rowsIn()).toBe(1);
  });

  it('a start that told nobody does not use up the 3 hours', async () => {
    const h = await harness(db, ROOMY);
    const { sam } = await three(h);
    await putSharing(h, sam, { ...TELLS, tellOnStart: false });
    await starts(h, sam);
    await putSharing(h, sam, TELLS);
    await starts(h, sam);
    expect(pushedTo(h, BOB)).toEqual([SAM_STARTS]);
  });
});

describe('who it does not reach', () => {
  it('a member who turned it off, muted the group, is in quiet hours or stepped back', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h);
    const cases: readonly (readonly [string, () => Promise<{ statusCode: number }>])[] = [
      ['off', () => putNotifications(h, ana, { ...ALL, friendsTrainingNow: false })],
      ['muted', () => putNotifications(h, ana, { ...ALL, friendsTrainingNow: true, muted: true })],
      ['quiet', () => putNotifications(h, ana, { ...ALL, quietHours: { from: '06:00', to: '21:00' } })],
      ['stepped back', () => putNotifications(h, ana, ALL).then(() => putSharing(h, ana, { ...TELLS, tellOnStart: false, steppedBack: true }))],
    ];
    for (const [name, change] of cases) {
      expect((await change()).statusCode, name).toBe(200);
      await starts(h, sam);
      later(h, 180);
      expect(pushedTo(h, ANA), name).toEqual([]);
    }
    expect(pushedTo(h, BOB)).toHaveLength(cases.length);
    expect(await trainingSeenBy(h, bob)).toEqual([]);
  });

  it(`a member who has had ${PUSHES_A_DAY} pushes that day`, async () => {
    const h = await harness(db, ROOMY);
    const { sam, ana } = await three(h);
    const mentions = [{ type: 'member', memberId: await memberIdOf(h, ana) }];
    for (let sent = 0; sent < PUSHES_A_DAY; sent += 1) await postMessage(h, sam, { text: `Ana ${sent}`, mentions });
    await h.idle();
    await starts(h, sam);
    expect(pushedTo(h, ANA)).toHaveLength(PUSHES_A_DAY);
    expect(pushedTo(h, ANA)).not.toContain(SAM_STARTS);
    expect(pushedTo(h, BOB)).toContain(SAM_STARTS);
  });

  it('someone the starter blocked, or who blocked the starter, on the push and on Today', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h);
    const cat = await joinsNow(h, sam, 'Cat');
    expect((await putToken(h, cat, CAT)).statusCode).toBe(204);
    expect((await block(h, sam, await memberIdOf(h, ana))).statusCode).toBe(204);
    expect((await block(h, bob, await memberIdOf(h, sam))).statusCode).toBe(204);
    await starts(h, sam);
    expect([pushedTo(h, ANA), pushedTo(h, BOB), pushedTo(h, CAT)]).toEqual([[], [], [SAM_STARTS]]);
    expect([await trainingSeenBy(h, ana), await trainingSeenBy(h, bob), await trainingSeenBy(h, cat)]).toEqual([[], [], ['Sam']]);
  });

  it('anybody, while the starter keeps check-ins private or has stepped back', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    for (const change of [{ ...TELLS, checkIns: false }, { ...TELLS, steppedBack: true }]) {
      expect((await putSharing(h, sam, { ...TELLS, steppedBack: false })).statusCode).toBe(200);
      await starts(h, sam);
      const heard = pushedTo(h, BOB).length;
      expect(await trainingSeenBy(h, bob)).toEqual(['Sam']);
      expect((await putSharing(h, sam, change)).statusCode).toBe(200);
      expect([await trainingSeenBy(h, bob), await rowsIn()]).toEqual([[], 0]);
      later(h, 181);
      await starts(h, sam);
      expect([pushedTo(h, BOB).length, await trainingSeenBy(h, bob), await rowsIn()]).toEqual([heard, [], 0]);
    }
  });
});

describe('two groups', () => {
  it('a friend in both is pushed once and sees it in each; the switch is each group’s own', async () => {
    const h = await harness(db, ROOMY);
    setClock(h, '2027-01-12T10:00:00Z');
    const { sam, cat, ana, lisbon, madrid } = await twoGroups(h);
    const { code } = (await h.request({ method: 'POST', url: inGroup('/v1/groups/current/invite', madrid), headers: cat.headers })).json<{ code: string }>();
    expect((await call(h, sam, 'POST', `/v1/invites/${code}/join`)).statusCode).toBe(200);
    for (const [who, token] of [[sam, SAM], [cat, CAT], [ana, ANA]] as const) await putToken(h, who, token);
    await tellsOnStart(h, ana, lisbon);
    await starts(h, ana);
    expect([pushedTo(h, SAM), pushedTo(h, CAT)]).toEqual([['Ana is training now. Join in?'], []]);
    expect([await trainingSeenBy(h, sam, lisbon), await trainingSeenBy(h, sam, madrid)]).toEqual([['Ana'], []]);
    later(h, 180);
    await tellsOnStart(h, ana, madrid);
    await starts(h, ana);
    expect([pushedTo(h, SAM).length, pushedTo(h, CAT)]).toEqual([2, ['Ana is training now. Join in?']]);
    expect([await trainingSeenBy(h, sam, lisbon), await trainingSeenBy(h, sam, madrid)]).toEqual([['Ana'], ['Ana']]);
    expect((await call(h, ana, 'POST', inGroup('/v1/groups/current/leave', madrid))).statusCode).toBe(204);
    expect([await rowsIn(), await trainingSeenBy(h, sam, lisbon), await trainingSeenBy(h, sam, madrid)]).toEqual([1, ['Ana'], []]);
  });
});

describe('Today and the row', () => {
  it('shows the others for 90 minutes, never the reader, and the row is gone after 2 hours', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob } = await three(h);
    await starts(h, sam);
    const member = await memberIdOf(h, sam);
    later(h, 89);
    expect((await call(h, bob, 'GET', '/v1/today')).json()).toMatchObject({ trainingNow: [{ memberId: member, displayName: 'Sam', you: false }] });
    expect(await trainingSeenBy(h, sam)).toEqual([]);
    later(h, 1);
    expect(await trainingSeenBy(h, bob)).toEqual([]);
    await h.jobs();
    expect(await rowsIn()).toBe(1);
    later(h, 30);
    await h.jobs();
    expect(await rowsIn()).toBe(0);
    const told = async (): Promise<readonly unknown[]> => (await db.query('SELECT id FROM people WHERE training_told_at IS NOT NULL')).rows;
    expect(await told()).toHaveLength(1);
    later(h, 60);
    await h.jobs();
    expect(await told()).toEqual([]);
  });

  it('goes with the membership and with delete all', async () => {
    const h = await harness(db, ROOMY);
    const { sam, bob, ana } = await three(h);
    await tellsOnStart(h, bob);
    await starts(h, sam);
    later(h, 1);
    await starts(h, bob);
    expect(await trainingSeenBy(h, ana)).toEqual(['Sam', 'Bob']);
    expect((await leave(h, bob)).statusCode).toBe(204);
    expect([await rowsIn(), await trainingSeenBy(h, ana)]).toEqual([1, ['Sam']]);
    expect((await deleteAll(h, sam)).statusCode).toBe(204);
    expect([await rowsIn(), await trainingSeenBy(h, ana)]).toEqual([0, []]);
  });
});
