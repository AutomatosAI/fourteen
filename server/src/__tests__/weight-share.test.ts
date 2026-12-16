// Share as percent (docs/api.md, "Share as percent"): PUT and DELETE /v1/me/weight-share, the figure
// that counts across the season's weeks, that only a start turns sharing on (an update on its way
// when the person stops never brings it back), the weight board in GET /v1/boards, what is kept
// (never the percent sent), when the figures go, and that a percent reaches nothing else: no log
// line, no line on the timeline, no push, nothing sent to Automatos.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { BoardsView } from '../scoring/index.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { deleteAll, leave, memberIdOf, postMessage, putSharing, putToken, timeline, tokenFor } from './support/actions.js';
import { consented, joined, signedUp, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { getJson, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

type WeightBoard = { people: Array<{ memberId: string; displayName: string; counts: number; rank: number }> } | null;

/** The person's own tap on the switch: turns sharing on, or brings it up to date. */
function share(h: Harness, who: Someone, percent: unknown) {
  return h.request({ method: 'PUT', url: '/v1/me/weight-share', headers: who.headers, payload: { percent, start: true } });
}

/** The phone bringing a share up to date: never turns it on. */
function update(h: Harness, who: Someone, percent: number) {
  return h.request({ method: 'PUT', url: '/v1/me/weight-share', headers: who.headers, payload: { percent } });
}

function stop(h: Harness, who: Someone) {
  return h.request({ method: 'DELETE', url: '/v1/me/weight-share', headers: who.headers });
}

const weightBoardOf = (h: Harness, who: Someone): Promise<WeightBoard> =>
  getJson<BoardsView & { weight: WeightBoard }>(h, who, '/v1/boards').then((boards) => boards.weight);

const sharingOf = (h: Harness, who: Someone) => getJson<{ weight: { counts: number } | null }>(h, who, '/v1/me/sharing');

async function rowsKept(): Promise<readonly unknown[]> {
  return (await db.query('SELECT season_id, week::text AS week, counts, base FROM weight_shares ORDER BY counts')).rows;
}

async function columnsKept(): Promise<string[]> {
  const result = await db.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'weight_shares' ORDER BY column_name");
  return result.rows.map((row) => (row as { column_name: string }).column_name);
}

/** A person who agreed only to the wording before the one that names the health figures. */
async function onTheOlderWording(h: Harness, owner: Someone): Promise<Someone> {
  const person = await signedUp(h);
  expect((await h.request({ method: 'POST', url: '/v1/consent', headers: person.headers, payload: { version: '2027-02' } })).statusCode).toBe(200);
  await h.request({ method: 'PUT', url: '/v1/me/name', headers: person.headers, payload: { displayName: 'Old' } });
  const invite = await h.request({ method: 'POST', url: '/v1/groups/current/invite', headers: owner.headers });
  await joined(h, person, invite.json<{ code: string }>().code);
  return person;
}

describe('PUT /v1/me/weight-share', () => {
  it("counts the contract's example across the season's weeks, and keeps the figure, never the percent sent", async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    setClock(h, '2027-01-05T08:00:00Z');
    const { sam } = await seasonGroup(h);
    expect(await sharingOf(h, sam)).toMatchObject({ weight: null });
    expect((await share(h, sam, -0.6)).json()).toEqual({ percent: -0.6, counts: -0.6 });
    setClock(h, '2027-01-12T08:00:00Z');
    expect((await update(h, sam, -2.4)).json()).toEqual({ percent: -2.4, counts: -1.6 });
    expect(await rowsKept()).toEqual([expect.objectContaining({ week: '2027-01-11', counts: -16, base: -6 })]);
    expect(JSON.stringify(await rowsKept())).not.toContain('-24');
    expect(await columnsKept()).toEqual(['base', 'counts', 'member_id', 'season_id', 'updated_at', 'week']);
    expect(await sharingOf(h, sam)).toMatchObject({ weight: { counts: -1.6 } });
    setClock(h, '2027-01-26T08:00:00Z');
    expect((await update(h, sam, -2.4)).json()).toEqual({ percent: -2.4, counts: -2.4 });
    expect((await share(h, sam, -1.9)).json()).toEqual({ percent: -1.9, counts: -1.9 });
  });

  it('refuses a wrong body 400, an older wording 403, no group 404 and no running season 409, keeping nothing', async () => {
    const h = await harness(db, { tuning: { writeBurst: 40, personBurst: 100 } });
    setClock(h, '2027-01-12T08:00:00Z');
    const { sam } = await seasonGroup(h);
    for (const percent of [-2.45, 30.1, -31, '-2', null]) expect(errorOf(await share(h, sam, percent)).code).toBe('invalid_request');
    for (const payload of [{}, { percent: -1, kilos: 80 }, { percent: -1, start: false }, { percent: -1, start: 'yes' }, { percent: -1, start: null }]) {
      const answer = await h.request({ method: 'PUT', url: '/v1/me/weight-share', headers: sam.headers, payload });
      expect(errorOf(answer).code).toBe('invalid_request');
    }
    const old = await onTheOlderWording(h, sam);
    const refused = await share(h, old, -1);
    expect(refused.statusCode).toBe(403);
    expect(errorOf(refused).code).toBe('health_consent_required');
    expect(errorOf(await share(h, await consented(h, 'Ana'), -1)).code).toBe('no_group');
    setClock(h, '2027-02-01T12:00:00Z');
    expect(errorOf(await share(h, sam, -1)).code).toBe('not_in_season');
    expect(await rowsKept()).toEqual([]);
  });
});

describe('an update without a start', () => {
  it('brings up to date only a share that is on: 409 not_sharing before any start and after a stop, keeping nothing', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    setClock(h, '2027-01-05T08:00:00Z');
    const { sam } = await seasonGroup(h);
    const refused = await update(h, sam, -1);
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused).code).toBe('not_sharing');
    expect(await rowsKept()).toEqual([]);
    await share(h, sam, -1);
    expect((await update(h, sam, -0.5)).json()).toEqual({ percent: -0.5, counts: -0.5 });
    await stop(h, sam);
    expect(errorOf(await update(h, sam, -0.5)).code).toBe('not_sharing');
    expect(await rowsKept()).toEqual([]);
    expect(await sharingOf(h, sam)).toMatchObject({ weight: null });
  });

  it('never brings a share back when a stop and an update arrive at once, in either order', async () => {
    const h = await harness(db, { tuning: { writeBurst: 40 } });
    setClock(h, '2027-01-05T08:00:00Z');
    const { sam } = await seasonGroup(h);
    for (const stopFirst of [true, false]) {
      await share(h, sam, -1);
      const [first, second] = stopFirst ? [stop(h, sam), update(h, sam, -0.8)] : [update(h, sam, -0.8), stop(h, sam)];
      const answers = await Promise.all([first, second]);
      expect(answers.map((answer) => answer.statusCode).every((code) => [200, 204, 409].includes(code))).toBe(true);
      expect(await rowsKept()).toEqual([]);
    }
  });

  it('writes nothing when a stop lands after its checks and before its write', async () => {
    const held = { stopBetween: false };
    const h = await harness(db, {
      tuning: { writeBurst: 20 },
      around: (deps) => ({
        ...deps,
        weights: {
          ...deps.weights,
          update: async (memberId, sent, at, start) => {
            if (held.stopBetween) await deps.weights.remove(memberId);
            return deps.weights.update(memberId, sent, at, start);
          },
        },
      }),
    });
    setClock(h, '2027-01-05T08:00:00Z');
    const { sam } = await seasonGroup(h);
    await share(h, sam, -1);
    held.stopBetween = true;
    expect(errorOf(await update(h, sam, -0.4)).code).toBe('not_sharing');
    expect(await rowsKept()).toEqual([]);
  });

  it("refuses a share left from the group's older season: only a start shares in the new one, from 0", async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    setClock(h, '2027-01-25T08:00:00Z');
    const { sam } = await seasonGroup(h);
    const next = { startsOn: '2027-02-01', endsOn: '2027-02-28', targets: { sessions: null, dryDays: null }, forfeit: null };
    expect((await h.request({ method: 'POST', url: '/v1/groups/current/seasons', headers: sam.headers, payload: next })).statusCode).toBe(201);
    await share(h, sam, -0.9);
    setClock(h, '2027-02-02T08:00:00Z');
    expect(errorOf(await update(h, sam, -3)).code).toBe('not_sharing');
    expect(await rowsKept()).toEqual([expect.objectContaining({ counts: -9 })]);
    expect(await sharingOf(h, sam)).toMatchObject({ weight: null });
    expect((await share(h, sam, -3)).json()).toEqual({ percent: -3, counts: -1 });
  });

  it('works the same for a person who stepped back', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    setClock(h, '2027-01-05T08:00:00Z');
    const { sam } = await seasonGroup(h);
    await putSharing(h, sam, { checkIns: true, dryDays: true, tellOnCheckIn: true, steppedBack: true });
    expect(errorOf(await update(h, sam, -1)).code).toBe('not_sharing');
    expect((await share(h, sam, -1)).statusCode).toBe(200);
    expect((await update(h, sam, -0.2)).json()).toEqual({ percent: -0.2, counts: -0.2 });
  });
});

describe('DELETE /v1/me/weight-share', () => {
  it('stops sharing at once, answers 204 also when nothing was shared, and a new share starts from 0', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    setClock(h, '2027-01-05T08:00:00Z');
    const { sam } = await seasonGroup(h);
    expect((await stop(h, sam)).statusCode).toBe(204);
    await share(h, sam, -1);
    expect((await stop(h, sam)).statusCode).toBe(204);
    expect(await rowsKept()).toEqual([]);
    expect(await sharingOf(h, sam)).toMatchObject({ weight: null });
    expect(await weightBoardOf(h, sam)).toBeNull();
    expect((await share(h, sam, -3)).json()).toEqual({ percent: -3, counts: -1 });
    expect(errorOf(await stop(h, await consented(h, 'Ana'))).code).toBe('no_group');
  });
});

describe('the weight board', () => {
  it('lists the members who share, the lowest figure first, the same for every member, and leaves out one who stepped back', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20, personBurst: 100 } });
    setClock(h, '2027-01-05T08:00:00Z');
    const { sam } = await seasonGroup(h);
    const bob = await joinsNow(h, sam, 'Bob');
    const ana = await joinsNow(h, sam, 'Ana');
    await joinsNow(h, sam, 'Cal');
    expect(await weightBoardOf(h, sam)).toBeNull();
    await share(h, bob, 0.5);
    await share(h, ana, -0.4);
    await share(h, sam, -0.4);
    const [bobMember, anaMember, samMember] = await Promise.all([bob, ana, sam].map((who) => memberIdOf(h, who)));
    const board = await weightBoardOf(h, bob);
    expect(board).toEqual({
      people: [
        { memberId: anaMember, displayName: 'Ana', counts: -0.4, rank: 1 },
        { memberId: samMember, displayName: 'Sam', counts: -0.4, rank: 1 },
        { memberId: bobMember, displayName: 'Bob', counts: 0.5, rank: 3 },
      ],
    });
    expect(await weightBoardOf(h, ana)).toEqual(board);
    await putSharing(h, ana, { checkIns: true, dryDays: true, tellOnCheckIn: true, steppedBack: true });
    expect((await weightBoardOf(h, sam))?.people.map((row) => row.memberId)).toEqual([samMember, bobMember]);
    expect(await sharingOf(h, ana)).toMatchObject({ weight: { counts: -0.4 } });
    await putSharing(h, ana, { checkIns: true, dryDays: true, tellOnCheckIn: true, steppedBack: false });
    expect(await weightBoardOf(h, sam)).toEqual(board);
  });
});

describe('a shared percent reaches nothing else', () => {
  it('is in no log line, no timeline line, no push and nothing sent to Automatos', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20, personBurst: 100 } });
    setClock(h, '2027-01-04T06:00:00Z');
    const { sam } = await seasonGroup(h);
    const bob = await joinsNow(h, sam, 'Bob');
    for (const [who, name] of [[sam, 'sam'], [bob, 'bob']] as const) await putToken(h, who, tokenFor(name));
    const before = await timeline(h, sam);
    const pushed = h.expo.sent.length;
    expect((await share(h, bob, -2.7)).json()).toEqual({ percent: -2.7, counts: -1 });
    await h.idle();
    expect(h.expo.sent.length).toBe(pushed);
    const poll = await timeline(h, sam, `?after=${String(before.after)}`);
    expect(poll.items).toEqual([]);
    expect(poll.gone).toEqual([]);
    expect((await postMessage(h, sam, { text: 'Auto, who is winning?', mentions: [{ type: 'coach', coach: 'auto' }] })).statusCode).toBe(200);
    setClock(h, '2027-01-10T19:00:00Z');
    await h.roundUps();
    setClock(h, '2027-01-11T12:00:00Z');
    await h.roundUps();
    await h.jobs();
    await h.idle();
    const sent = JSON.stringify(h.core.calls().map((call) => call.body));
    for (const word of ['-2.7', 'weight', 'percent']) expect(sent).not.toContain(word);
    for (const line of h.logs) for (const word of ['-2.7', '"counts"', 'percent']) expect(line).not.toContain(word);
    expect(h.logs.filter((line) => line.includes('"weight_share.set"'))).toHaveLength(1);
  });
});

describe('when the figures go', () => {
  it('go when the person leaves or deletes everything', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20, personBurst: 100 } });
    setClock(h, '2027-01-05T08:00:00Z');
    const { sam } = await seasonGroup(h);
    const bob = await joinsNow(h, sam, 'Bob');
    const ana = await joinsNow(h, sam, 'Ana');
    for (const who of [sam, bob, ana]) await share(h, who, -0.2);
    expect((await leave(h, bob)).statusCode).toBe(204);
    expect(await rowsKept()).toHaveLength(2);
    expect((await deleteAll(h, ana)).statusCode).toBe(204);
    await h.idle();
    const left = await db.query('SELECT member_id FROM weight_shares');
    expect(left.rows).toEqual([{ member_id: await memberIdOf(h, sam) }]);
  });

  it("go when the group's next season begins, on the group's clock", async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    setClock(h, '2027-01-25T08:00:00Z');
    const { sam } = await seasonGroup(h);
    const next = { startsOn: '2027-02-01', endsOn: '2027-02-28', targets: { sessions: null, dryDays: null }, forfeit: null };
    expect((await h.request({ method: 'POST', url: '/v1/groups/current/seasons', headers: sam.headers, payload: next })).statusCode).toBe(201);
    await share(h, sam, -0.3);
    setClock(h, '2027-01-31T23:30:00Z');
    await h.jobs();
    expect(await rowsKept()).toHaveLength(1);
    setClock(h, '2027-02-01T00:30:00Z');
    await h.jobs();
    expect(await rowsKept()).toEqual([]);
    expect(h.logs.some((line) => line.includes('"weight_shares.expired"'))).toBe(true);
  });

  it('go 30 days after the season ends', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    setClock(h, '2027-01-25T08:00:00Z');
    const { sam } = await seasonGroup(h);
    await share(h, sam, -0.3);
    setClock(h, '2027-03-02T12:00:00Z');
    await h.jobs();
    expect(await rowsKept()).toHaveLength(1);
    setClock(h, '2027-03-03T12:00:00Z');
    await h.jobs();
    expect(await rowsKept()).toEqual([]);
  });
});
